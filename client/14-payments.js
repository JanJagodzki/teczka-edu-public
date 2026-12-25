function syncAdminNavigation() {
  const existing = $('#adminNavigation');
  if (account?.subscription?.isAdmin !== true) {
    existing?.remove();
    return;
  }
  if (existing) {
    return;
  }
  const btn = document.createElement('button');
  btn.id = 'adminNavigation';
  btn.className = 'side-item';
  btn.dataset.action = 'admin';
  btn.title = 'Płatności · administracja';
  btn.setAttribute('aria-label', 'Płatności · administracja');
  btn.innerHTML = ico('credit-card') + '<span>Płatności · administracja</span>';
  $('.sidebar .bottom').before(btn);
}
const baseAccountUI = accountUI;
accountUI = function () {
  baseAccountUI();
  const navLogin = $('#landingLogin');
  if (navLogin) {
    navLogin.textContent = account ? 'Moje tablice' : 'Zaloguj się';
    navLogin.dataset.action = account ? 'account-home' : 'login';
    $('#landingRegister').hidden = !!account;
    $('#landingRegister').style.display = account ? 'none' : '';
  }
  const topAvatar = $('.top-actions .avatar');
  if (topAvatar) {
    topAvatar.textContent = (account?.nickname || '').slice(0, 2).toUpperCase();
  }
  const sub = account?.subscription;
  const box = $('.trial-box');
  if (box) {
    box.innerHTML = account
      ? `<strong>${sub?.isAdmin ? 'Administrator' : sub?.paidUntil > Date.now() ? 'Plan miesięczny' : sub?.active ? 'Plan miesięczny' : 'Plan darmowy'}</strong><p>${sub?.isAdmin ? 'Zarządzanie pracownią' : sub?.active ? 'Dostęp do ' + datePL(Math.max(sub.paidUntil || 0, sub.trialUntil || 0)) : '1 tablica · 1 folder'}</p><button class="btn btn-outline btn-small" data-action="pricing">${sub?.active ? 'Twój plan' : 'Rozszerz plan'} ↗</button>`
      : '';
  }
  syncAdminNavigation();
  const logout = $('#dashboardLogout');
  if (!logout) {
    const b = document.createElement('button');
    b.id = 'dashboardLogout';
    b.className = 'btn btn-quiet btn-small';
    b.dataset.action = 'logout';
    b.textContent = 'Wyloguj';
    $('.profile').after(b);
  }
};
async function plan() {
  if (!account) {
    return auth(false);
  }
  try {
    const v = await api('/billing');
    account.subscription = v.subscription;
    accountUI();
    if (v.subscription.isAdmin) {
      modal(
        '<span class="small-label">KONTO ADMINISTRATORA</span><h2>Pełny dostęp administracyjny</h2><p>Bez opłat i bez terminu wygaśnięcia, dopóki masz uprawnienia administratora.</p><p>Możesz tworzyć kolejne tablice i foldery. Nie musisz kupować ani potwierdzać własnego planu.</p><div class="modal-actions"><button class="btn btn-outline" data-action="close-modal">Zamknij</button><button class="btn btn-primary" data-action="admin">Panel administracji</button></div>'
      );
      return;
    }
    const pending = v.payments.find((p) => ['awaiting_transfer', 'submitted'].includes(p.status));
    if (pending) {
      return transferView(pending, v);
    }
    modal(
      `<span class="small-label">TECZKA / PLAN MIESIĘCZNY</span><h2>Twoja pracownia.</h2><div class="payment-total">14,99 zł <small>/ miesiąc</small></div><p>Zapisane tablice, foldery i wspólna praca na żywo.</p><div class="payment-detail"><span>Metoda płatności</span><strong>Przelew na telefon BLIK</strong></div><div class="payment-detail"><span>Odnowienie</span><strong>Ręczne, bez automatycznych opłat</strong></div><p class="helper">Miesiąc dostępu od zatwierdzenia przelewu. Jeśli masz aktywny plan, nowy miesiąc zostanie dodany do jego końca.</p><p class="seller-info">Sprzedawca: ${escapeHTML(v.seller.name)}<br>${escapeHTML(v.seller.address)}<br>${escapeHTML(v.seller.email)}</p><label class="terms-check"><input id="termsConsent" type="checkbox"/><span>Akceptuję <a href="/terms.html" target="_blank" rel="noopener">regulamin</a> i zapoznałem/am się z <a href="/privacy.html" target="_blank" rel="noopener">polityką prywatności</a>.</span></label><label class="terms-check"><input id="startService" type="checkbox"/><span>Żądam aktywacji usługi po sprawdzeniu płatności, przed upływem 14 dni na odstąpienie. W razie odstąpienia rozliczenie może być proporcjonalne do wykorzystanej usługi.</span></label><p class="form-error" id="paymentError" role="alert"></p><div class="modal-actions"><button class="btn btn-outline" data-action="close-modal">Wróć</button><button id="placeOrder" class="btn btn-primary">Zamawiam i płacę 14,99 zł</button></div>${paymentHistory(v.payments)}`
    );
    $('#placeOrder').onclick = async () => {
      const button = $('#placeOrder');
      if (!$('#termsConsent').checked || !$('#startService').checked) {
        $('#paymentError').textContent = 'Zaznacz zgodę na regulamin i rozpoczęcie usługi.';
        return;
      }
      button.disabled = true;
      try {
        const r = await api('/billing/order', { acceptTerms: true, startNow: true });
        transferView(r.payment, v);
      } catch (e) {
        $('#paymentError').textContent = e.message;
        button.disabled = false;
      }
    };
  } catch (e) {
    notify(e.message);
  }
}
function paymentHistory(payments) {
  return payments.length
    ? `<div class="payment-history"><strong>Historia zamówień</strong>${payments.map((p) => `<div class="payment-item"><div>${escapeHTML(p.reference)} · ${datePL(p.createdAt)}${p.note ? `<br>${escapeHTML(p.note)}` : ''}${p.periodEnd ? `<br>Dostęp do ${datePL(p.periodEnd)}` : ''}</div><span class="status-tag ${p.status}">${paymentLabels[p.status]}</span></div>`).join('')}</div>`
    : '';
}
function transferView(p, v) {
  const pending = p.status === 'submitted';
  modal(
    `<span class="small-label">ZAMÓWIENIE ${escapeHTML(p.reference)}</span><h2>${pending ? 'Przelew czeka na sprawdzenie.' : 'Przykładowa płatność. Nie wysyłaj pieniędzy.'}</h2><div class="payment-total">14,99 zł</div><div class="payment-detail"><span>Numer telefonu</span><strong class="payment-phone">000 000 000</strong></div><button class="btn btn-quiet btn-small" id="copyPhone">Kopiuj numer</button><div class="payment-detail"><span>Odbiorca</span><strong>Przykładowy usługodawca</strong></div><div class="payment-detail"><span>Tytuł przelewu</span><strong class="payment-reference">${escapeHTML(p.reference)}</strong></div><button class="btn btn-quiet btn-small" id="copyReference">Kopiuj tytuł</button><p class="payment-note">Przelew zweryfikujemy w ciągu 24 godzin od zgłoszenia.${pending ? `<br>Zgłoszono: ${new Date(p.submittedAt).toLocaleString('pl-PL')}.` : ''}</p>${pending ? '<p>Po zatwierdzeniu aktywujemy Twój plan. Status sprawdzisz tutaj.</p>' : `<p class="helper">W aplikacji banku wybierz przelew na telefon BLIK i wpisz powyższe dane. Nie podawaj tutaj kodu BLIK.</p><form id="transferForm"><label for="payerName">Imię i nazwisko nadawcy przelewu</label><input id="payerName" maxlength="100" minlength="2" required autocomplete="name"/><p id="paymentError" class="form-error" role="alert"></p><div class="modal-actions"><button class="btn btn-outline" type="button" data-action="close-modal">Wrócę później</button><button class="btn btn-primary" type="submit">Przelew wysłany. zgłoś</button></div></form>`}${pending ? '<div class="modal-actions"><button class="btn btn-outline" data-action="close-modal">Zamknij</button><button class="btn btn-primary" data-action="pricing">Odśwież status</button></div>' : ''}`
  );
  $('#copyPhone').onclick = () =>
    navigator.clipboard
      .writeText('000000000')
      .then(() => notify('Skopiowano numer'))
      .catch(() => notify('Numer: 000 000 000'));
  $('#copyReference').onclick = () =>
    navigator.clipboard
      .writeText(p.reference)
      .then(() => notify('Skopiowano tytuł'))
      .catch(() => notify(p.reference));
  if (!pending) {
    $('#transferForm').onsubmit = async (e) => {
      e.preventDefault();
      const b = e.currentTarget.querySelector('[type=submit]');
      b.disabled = true;
      try {
        const r = await api('/billing/' + p.id + '/submit', { payer: $('#payerName').value });
        transferView(r.payment, v);
      } catch (err) {
        $('#paymentError').textContent = err.message;
        b.disabled = false;
      }
    };
  }
}
async function adminPanel() {
  if (account?.subscription?.isAdmin !== true) {
    showApp('dashboard');
    notify('Panel jest dostępny tylko dla administratorów.');
    return;
  }
  const root = $('#mainBody');
  $('#breadcrumb').textContent = 'Administracja / Płatności';
  root.innerHTML = '<div class="admin-head"><h1>Płatności</h1><span>Wczytywanie…</span></div>';
  try {
    const v = await api('/admin/payments');
    if (currentSection !== 'admin') {
      return;
    }
    const pending = v.payments.filter((p) => p.status === 'submitted').length;
    root.innerHTML = `<div class="admin-head"><div><span class="small-label">ADMINISTRACJA</span><h1>Płatności <small data-layout="count">${pending} do sprawdzenia</small></h1></div><button class="btn btn-outline" id="refreshTickets">Odśwież</button></div><div class="ticket-list">${v.payments.length ? v.payments.map((p) => `<article class="ticket-card"><div class="ticket-top"><h3>${escapeHTML(p.reference)} · 14,99 zł</h3><span class="status-tag ${p.status}">${paymentLabels[p.status]}</span></div><div class="ticket-meta"><span>${escapeHTML(p.customer)}</span><span>Nadawca: ${escapeHTML(p.payer || '—')}</span><span>${datePL(p.createdAt)}</span></div>${p.status === 'submitted' ? `<p class="helper ${p.reviewDueAt < Date.now() ? 'ticket-overdue' : ''}">Termin: ${new Date(p.reviewDueAt).toLocaleString('pl-PL')}${p.reviewDueAt < Date.now() ? ' · po terminie' : ''}</p><button class="btn btn-primary" data-review="${p.id}">Sprawdź zgłoszenie</button>` : ''}${p.note ? `<p class="helper">${escapeHTML(p.note)}</p>` : ''}${p.periodEnd ? `<p class="helper">Dostęp do ${datePL(p.periodEnd)}</p>` : ''}</article>`).join('') : '<p>Brak zgłoszeń płatności.</p>'}</div>${v.isOwner ? `<section class="admin-people"><h2>Administratorzy</h2><p class="helper">Dodaj osobę z potwierdzonym kontem. Otrzyma dostęp do danych płatności i ich zatwierdzania.</p><form class="admin-form" id="addAdminForm"><input type="email" id="newAdminEmail" aria-label="E-mail nowego administratora" placeholder="Adres e-mail" required/><button class="btn btn-primary">Dodaj administratora</button></form>${v.admins.map((a) => `<div class="admin-person"><span>${escapeHTML(a.email)}${a.owner ? ' · właściciel' : ''}</span>${a.owner ? '' : `<button class="btn btn-quiet btn-small" data-remove-admin="${escapeHTML(a.email)}">Usuń uprawnienia</button>`}</div>`).join('')}</section>` : ''}<details class="admin-audit"><summary>Historia działań</summary>${v.audit.map((a) => `<div>${new Date(a.at).toLocaleString('pl-PL')} · ${escapeHTML(a.action)} · ${escapeHTML(a.paymentId || a.targetId || '')}</div>`).join('')}</details>`;
    $('#refreshTickets').onclick = adminPanel;
    $$('[data-review]').forEach(
      (b) => (b.onclick = () => reviewTicket(v.payments.find((p) => p.id === b.dataset.review)))
    );
    if (v.isOwner) {
      $('#addAdminForm').onsubmit = (e) => {
        e.preventDefault();
        confirmAdmin($('#newAdminEmail').value, 'add');
      };
      $$('[data-remove-admin]').forEach(
        (b) => (b.onclick = () => confirmAdmin(b.dataset.removeAdmin, 'remove'))
      );
    }
  } catch (e) {
    root.innerHTML = `<p role="alert">${escapeHTML(e.message)}</p>`;
  }
}
function confirmAdmin(email, operation) {
  modal(
    `<h2>${operation === 'add' ? 'Dodać administratora?' : 'Usunąć uprawnienia?'}</h2><p>${escapeHTML(email)}</p><p>${operation === 'add' ? 'Ta osoba będzie mogła przeglądać dane płatności i aktywować subskrypcje.' : 'Ta osoba utraci dostęp do panelu administracji.'}</p><div class="modal-actions"><button class="btn btn-outline" data-action="close-modal">Anuluj</button><button class="btn btn-primary" id="confirmAdminChange">${operation === 'add' ? 'Nadaj uprawnienia' : 'Usuń uprawnienia'}</button></div>`
  );
  $('#confirmAdminChange').onclick = async () => {
    try {
      await api('/admin/administrators', { email, action: operation });
      closeModal();
      adminPanel();
    } catch (e) {
      notify(e.message);
    }
  };
}
function reviewTicket(p) {
  modal(
    `<span class="small-label">${escapeHTML(p.reference)}</span><h2>Sprawdź wpływ przelewu.</h2><p>${escapeHTML(p.customer)}<br>Nadawca: ${escapeHTML(p.payer)}<br>Kwota: <strong>14,99 zł</strong></p><label class="terms-check"><input type="checkbox" id="bankConfirmed"/><span>Sprawdziłem/am rachunek bankowy. Wpłynęło 14,99 zł z tym tytułem przelewu.</span></label><label for="reviewNote">Notatka / powód odrzucenia</label><input id="reviewNote" maxlength="500"/><p class="form-error" id="reviewError" role="alert"></p><div class="modal-actions"><button class="btn btn-outline" data-action="close-modal">Anuluj</button><button class="btn btn-outline" id="rejectPayment">Odrzuć</button><button class="btn btn-primary" id="approvePayment">Zatwierdź i aktywuj</button></div>`
  );
  async function decide(decision) {
    const buttons = [$('#approvePayment'), $('#rejectPayment')];
    buttons.forEach((b) => (b.disabled = true));
    try {
      await api('/admin/payments/' + p.id + '/decision', {
        decision,
        confirmedInBank: $('#bankConfirmed').checked,
        note: $('#reviewNote').value,
      });
      closeModal();
      adminPanel();
    } catch (e) {
      $('#reviewError').textContent = e.message;
      buttons.forEach((b) => (b.disabled = false));
    }
  }
  $('#approvePayment').onclick = () => decide('approve');
  $('#rejectPayment').onclick = () => decide('reject');
}
const previousRender = renderApp;
renderApp = function () {
  if (currentSection === 'admin') {
    adminPanel();
    return;
  }
  previousRender();
};
const previousAction = action;
action = function (name) {
  if (name === 'pricing') {
    return plan();
  }
  if (name === 'admin') {
    if (account?.subscription?.isAdmin !== true) {
      return notify('Panel jest dostępny tylko dla administratorów.');
    }
    closeModal();
    endBoard();
    showApp('admin');
    return;
  }
  previousAction(name);
};
let demoMode = false;
function upgradeOffer() {
  if (account?.role === 'student') {
    notify('Konto ucznia ma jedną własną tablicę. Do lekcji dołączasz przez link korepetytora.');
    return;
  }
  if (account) {
    return plan();
  }
  modal(
    '<span class="small-label">PLAN KOREPETYTORA</span><h2>Więcej miejsca na lekcje.</h2><div class="payment-total">14,99 zł <small>/ miesiąc</small></div><p>Darmowy limit to jeden folder i jedna tablica. Plan miesięczny pozwala tworzyć kolejne.</p><p>Załóż konto korepetytora, potwierdź e-mail i wybierz plan. Płatność przelewem na telefon BLIK.</p><div class="modal-actions"><button class="btn btn-outline" data-action="close-modal">Zostań przy darmowym</button><button class="btn btn-primary" data-action="start">Załóż konto korepetytora</button></div>'
  );
}
