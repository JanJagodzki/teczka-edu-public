action = function (name) {
  if (name === 'guest-board') {
    return enterGuest();
  }
  if (name === 'login') {
    return auth(true);
  }
  if (name === 'start') {
    return auth(false);
  }
  if (name === 'account-home') {
    if (!account) {
      return auth(false);
    }
    endBoard();
    showApp('dashboard');
    return;
  }
  if (name === 'logout') {
    finishStroke();
    flushOps()
      .then(() => api('/logout', {}))
      .then(() => {
        endBoard();
        demoMode = false;
        account = null;
        state = blank();
        accountUI();
        showHome();
      })
      .catch((e) => notify(e.message));
    return;
  }
  if (name === 'back-board') {
    endBoard();
    account ? showApp('dashboard') : showHome();
    return;
  }
  if (name === 'save-board') {
    if (!account) {
      return auth(false);
    }
    if (getBoard(currentBoard)?.temporary) {
      return saveCopy();
    }
    return flushOps();
  }
  if (name === 'help') {
    modal(
      '<h2>Tablica do wspólnej nauki</h2><p>P. pisak, H. zakreślacz, E. gumka, V. przesuwanie. Ctrl+Z cofa Twoją zmianę. Udostępnij link, aby zobaczyć kursor drugiej osoby.</p><p>Gość ma jedną tymczasową tablicę. Konto korepetytora lub ucznia pozwala zachować tablice.</p><button class="btn btn-primary" data-action="close-modal">Rozumiem</button>'
    );
    return;
  }
  oldAction(name);
};
window.addEventListener('beforeunload', (e) => {
  if (outgoing.length || gesture) {
    e.preventDefault();
    e.returnValue = '';
  }
});
async function boot() {
  try {
    const v = await api('/me');
    account = v.user;
    emailMode = v.mailMode;
    state = v.workspace || blank();
    accountUI();
    if (location.hash.startsWith('#verify=')) {
      const t = location.hash.slice(8);
      window.history.replaceState(null, '', '/');
      modal(
        '<h2>Potwierdź adres e-mail</h2><p>Kliknij poniżej, aby aktywować konto.</p><button class="btn btn-primary" id="confirmAccount">Potwierdzam adres e-mail</button>'
      );
      $('#confirmAccount').onclick = async () => {
        try {
          await api('/verify', { token: t });
          auth(true);
          notify('Konto potwierdzone. Zaloguj się.');
        } catch (e) {
          notify(e.message);
        }
      };
    } else if (location.hash.startsWith('#board=')) {
      await openBoard(location.hash.slice(7));
    } else if (account) {
      showApp(
        location.hash === '#admin' && account.subscription?.isAdmin === true
          ? 'admin'
          : 'dashboard'
      );
    } else if (location.hash === '#demo') {
      await enterDemo();
    }
  } catch (e) {
    statusText('Łączenie z serwerem…');
    setTimeout(boot, 4000);
  }
}
const datePL = (t) => new Date(t).toLocaleDateString('pl-PL');
const paymentLabels = {
  awaiting_transfer: 'Oczekuje na przelew',
  submitted: 'Weryfikacja',
  approved: 'Zatwierdzono',
  rejected: 'Odrzucono',
};
