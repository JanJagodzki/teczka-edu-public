const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
module.exports = function (dir) {
  fs.mkdirSync(dir, { recursive: true });
  const sql = new DatabaseSync(path.join(dir, 'tablio.sqlite'));
  sql.exec(`PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA cache_size=-8192;
    CREATE TABLE IF NOT EXISTS app_state (id INTEGER PRIMARY KEY CHECK(id=1), value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, value TEXT NOT NULL, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS board_changes (seq INTEGER PRIMARY KEY AUTOINCREMENT, board_id TEXT NOT NULL, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS board_elements (board_id TEXT NOT NULL, element_id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(board_id,element_id));
    CREATE TABLE IF NOT EXISTS board_updates (board_id TEXT PRIMARY KEY, updated INTEGER);`);
  const checkpoint = sql.prepare(
    'INSERT INTO app_state(id,value) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET value=excluded.value'
  );
  const upsert = sql.prepare(
    'INSERT INTO board_elements(board_id,element_id,value) VALUES(?,?,?) ON CONFLICT(board_id,element_id) DO UPDATE SET value=excluded.value'
  );
  const remove = sql.prepare('DELETE FROM board_elements WHERE board_id=? AND element_id=?');
  const removeBoard = sql.prepare('DELETE FROM board_elements WHERE board_id=?');
  const readElements = sql.prepare(
    'SELECT value FROM board_elements WHERE board_id=? ORDER BY rowid'
  );
  const touch = sql.prepare(
    'INSERT INTO board_updates VALUES(?,?) ON CONFLICT(board_id) DO UPDATE SET updated=excluded.updated'
  );
  function transaction(fn) {
    sql.exec('BEGIN IMMEDIATE');
    try {
      fn();
      sql.exec('COMMIT');
    } catch (e) {
      sql.exec('ROLLBACK');
      throw e;
    }
  }
  function metadata(b) {
    const result = {};
    for (const key of Object.keys(b))
      if (key !== 'elements') {
        result[key] = b[key];
      }
    return result;
  }
  function stateMetadata(data) {
    return {
      ...data,
      storageVersion: 2,
      boards: Object.fromEntries(Object.entries(data.boards).map(([id, b]) => [id, metadata(b)])),
      temporary: Object.fromEntries(
        Object.entries(data.temporary || {}).map(([id, b]) => [id, metadata(b)])
      ),
    };
  }
  function load() {
    const row = sql.prepare('SELECT value FROM app_state WHERE id=1').get();
    const legacy = path.join(dir, 'accounts.json');
    const data = row
      ? JSON.parse(row.value)
      : fs.existsSync(legacy)
        ? JSON.parse(fs.readFileSync(legacy, 'utf8'))
        : { users: [], boards: {}, temporary: {} };
    // Atomic one-time migration. Failure preserves the original checkpoint and journal.
    if (data.storageVersion !== 2) {
      transaction(() => {
        for (const [id, b] of [
          ...Object.entries(data.boards),
          ...Object.entries(data.temporary || {}),
        ]) {
          removeBoard.run(id);
          for (const o of b.elements || []) upsert.run(id, o.id, JSON.stringify(o));
        }
        for (const change of sql
          .prepare('SELECT board_id,value FROM board_changes ORDER BY seq')
          .iterate()) {
          const b = data.boards[change.board_id] || data.temporary?.[change.board_id];
          if (!b) {
            throw Error('Board journal references a missing board');
          }
          const ops = JSON.parse(change.value);
          for (const id of ops.remove) remove.run(change.board_id, id);
          for (const o of ops.upserts) upsert.run(change.board_id, o.id, JSON.stringify(o));
          b.updated = ops.updated;
        }
        checkpoint.run(JSON.stringify(stateMetadata(data)));
        sql.exec('DELETE FROM board_changes');
      });
    }
    for (const row of sql.prepare('SELECT board_id,updated FROM board_updates').iterate()) {
      const b = data.boards[row.board_id] || data.temporary?.[row.board_id];
      if (b) {
        b.updated = row.updated;
      }
    }
    return stateMetadata(data);
  }
  const data = load();
  const cache = new Map();
  const attached = new WeakSet();
  let known = new Set([...Object.keys(data.boards), ...Object.keys(data.temporary || {})]);
  function remember(id, elements) {
    cache.delete(id);
    cache.set(id, elements);
    while (cache.size > 3) cache.delete(cache.keys().next().value);
    return elements;
  }
  function attach(id, b) {
    if (attached.has(b)) {
      return;
    }
    delete b.elements;
    Object.defineProperty(b, 'elements', {
      enumerable: true,
      configurable: true,
      get() {
        if (cache.has(id)) {
          return remember(id, cache.get(id));
        }
        const elements = [];
        for (const row of readElements.iterate(id)) elements.push(JSON.parse(row.value));
        return remember(id, elements);
      },
      set(elements) {
        remember(id, elements);
      },
    });
    attached.add(b);
  }
  for (const [id, b] of [...Object.entries(data.boards), ...Object.entries(data.temporary || {})])
    attach(id, b);
  const save = () => {
    const entries = [...Object.entries(data.boards), ...Object.entries(data.temporary || {})];
    const next = new Set(entries.map(([id]) => id));
    const value = JSON.stringify(stateMetadata(data));
    transaction(() => {
      for (const [id, b] of entries)
        if (!known.has(id))
          for (const o of b.elements || []) upsert.run(id, o.id, JSON.stringify(o));
      for (const id of known)
        if (!next.has(id)) {
          removeBoard.run(id);
          sql.prepare('DELETE FROM board_updates WHERE board_id=?').run(id);
        }
      checkpoint.run(value);
    });
    for (const id of known)
      if (!next.has(id)) {
        cache.delete(id);
      }
    known = next;
    for (const [id, b] of entries) attach(id, b);
  };
  const saveBoardOps = (board, ops) => {
    if (
      !known.has(board.id) ||
      (data.boards[board.id] !== board && data.temporary?.[board.id] !== board)
    ) {
      throw Error('Cannot persist unknown board');
    }
    transaction(() => {
      for (const id of ops.remove) remove.run(board.id, id);
      for (const o of ops.upserts) upsert.run(board.id, o.id, JSON.stringify(o));
      touch.run(board.id, board.updated || Date.now());
    });
    cache.delete(board.id);
  };
  return {
    data,
    save,
    saveBoardOps,
    close: () => sql.close(),
    readSession: (d) => {
      const r = sql
        .prepare('SELECT value FROM sessions WHERE digest=? AND expires>?')
        .get(d, Date.now());
      return r ? JSON.parse(r.value) : null;
    },
    writeSession: (d, s) =>
      sql
        .prepare('INSERT OR REPLACE INTO sessions VALUES(?,?,?)')
        .run(
          d,
          JSON.stringify({ userId: s.userId, guestBoard: s.guestBoard, expires: s.expires }),
          s.expires
        ),
    deleteSession: (d) => sql.prepare('DELETE FROM sessions WHERE digest=?').run(d),
  };
};
