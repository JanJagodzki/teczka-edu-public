// All amounts, roles, references and subscription dates are controlled by the server.
const crypto = require('node:crypto');
function nextMonth(value) {
  const d = new Date(value);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, end));
  return d.getTime();
}
module.exports = function ({ db, save, fail, body, json }) {
  db.payments ??= [];
  db.admins ??= [];
  db.audit ??= [];
  const ownerEmail = (process.env.OWNER_EMAIL || '').toLowerCase();
  const owner = (u) => !!u && u.verified && u.email === ownerEmail;
  const admin = (u) => owner(u) || (!!u && u.verified && db.admins.includes(u.id));
  const access = (u) => !!u && (admin(u) || (u.paidUntil || 0) > Date.now());
  function summary(u) {
    return {
      isAdmin: admin(u),
      isOwner: owner(u),
      paidUntil: u.paidUntil || null,
      trialUntil: null,
      active: access(u),
    };
  }
  function ticket(p) {
    return {
      ...p,
      customer: db.users.find((u) => u.id === p.userId)?.email || '',
      nickname: db.users.find((u) => u.id === p.userId)?.nickname || '',
    };
  }
  function record(actor, action, details) {
    db.audit.push({
      id: crypto.randomUUID(),
      at: Date.now(),
      actor: actor.id,
      action,
      ...details,
    });
  }
  const seller = {
    name: 'Przykładowy usługodawca',
    address: 'ul. Przykładowa 1, 00-000 Miasto',
    email: 'kontakt@example.org',
  };
  async function handle(route, req, res, u) {
    if (!route.startsWith('/api/billing') && !route.startsWith('/api/admin')) {
      return false;
    }
    if (!u) {
      fail(401, 'Zaloguj się, aby kontynuować.');
    }
    if (route.startsWith('/api/admin') && !admin(u)) {
      fail(403, 'Brak uprawnień administratora.');
    }
    if (route === '/api/billing' && req.method === 'GET') {
      json(res, {
        amount: 1499,
        currency: 'PLN',
        phone: '000 000 000',
        seller,
        subscription: summary(u),
        payments: db.payments
          .filter((p) => p.userId === u.id)
          .slice()
          .reverse(),
      });
      return true;
    }
    if (route === '/api/billing/order' && req.method === 'POST') {
      if (admin(u)) {
        fail(409, 'Administrator ma pełny dostęp bez opłat. Nie potrzebujesz subskrypcji.');
      }
      if (u.role === 'student') {
        fail(403, 'Plan miesięczny jest przeznaczony dla korepetytorów.');
      }
      const v = await body(req);
      if (v.acceptTerms !== true || v.startNow !== true) {
        fail(400, 'Zaakceptuj regulamin przed złożeniem zamówienia.');
      }
      let p = db.payments.find(
        (p) => p.userId === u.id && ['awaiting_transfer', 'submitted'].includes(p.status)
      );
      if (!p) {
        const now = Date.now();
        p = {
          id: crypto.randomUUID(),
          reference: 'TAB-' + crypto.randomBytes(5).toString('hex').toUpperCase(),
          userId: u.id,
          amount: 1499,
          currency: 'PLN',
          status: 'awaiting_transfer',
          createdAt: now,
          termsVersion: '2026-10-21',
          termsAcceptedAt: now,
          earlyStartRequestedAt: now,
        };
        db.payments.push(p);
        record(u, 'order_created', { paymentId: p.id });
        save();
      }
      json(res, { payment: p });
      return true;
    }
    const submitted = /^\/api\/billing\/([a-f0-9-]+)\/submit$/.exec(route);
    if (submitted && req.method === 'POST') {
      const p = db.payments.find((p) => p.id === submitted[1] && p.userId === u.id);
      if (!p) {
        fail(404, 'Nie znaleziono zamówienia.');
      }
      if (p.status === 'submitted') {
        json(res, { payment: p });
        return true;
      }
      if (p.status !== 'awaiting_transfer') {
        fail(409, 'To zgłoszenie zostało już rozpatrzone.');
      }
      const v = await body(req);
      if (typeof v.payer !== 'string' || v.payer.trim().length < 2 || v.payer.length > 100) {
        fail(400, 'Podaj nazwę nadawcy widoczną na przelewie.');
      }
      p.payer = v.payer.trim();
      p.submittedAt = Date.now();
      p.reviewDueAt = p.submittedAt + 86400000;
      p.status = 'submitted';
      record(u, 'payment_submitted', { paymentId: p.id });
      save();
      json(res, { payment: p });
      return true;
    }
    if (route === '/api/admin/payments' && req.method === 'GET') {
      json(res, {
        payments: db.payments.slice().reverse().map(ticket),
        admins: owner(u)
          ? db.users.filter(admin).map((u) => ({ email: u.email, id: u.id, owner: owner(u) }))
          : [],
        isOwner: owner(u),
        audit: db.audit.slice(-100).reverse(),
      });
      return true;
    }
    const decision = /^\/api\/admin\/payments\/([a-f0-9-]+)\/decision$/.exec(route);
    if (decision && req.method === 'POST') {
      const v = await body(req);
      const p = db.payments.find((p) => p.id === decision[1]);
      if (!p) {
        fail(404, 'Nie znaleziono zgłoszenia.');
      }
      if (!['approve', 'reject'].includes(v.decision)) {
        fail(400, 'Nieprawidłowa decyzja.');
      }
      if (p.userId === u.id) {
        fail(403, 'Własną płatność musi sprawdzić inny administrator.');
      }
      if (p.status !== 'submitted') {
        fail(409, 'Zgłoszenie zostało już rozpatrzone lub nie zgłoszono przelewu.');
      }
      if (v.decision === 'approve' && v.confirmedInBank !== true) {
        fail(400, 'Najpierw potwierdź wpływ 14,99 zł na rachunku.');
      }
      if (
        v.decision === 'reject' &&
        (!String(v.note || '').trim() || String(v.note).length > 500)
      ) {
        fail(400, 'Podaj powód odrzucenia (do 500 znaków).');
      }
      p.status = v.decision === 'approve' ? 'approved' : 'rejected';
      p.reviewedAt = Date.now();
      p.reviewedBy = u.id;
      p.note = String(v.note || '').slice(0, 500);
      if (p.status === 'approved') {
        const customer = db.users.find((c) => c.id === p.userId);
        p.periodStart = Math.max(Date.now(), customer.paidUntil || 0);
        p.periodEnd = nextMonth(p.periodStart);
        customer.paidUntil = p.periodEnd;
      }
      record(u, 'payment_' + p.status, { paymentId: p.id });
      save();
      json(res, { payment: ticket(p) });
      return true;
    }
    if (route === '/api/admin/administrators' && req.method === 'POST') {
      if (!owner(u)) {
        fail(403, 'Tylko właściciel może zmieniać administratorów.');
      }
      const v = await body(req);
      const target = db.users.find(
        (c) =>
          c.email ===
            String(v.email || '')
              .trim()
              .toLowerCase() && c.verified
      );
      if (!target) {
        fail(404, 'Ta osoba musi najpierw założyć i potwierdzić konto.');
      }
      if (owner(target)) {
        fail(400, 'Nie można usunąć właściciela.');
      }
      if (!['add', 'remove'].includes(v.action)) {
        fail(400, 'Nieprawidłowa operacja.');
      }
      db.admins = db.admins.filter((id) => id !== target.id);
      if (v.action === 'add') {
        db.admins.push(target.id);
      }
      record(u, 'admin_' + v.action, { targetId: target.id });
      save();
      json(res, { ok: true });
      return true;
    }
    fail(404, 'Nie znaleziono.');
  }
  return { handle, summary, access, admin, owner };
};
module.exports.nextMonth = nextMonth;
