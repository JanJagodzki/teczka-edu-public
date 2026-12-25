const { DatabaseSync } = require('node:sqlite');
const path = require('node:path');
module.exports = function ({ dir, fetchImpl = fetch, now = Date.now }) {
  const sql = new DatabaseSync(path.join(dir, 'email-quota.sqlite'));
  sql.exec(
    'PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS attempts (at INTEGER NOT NULL); CREATE INDEX IF NOT EXISTS attempts_at ON attempts(at)'
  );
  function reserve() {
    const at = now();
    const d = new Date(at);
    const month = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1);
    sql.exec('BEGIN IMMEDIATE');
    try {
      const count = (since) =>
        sql.prepare('SELECT COUNT(*) AS n FROM attempts WHERE at>=?').get(since).n;
      if (count(at - 86400000) >= 100) {
        throw Object.assign(
          Error('Limit 100 wiadomości w ciągu 24 godzin został wykorzystany. Spróbuj później.'),
          { status: 429 }
        );
      }
      if (count(month) >= 3000) {
        throw Object.assign(
          Error('Miesięczny limit wiadomości został wykorzystany. Spróbuj w kolejnym miesiącu.'),
          { status: 429 }
        );
      }
      sql.prepare('INSERT INTO attempts(at) VALUES(?)').run(at);
      sql.prepare('DELETE FROM attempts WHERE at<?').run(Math.min(month, at - 86400000));
      sql.exec('COMMIT');
    } catch (e) {
      sql.exec('ROLLBACK');
      throw e;
    }
  }
  async function send({ to, subject, text }) {
    if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) {
      throw Object.assign(Error('Wysyłka e-mail nie jest skonfigurowana.'), { status: 503 });
    }
    reserve(); // Count before dispatch; failures/timeouts also count, with no automatic retries.
    let r;
    try {
      r = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(15000),
        headers: {
          Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from: process.env.EMAIL_FROM, to: [to], subject, text }),
      });
    } catch {
      throw Object.assign(Error('Nie udało się połączyć z dostawcą poczty. Spróbuj później.'), {
        status: 502,
      });
    }
    if (!r.ok) {
      throw Object.assign(
        Error(
          r.status === 403
            ? 'Nadawca testowy Resend może wysyłać tylko na adres właściciela. Dla innych odbiorców skonfiguruj zweryfikowaną domenę.'
            : 'Dostawca poczty odrzucił wiadomość. Sprawdź konfigurację i limit Resend.'
        ),
        { status: 502 }
      );
    }
    return { ok: true };
  }
  return { send, reserve, close: () => sql.close() };
};
