let account = null;
let emailMode = 'preview';
let roomEvents = null;
let lastView = [];
let undoLocal = [];
let redoLocal = [];
let outgoing = [];
let sending = false;
let currentFlush = null;
const clientId = crypto.randomUUID();
const remotePointers = new Map();
let roomReady = false;
let opsRetry = null;
let roomLastSeen = 0;
setInterval(() => {
  if (currentBoard && roomEvents && !document.hidden && Date.now() - roomLastSeen > 45000) {
    connectRoom(currentBoard);
  }
}, 5000);
window.addEventListener('online', () => {
  if (currentBoard && roomEvents) {
    connectRoom(currentBoard);
  }
});
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && currentBoard && roomEvents && Date.now() - roomLastSeen > 30000) {
    connectRoom(currentBoard);
  }
});
function retryOps() {
  clearTimeout(opsRetry);
  if (outgoing.length) {
    opsRetry = setTimeout(() => flushOps(), 3000);
  }
}
window.addEventListener('online', () => flushOps());
async function api(route, data) {
  const r = await fetch('/api' + route, {
    signal: AbortSignal.timeout(20000),
    method: data === undefined ? 'GET' : 'POST',
    headers: data === undefined ? {} : { 'Content-Type': 'application/json' },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const v = await r.json().catch(() => ({ error: 'Połączenie z serwerem przerwane. Ponawiam…' }));
  if (!r.ok) {
    if (r.status === 402) {
      upgradeOffer();
    }
    throw Error(v.error || 'Błąd połączenia.');
  }
  return v;
}
const blank = () => ({ folders: [], boards: {}, savedBoards: [] });
function statusText(text) {
  $('.save-ind').textContent = text;
}
function accountUI() {
  $('#boardAccount').innerHTML = account
    ? `<span class="identity">${escapeHTML(account.nickname)} · ${account.role === 'tutor' ? 'Korepetytor' : 'Uczeń'}</span><button class="btn btn-small btn-outline" data-action="account-home">Moje tablice</button><button class="btn btn-small btn-quiet" data-action="logout">Wyloguj</button>`
    : `<span class="identity">Gość</span><button class="btn btn-small btn-outline" data-action="login">Zaloguj się</button><button class="btn btn-small btn-primary" data-action="start">Załóż konto</button>`;
  if (currentBoard) {
    const temporary = getBoard(currentBoard)?.temporary;
    $('.board-subtitle').textContent = temporary ? 'Gość' : 'Pracownia';
    $('#guestNotice').hidden = !temporary;
    $('#guestNotice').textContent = account
      ? 'Tablica tymczasowa. Kliknij „Zapisz kopię”, aby zachować ją na koncie.'
      : 'Jedna tablica bez konta. Nie zapisujemy jej na stałe. Załóż konto, aby zachować notatki.';
    statusText(
      temporary ? 'Tymczasowa' : getBoard(currentBoard)?.readOnly ? 'Tylko odczyt' : 'Zapisano'
    );
  }
  const p = $('.profile');
  if (p) {
    p.innerHTML = `<span class="avatar">${escapeHTML((account?.nickname || 'G').slice(0, 2).toUpperCase())}</span><div><strong>${escapeHTML(account?.nickname || 'Gość')}</strong><small>${account?.role === 'student' ? 'Uczeń' : 'Korepetytor'}</small></div>`;
  }
}
let storeTimer;
store = () => {
  if (!account) {
    return;
  }
  clearTimeout(storeTimer);
  storeTimer = setTimeout(
    () => api('/workspace', { folders: state.folders }).catch((e) => notify(e.message)),
    200
  );
};
async function enterGuest() {
  try {
    const v = await api('/boards', { name: 'Moja tablica', temporary: true });
    state.boards[v.board.id] = v.board;
    await openBoard(v.board.id);
  } catch (e) {
    notify(e.message);
  }
}
function confirmationView(v, email) {
  modal(
    `<div class="auth-symbol">✉</div><h2>Sprawdź swoją pocztę</h2><p>Potwierdź adres <strong>${escapeHTML(email)}</strong>, a potem zaloguj się na swoje konto.</p>${v.previewUrl ? `<div class="local-mail"><strong>Podgląd lokalny wiadomości</strong><p>E-mail nie został wysłany. Ten link pozwala przetestować potwierdzenie na tym komputerze.</p><button class="btn btn-primary" id="previewConfirm">Potwierdź adres e-mail</button></div>` : '<p>Link jest ważny przez 30 minut. Sprawdź także folder spam.</p>'}<div class="modal-actions"><button class="btn btn-outline" data-action="close-modal">Wróć do tablicy</button><button class="btn btn-primary" data-action="login">Przejdź do logowania</button></div>`
  );
  if (v.previewUrl) {
    $('#previewConfirm').onclick = async () => {
      try {
        await api('/verify', { token: new URL(v.previewUrl).hash.slice(8) });
        auth(true);
        notify('Adres potwierdzony. Możesz się zalogować.');
      } catch (e) {
        notify(e.message);
      }
    };
  }
}
auth = function (loginMode = false) {
  let role = 'tutor';
  let step = loginMode ? 2 : 1;
  let draft = { nickname: '', email: '', password: '' };
  function draw() {
    modal(
      `<div class="auth-tabs"><button id="tabSignup" class="${loginMode ? '' : 'active'}">Załóż konto</button><button id="tabLogin" class="${loginMode ? 'active' : ''}">Zaloguj się</button></div>${!loginMode ? `<div class="signup-progress" aria-label="Krok ${step} z 3"><span class="active">1 · Rola</span><span class="${step >= 2 ? 'active' : ''}">2 · Konto</span><span>3 · E-mail</span></div>` : ''}<h2>${loginMode ? 'Dobrze Cię widzieć.' : step === 1 ? 'Jak korzystasz z Teczki?' : 'Stwórz swoją przestrzeń.'}</h2>${step === 1 ? `<div class="role-options"><button class="role-option ${role === 'tutor' ? 'selected' : ''}" data-role="tutor" aria-pressed="${role === 'tutor'}"><span aria-hidden="true">↗</span><strong>Uczę innych</strong><small>Tablice, uczniowie i kalendarz.</small></button><button class="role-option ${role === 'student' ? 'selected' : ''}" data-role="student" aria-pressed="${role === 'student'}"><span aria-hidden="true">✎</span><strong>Uczę się</strong><small>Moja tablica i wspólne lekcje.</small></button></div><button id="signupContinue" class="btn btn-primary auth-primary">Dalej →</button><p class="helper">Zaczynasz za darmo. Bez karty.</p>` : `<form id="authForm">${loginMode ? '' : `<input type="hidden" name="role" value="${role}"/><label for="authNickname">Jak mamy Cię nazywać?</label><input id="authNickname" name="nickname" maxlength="30" autocomplete="nickname" required value="${escapeHTML(draft.nickname)}"/>`}<label for="authEmail">E-mail</label><input id="authEmail" name="email" type="email" maxlength="254" autocomplete="email" required placeholder="ty@przyklad.pl" value="${escapeHTML(draft.email)}"/><label for="authPassword">Hasło</label><div class="password-field"><input id="authPassword" name="password" type="password" minlength="10" maxlength="128" autocomplete="${loginMode ? 'current-password' : 'new-password'}" required aria-describedby="passwordHint"/><button type="button" id="togglePassword" aria-label="Pokaż hasło" aria-pressed="false">Pokaż</button></div><p class="helper" id="passwordHint">${loginMode ? '' : '10–128 znaków. Możesz użyć długiej frazy.'}</p>${!loginMode ? '<label for="confirmPassword">Powtórz hasło</label><input id="confirmPassword" type="password" autocomplete="new-password" required/><p class="helper">Tworząc konto, akceptujesz <a href="/terms.html" target="_blank" rel="noopener">regulamin</a>. <a href="/privacy.html" target="_blank" rel="noopener">Prywatność</a>.</p>' : ''}<p id="authError" role="alert" class="form-error"></p><div class="modal-actions">${loginMode ? '' : '<button type="button" class="btn btn-outline" id="signupBack">← Wróć</button>'}<button type="submit" class="btn btn-primary">${loginMode ? 'Zaloguj się' : 'Utwórz bezpłatne konto →'}</button></div>${loginMode ? '<button type="button" class="btn btn-quiet" id="resendConfirmation">Wyślij ponownie link aktywacyjny</button>' : ''}</form>${emailMode === 'preview' ? '<p class="helper">Tryb lokalny · potwierdzenie bez wysyłania maila.</p>' : ''}`}`
    );
    $('#tabSignup').onclick = () => auth(false);
    $('#tabLogin').onclick = () => auth(true);
    if (step === 1) {
      $$('[data-role]').forEach(
        (b) =>
          (b.onclick = () => {
            role = b.dataset.role;
            $$('[data-role]').forEach((x) => {
              x.classList.toggle('selected', x === b);
              x.setAttribute('aria-pressed', String(x === b));
            });
          })
      );
      $('#signupContinue').onclick = () => {
        step = 2;
        draw();
      };
      return;
    }
    $('#authPassword').value = draft.password;
    $('#togglePassword').onclick = () => {
      const input = $('#authPassword');
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      $('#togglePassword').textContent = show ? 'Ukryj' : 'Pokaż';
      $('#togglePassword').setAttribute('aria-label', show ? 'Ukryj hasło' : 'Pokaż hasło');
      $('#togglePassword').setAttribute('aria-pressed', String(show));
    };
    if (!loginMode) {
      $('#signupBack').onclick = () => {
        draft = Object.fromEntries(new FormData($('#authForm')));
        step = 1;
        draw();
      };
      const validate = () =>
        $('#confirmPassword').setCustomValidity(
          $('#confirmPassword').value !== $('#authPassword').value
            ? 'Hasła muszą być takie same.'
            : ''
        );
      $('#confirmPassword').oninput = validate;
      $('#authPassword').oninput = validate;
    }
    if (loginMode) {
      $('#resendConfirmation').onclick = async () => {
        if (!$('#authForm').reportValidity()) {
          return;
        }
        const b = $('#resendConfirmation');
        b.disabled = true;
        try {
          const v = await api('/resend', {
            email: $('#authEmail').value,
            password: $('#authPassword').value,
          });
          confirmationView(v, $('#authEmail').value);
        } catch (e) {
          $('#authError').textContent = e.message;
          b.disabled = false;
        }
      };
    }
    $('#authForm').onsubmit = async (e) => {
      e.preventDefault();
      const form = e.currentTarget;
      const values = Object.fromEntries(new FormData(form));
      const button = form.querySelector('[type=submit]');
      button.disabled = true;
      button.textContent = loginMode ? 'Logowanie…' : 'Tworzenie konta…';
      form.setAttribute('aria-busy', 'true');
      $('#authError').textContent = '';
      try {
        const v = await api(loginMode ? '/login' : '/register', values);
        if (!loginMode) {
          confirmationView(v, values.email);
          return;
        }
        const previous = currentBoard && structuredClone(getBoard(currentBoard));
        demoMode = false;
        account = v.user;
        state = v.workspace;
        closeModal();
        if (previous) {
          state.boards[previous.id] = previous;
          await openBoard(previous.id);
          notify(
            previous.temporary
              ? 'Zalogowano. Zapisz kopię, aby zachować tę tablicę.'
              : 'Zalogowano.'
          );
        } else {
          showApp('dashboard');
          accountUI();
        }
      } catch (err) {
        $('#authError').textContent = err.message;
      } finally {
        button.disabled = false;
        button.textContent = loginMode ? 'Zaloguj się' : 'Utwórz bezpłatne konto →';
        form.removeAttribute('aria-busy');
      }
    };
    (loginMode ? $('#authEmail') : $('#authNickname')).focus();
  }
  draw();
};
