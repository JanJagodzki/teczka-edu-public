const serveFile = require('./static.cjs');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const scrypt = require('node:util').promisify(crypto.scrypt);
if (fs.existsSync(path.join(__dirname, '.env'))) {
  process.loadEnvFile(path.join(__dirname, '.env'));
}
const port = Number(process.env.PORT || 8000);
const origin = process.env.APP_ORIGIN || `http://127.0.0.1:${port}`;
const mailMode = process.env.EMAIL_MODE || 'preview';
if (
  process.env.NODE_ENV === 'production' &&
  (mailMode !== 'resend' ||
    !origin.startsWith('https:') ||
    !process.env.RESEND_API_KEY ||
    !process.env.EMAIL_FROM)
) {
  throw Error('Production requires HTTPS origin and configured Resend email delivery.');
}
if (!['preview', 'resend'].includes(mailMode)) {
  throw Error('EMAIL_MODE must be preview or resend');
}
const dir = process.env.TABLIO_DATA_DIR || path.join(__dirname, 'data');
fs.mkdirSync(dir, { recursive: true });
const storage = require('./storage.cjs')(dir);
const db = storage.data;
db.temporary ??= {};
const sessions = new Map();
const temporary = new Map(Object.entries(db.temporary));
const streams = new Map();
const limits = new Map();
function expireTemporary(id) {
  temporary.delete(id);
  delete db.temporary[id];
  for (const c of streams.get(id)?.values() || []) {
    c.res.write('event: expired\ndata: {}\n\n');
    c.res.end();
  }
  streams.delete(id);
  save();
}
function ensureStudentBoard(u) {
  if (
    u.role !== 'student' ||
    !u.verified ||
    Object.values(db.boards).some((b) => b.owner === u.id)
  ) {
    return;
  }
  const id = token();
  u.folders = [{ id: token(), name: 'Moje notatki', color: 0, boards: [id], files: [] }];
  db.boards[id] = { id, name: 'Moja tablica', owner: u.id, elements: [], updated: Date.now() };
  save();
}
const token = () => crypto.randomBytes(24).toString('hex');
const hash = (s) => crypto.createHash('sha256').update(s).digest('hex');
const save = storage.save;
const calendar = require('./calendar.cjs')({ db, save, fail, token });
// Free accounts keep one editable board; existing paid dates and data are preserved.
save();
function fail(status, message) {
  throw Object.assign(Error(message), { status });
}
function json(res, data, status = 200) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(data));
}
const billing = require('./billing.cjs')({ db, save, fail, body, json });
const profile = (u) =>
  u
    ? {
        id: u.id,
        nickname: u.nickname,
        role: u.role,
        email: u.email,
        subscription: billing.summary(u),
      }
    : null;
function cookie(s, res) {
  res.setHeader(
    'Set-Cookie',
    `tablio_session=${s.id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=86400${origin.startsWith('https:') ? '; Secure' : ''}`
  );
}
function session(req, res) {
  const id = /tablio_session=([a-f0-9]{48})/.exec(req.headers.cookie || '')?.[1];
  let s = sessions.get(id);
  if (!s && id) {
    const stored = storage.readSession(hash(id));
    if (stored) {
      s = { ...stored, id };
      sessions.set(id, s);
    }
  }
  if (!s || s.expires < Date.now()) {
    s = { id: token(), guestBoard: null, userId: null, expires: Date.now() + 86400000 };
    sessions.set(s.id, s);
    storage.writeSession(hash(s.id), s);
    cookie(s, res);
  }
  return s;
}
function rotate(s, res, userId) {
  storage.deleteSession(hash(s.id));
  sessions.delete(s.id);
  s.id = token();
  s.userId = userId;
  s.expires = Date.now() + 86400000;
  sessions.set(s.id, s);
  storage.writeSession(hash(s.id), s);
  cookie(s, res);
}
async function body(req) {
  let data = '';
  for await (const chunk of req) {
    data += chunk;
    if (data.length > 3e6) {
      fail(413, 'Za dużo danych.');
    }
  }
  try {
    return JSON.parse(data || '{}');
  } catch {
    fail(400, 'Nieprawidłowe dane.');
  }
}
function limited(key, max = 20) {
  let v = limits.get(key);
  if (!v || Date.now() - v.start > 600000) {
    v = { start: Date.now(), count: 0 };
    limits.set(key, v);
  }
  if (++v.count > max) {
    fail(429, 'Za dużo prób. Spróbuj ponownie za kilka minut.');
  }
}
function board(id) {
  const b = db.boards[id] || temporary.get(id);
  if (b?.expiresAt <= Date.now()) {
    expireTemporary(id);
    fail(404, 'Tablica wygasła po 24 godzinach.');
  }
  if (!b) {
    fail(404, 'Tablica wygasła lub nie istnieje.');
  }
  return b;
}
const editable = (b) =>
  !b.owner ||
  billing.access(db.users.find((u) => u.id === b.owner)) ||
  Object.values(db.boards).find((item) => item.owner === b.owner)?.id === b.id;
const view = (b, contents = true) => ({
  id: b.id,
  name: b.name,
  elements: contents ? b.elements : [],
  temporary: !b.owner,
  expiresAt: b.expiresAt || null,
  readOnly: !editable(b),
});
function workspace(u) {
  ensureStudentBoard(u);
  return {
    folders: u.folders,
    boards: Object.fromEntries(
      Object.values(db.boards)
        .filter((b) => b.owner === u.id)
        .map((b) => [b.id, view(b, false)])
    ),
    savedBoards: [],
  };
}
function broadcast(id, event, data, except) {
  let packet;
  for (const [client, c] of streams.get(id) || []) {
    if (client === except || c.res.destroyed || c.res.writableEnded) {
      continue;
    }
    // Drop transient previews for slow peers; bound durable output without losing DB writes.
    if (c.res.writableLength > 65536 && (event === 'cursor' || event === 'ink')) {
      continue;
    }
    if (c.res.writableLength > c.bufferLimit) {
      c.res.destroy();
      continue;
    }
    packet ??= `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    c.res.write(packet);
  }
}
function cleanElements(els) {
  if (!Array.isArray(els) || els.length > 15000) {
    fail(400, 'Nieprawidłowe obiekty.');
  }
  return els.map((o) => {
    if (
      !o ||
      typeof o.id !== 'string' ||
      !/^[a-zA-Z0-9-]{1,80}$/.test(o.id) ||
      !['stroke', 'line', 'arrow', 'rectangle', 'text', 'image'].includes(o.type)
    ) {
      fail(400, 'Nieprawidłowy obiekt.');
    }
    const c = {
      id: o.id,
      type: o.type,
      color: /^#[0-9a-f]{6}$/i.test(o.color) ? o.color : '#263449',
      width: Math.max(0.5, Math.min(64, Number(o.width) || 2)),
    };
    const num = (v) => {
      if (!Number.isFinite(v) || Math.abs(v) > 1e7) {
        fail(400, 'Nieprawidłowa współrzędna.');
      }
      return v;
    };
    if (o.type === 'stroke') {
      if (!Array.isArray(o.points) || o.points.length > 60000) {
        fail(400, 'Zbyt długa kreska.');
      }
      c.points = o.points.map((p) => ({ x: num(p.x), y: num(p.y) }));
      c.marker = !!o.marker;
    } else if (o.type === 'text') {
      c.x = num(o.x);
      c.y = num(o.y);
      c.text = String(o.text || '').slice(0, 2000);
      c.size = Math.max(12, Math.min(96, Number(o.size) || 22));
    } else if (o.type === 'image') {
      if (
        typeof o.src !== 'string' ||
        o.src.length > 1400000 ||
        !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(o.src)
      ) {
        fail(400, 'Nieprawidłowy obraz.');
      }
      const raw = Buffer.from(o.src.split(',')[1], 'base64');
      const mime = o.src.slice(11, o.src.indexOf(';'));
      if (
        !(
          (mime === 'png' &&
            raw.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) ||
          (mime === 'jpeg' && raw[0] === 255 && raw[1] === 216 && raw[2] === 255) ||
          (mime === 'webp' &&
            raw.toString('ascii', 0, 4) === 'RIFF' &&
            raw.toString('ascii', 8, 12) === 'WEBP')
        )
      ) {
        fail(400, 'Nieprawidłowy format obrazu.');
      }
      c.src = o.src;
      c.x = num(o.x);
      c.y = num(o.y);
      c.w = num(o.w);
      c.h = num(o.h);
      if (c.w <= 0 || c.h <= 0 || c.w > 10000 || c.h > 10000) {
        fail(400, 'Nieprawidłowy rozmiar obrazu.');
      }
    } else for (const k of ['x1', 'y1', 'x2', 'y2']) c[k] = num(o[k]);
    return c;
  });
}
const mailer = require('./email.cjs')({ dir });
async function confirmation(u, raw) {
  const url = `${origin}/#verify=${raw}`;
  if (mailMode === 'preview') {
    return { previewUrl: url };
  }
  await mailer.send({
    to: u.email,
    subject: 'Potwierdź konto w Teczce.',
    text: `Potwierdź swój adres e-mail: ${url}\nLink jest ważny przez 30 minut. Jeśli to nie Ty, zignoruj wiadomość.`,
  });
  return {};
}
const server = http.createServer(async (req, res) => {
  try {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    const url = new URL(req.url, origin);
    const route = url.pathname;
    if (route.startsWith('/api/') || route.startsWith('/formula-assets/')) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow, nosnippet');
    }
    if (route === '/index.html') {
      res.writeHead(301, { Location: '/' + url.search });
      return res.end();
    }
    if (!route.startsWith('/api/')) {
      return serveFile(route, res);
    }
    const clientAddress =
      process.env.TRUST_PROXY === '1' && req.socket.remoteAddress === '127.0.0.1'
        ? String(req.headers['x-real-ip'] || req.socket.remoteAddress)
        : req.socket.remoteAddress;
    if (!['GET', 'POST'].includes(req.method)) {
      fail(405, 'Niedozwolona metoda.');
    }
    if (req.method === 'POST' && req.headers.origin !== origin) {
      fail(403, 'Nieprawidłowe pochodzenie żądania.');
    }
    const s = session(req, res);
    const u = db.users.find((u) => u.id === s.userId && u.verified);
    if (await billing.handle(route, req, res, u)) {
      return;
    }
    if (route === '/api/calendar') {
      return json(res, calendar(u, req.method, req.method === 'POST' ? await body(req) : null));
    }
    if (route === '/api/me') {
      return json(res, { user: profile(u), mailMode, workspace: u ? workspace(u) : null });
    }
    if (req.method === 'POST' && route === '/api/register') {
      limited('auth:' + clientAddress);
      const v = await body(req);
      const email = String(v.email || '')
        .trim()
        .toLowerCase();
      if (
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.length > 254 ||
        typeof v.password !== 'string' ||
        v.password.length < 10 ||
        v.password.length > 128 ||
        !['tutor', 'student'].includes(v.role) ||
        !String(v.nickname || '').trim() ||
        String(v.nickname).length > 30
      ) {
        fail(400, 'Podaj pseudonim, rolę, poprawny e-mail i hasło (10–128 znaków).');
      }
      if (db.users.some((u) => u.email === email)) {
        fail(409, 'Ten adres jest już zarejestrowany. Zaloguj się lub wyślij link ponownie.');
      }
      const salt = token();
      const password = (await scrypt(v.password, salt, 64)).toString('hex');
      if (db.users.some((u) => u.email === email)) {
        fail(409, 'Ten adres jest już zarejestrowany.');
      }
      const raw = token();
      const account = {
        id: token(),
        email,
        nickname: v.nickname.trim(),
        role: v.role,
        salt,
        password,
        verified: false,
        trialUntil: 0,
        verifyHash: hash(raw),
        verifyUntil: Date.now() + 1800000,
        folders: [
          {
            id: token(),
            name: v.role === 'tutor' ? 'Moje lekcje' : 'Moje notatki',
            color: 0,
            boards: [],
            files: [],
          },
        ],
      };
      db.users.push(account);
      save();
      return json(res, { ok: true, ...(await confirmation(account, raw)) });
    }
    if (req.method === 'POST' && route === '/api/resend') {
      limited('resend:' + clientAddress, 6);
      const v = await body(req);
      const account = db.users.find(
        (u) =>
          u.email ===
          String(v.email || '')
            .toLowerCase()
            .trim()
      );
      if (!account || account.verified) {
        return json(res, { ok: true });
      }
      if (typeof v.password !== 'string' || v.password.length > 128) {
        fail(400, 'Nieprawidłowe dane.');
      }
      const candidate = await scrypt(v.password, account.salt, 64);
      if (!crypto.timingSafeEqual(candidate, Buffer.from(account.password, 'hex'))) {
        fail(401, 'Nieprawidłowe dane.');
      }
      const raw = token();
      account.verifyHash = hash(raw);
      account.verifyUntil = Date.now() + 1800000;
      save();
      return json(res, { ok: true, ...(await confirmation(account, raw)) });
    }
    if (req.method === 'POST' && route === '/api/verify') {
      limited('verify:' + clientAddress);
      const v = await body(req);
      const account = db.users.find(
        (u) =>
          u.verifyHash === hash(String(v.token || '')) &&
          !u.verified &&
          u.verifyUntil > Date.now()
      );
      if (!account) {
        fail(400, 'Link wygasł lub został już użyty.');
      }
      account.verified = true;
      ensureStudentBoard(account);
      delete account.verifyHash;
      delete account.verifyUntil;
      save();
      return json(res, { ok: true });
    }
    if (req.method === 'POST' && route === '/api/login') {
      limited('login:' + clientAddress);
      const v = await body(req);
      if (typeof v.password !== 'string' || v.password.length > 128) {
        fail(400, 'Nieprawidłowe dane.');
      }
      const account = db.users.find(
        (u) =>
          u.email ===
          String(v.email || '')
            .trim()
            .toLowerCase()
      );
      const candidate = await scrypt(v.password, account?.salt || 'invalid-account-salt', 64);
      if (!account || !crypto.timingSafeEqual(candidate, Buffer.from(account.password, 'hex'))) {
        fail(401, 'Nieprawidłowy e-mail lub hasło.');
      }
      if (!account.verified) {
        fail(403, 'Najpierw potwierdź adres e-mail.');
      }
      rotate(s, res, account.id);
      return json(res, { user: profile(account), workspace: workspace(account) });
    }
    if (req.method === 'POST' && route === '/api/logout') {
      rotate(s, res, null);
      return json(res, { ok: true });
    }
    if (req.method === 'POST' && route === '/api/workspace') {
      if (!u) {
        fail(401, 'Zaloguj się, aby zapisywać.');
      }
      const v = await body(req);
      if (u.role === 'student') {
        if (JSON.stringify(v.folders) !== JSON.stringify(u.folders)) {
          fail(403, 'Uczeń nie może tworzyć ani zmieniać folderów.');
        }
        return json(res, { ok: true });
      }
      if (!Array.isArray(v.folders) || v.folders.length > 200) {
        fail(400, 'Nieprawidłowe foldery.');
      }
      if (!billing.access(u)) {
        const existing = u.folders;
        if (
          v.folders.length > Math.max(1, existing.length) ||
          v.folders.some((f, i) => i > 0 && JSON.stringify(f) !== JSON.stringify(existing[i])) ||
          (existing.length && v.folders[0]?.id !== existing[0].id)
        ) {
          fail(
            402,
            'Darmowy plan obejmuje jeden folder. Wybierz plan miesięczny, aby dodać kolejne.'
          );
        }
      }
      u.folders = v.folders.map((f) => ({
        id: String(f.id).slice(0, 80),
        name: String(f.name).slice(0, 85),
        color: Math.abs(Number(f.color) || 0) % 6,
        boards: (f.boards || []).filter((id) => db.boards[id]?.owner === u.id),
        files: Array.isArray(f.files) ? f.files.slice(0, 100) : [],
      }));
      save();
      return json(res, { ok: true });
    }
    if (req.method === 'POST' && route === '/api/boards') {
      if (u?.role === 'student') {
        fail(403, 'Uczeń ma jedną własną tablicę. Do tablic korepetytora dołącza przez link.');
      }
      limited('board:' + s.id, 40);
      const v = await body(req);
      const temporaryBoard = !u || v.temporary === true;
      if (s.guestBoard && temporary.get(s.guestBoard)?.expiresAt <= Date.now()) {
        expireTemporary(s.guestBoard);
      }
      if (temporaryBoard && s.guestBoard && temporary.has(s.guestBoard)) {
        return json(res, { board: view(temporary.get(s.guestBoard)) });
      }
      if (
        !temporaryBoard &&
        !billing.access(u) &&
        Object.values(db.boards).some((b) => b.owner === u.id)
      ) {
        fail(
          402,
          'Darmowy plan obejmuje jedną tablicę. Wybierz plan miesięczny, aby dodać kolejne.'
        );
      }
      const b = {
        id: token(),
        name: String(v.name || 'Moja tablica').slice(0, 85),
        owner: temporaryBoard ? null : u.id,
        elements: [],
        updated: Date.now(),
      };
      if (!temporaryBoard) {
        const f = u.folders.find((f) => f.id === v.folderId) || u.folders[0];
        if (!f) {
          fail(400, 'Utwórz folder.');
        }
        if (!billing.access(u) && f.id !== u.folders[0]?.id) {
          fail(402, 'W darmowym planie dostępny jest pierwszy folder.');
        }
        db.boards[b.id] = b;
        f.boards.push(b.id);
        save();
      } else {
        b.expiresAt = Date.now() + 86400000;
        temporary.set(b.id, b);
        db.temporary[b.id] = b;
        s.guestBoard = b.id;
        storage.writeSession(hash(s.id), s);
        save();
      }
      return json(res, { board: view(b) });
    }
    const match = /^\/api\/boards\/([a-f0-9]{48})(?:\/(events|ops|cursor|ink))?$/.exec(route);
    if (match) {
      const b = board(match[1]);
      const kind = match[2];
      b.updated = Date.now();
      if (!kind && req.method === 'GET') {
        return json(res, { board: view(b) });
      }
      // Possession of the unguessable invitation URL grants editing, including to guests.
      if (kind === 'events' && req.method === 'GET') {
        const client = url.searchParams.get('client');
        if (!/^[a-zA-Z0-9-]{8,80}$/.test(client || '')) {
          fail(400, 'Nieprawidłowy klient.');
        }
        let room = streams.get(b.id);
        if (!room) {
          room = new Map();
          streams.set(b.id, room);
        }
        if (room.size >= 30 && !room.has(client)) {
          fail(429, 'Za dużo osób na tablicy.');
        }
        room.get(client)?.res.end();
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-store',
          Connection: 'keep-alive',
          'X-Accel-Buffering': 'no',
        });
        req.socket.setNoDelay(true);
        const snapshot = `event: board\ndata: ${JSON.stringify(view(b))}\n\n`;
        const peer = {
          res,
          session: s,
          bufferLimit: Math.max(8 * 1024 * 1024, Buffer.byteLength(snapshot) + 2 * 1024 * 1024),
        };
        room.set(client, peer);
        res.write('retry: 2000\n\n');
        res.write(snapshot);
        res.once('drain', () => {
          peer.bufferLimit = 8 * 1024 * 1024;
        });
        const heartbeat = setInterval(() => {
          if (res.destroyed || res.writableEnded) {
            return;
          }
          if (res.writableLength > peer.bufferLimit) {
            return res.destroy();
          }
          res.write('event: ping\ndata: {}\n\n: keepalive\n\n');
        }, 15000);
        res.on('error', () => res.destroy());
        res.on('close', () => {
          clearInterval(heartbeat);
          if (room.get(client)?.res !== res) {
            return;
          }
          room.delete(client);
          broadcast(b.id, 'leave', { client });
          if (!room.size && streams.get(b.id) === room) {
            streams.delete(b.id);
          }
          b.updated = Date.now();
        });
        return;
      }
      if (kind === 'ops' && req.method === 'POST') {
        if (!editable(b)) {
          fail(
            402,
            'Ta tablica jest poza darmowym limitem. Możesz ją odczytać i wyeksportować lub odnowić plan.'
          );
        }
        const v = await body(req);
        const upserts = cleanElements(v.upserts || []);
        if (!Array.isArray(v.remove) || v.remove.length > 15000) {
          fail(400, 'Nieprawidłowe usuwanie.');
        }
        const map = new Map(b.elements.map((o) => [o.id, o]));
        for (const id of v.remove) map.delete(id);
        for (const o of upserts) map.set(o.id, o);
        if (map.size > 15000) {
          fail(413, 'Tablica jest pełna.');
        }
        board(b.id);
        storage.saveBoardOps(b, { upserts, remove: v.remove });
        b.elements = [...map.values()];
        broadcast(b.id, 'ops', { upserts, remove: v.remove }, v.client);
        return json(res, { ok: true });
      }
      if (kind === 'ink' && req.method === 'POST') {
        if (!editable(b)) {
          fail(402, 'Ta tablica jest tylko do odczytu.');
        }
        const v = await body(req);
        const peer = streams.get(b.id)?.get(v.client);
        if (
          !peer ||
          peer.session !== s ||
          !Number.isSafeInteger(v.offset) ||
          v.offset < 0 ||
          v.offset > 60000 ||
          !Array.isArray(v.points) ||
          !v.points.length ||
          v.points.length > 256 ||
          v.offset + v.points.length > 60000
        ) {
          fail(400, 'Nieprawidłowy podgląd kreski.');
        }
        const ink = cleanElements([{ ...v, type: 'stroke' }])[0];
        const now = Date.now();
        if (now - (peer.inkWindow || 0) > 1000) {
          peer.inkWindow = now;
          peer.inkCount = 0;
        }
        if ((peer.inkCount = (peer.inkCount || 0) + 1) > 90) {
          fail(429, 'Za dużo fragmentów kreski.');
        }
        // Ephemeral previews never touch SQLite; durable ops remain authoritative.
        broadcast(b.id, 'ink', { ...ink, client: v.client, offset: v.offset }, v.client);
        return json(res, { ok: true });
      }
      if (kind === 'cursor' && req.method === 'POST') {
        const v = await body(req);
        const peer = streams.get(b.id)?.get(v.client);
        if (
          peer?.session !== s ||
          ![v.x, v.y].every((n) => Number.isFinite(n) && Math.abs(n) < 1e7) ||
          (v.seq !== undefined && (!Number.isSafeInteger(v.seq) || v.seq < 0))
        ) {
          fail(400, 'Nieprawidłowy kursor.');
        }
        if (v.seq !== undefined && peer.cursorSeq !== undefined && v.seq <= peer.cursorSeq) {
          return json(res, { ok: true });
        }
        if (v.seq !== undefined) {
          peer.cursorSeq = v.seq;
        }
        broadcast(
          b.id,
          'cursor',
          {
            client: v.client,
            x: v.x,
            y: v.y,
            seq: v.seq,
            nickname: u?.nickname || 'Gość',
            role: u?.role || 'guest',
          },
          v.client
        );
        return json(res, { ok: true });
      }
    }
    fail(404, 'Nie znaleziono.');
  } catch (e) {
    if (!res.headersSent) {
      json(res, { error: e.status ? e.message : 'Błąd serwera.' }, e.status || 500);
    } else {
      res.end();
    }
    if (!e.status) {
      console.error(e.message);
    }
  }
});
setInterval(() => {
  const now = Date.now();
  for (const [id, b] of temporary)
    if (now >= b.expiresAt) {
      expireTemporary(id);
    }
  for (const [id, s] of sessions)
    if (s.expires < now) {
      sessions.delete(id);
    }
  for (const [k, v] of limits)
    if (now - v.start > 600000) {
      limits.delete(k);
    }
}, 15000).unref();
server.on('error', (err) => {
  console.error(
    err.code === 'EADDRINUSE' ? 'Port zajęty. Zamknij poprzedni serwer.' : err.message
  );
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => {
  console.log(`Teczka: ${origin}\nEmail mode: ${mailMode}\nCtrl+C stops the server.`);
});
