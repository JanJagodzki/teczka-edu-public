async function enterDemo() {
  if (account) {
    endBoard();
    showApp('dashboard');
    return;
  }
  try {
    await flushOps();
    const v = await api('/boards', { name: 'Moja pierwsza lekcja', temporary: true });
    demoMode = true;
    state = {
      folders: [
        { id: 'demo-folder', name: 'Moje lekcje', color: 0, boards: [v.board.id], files: [] },
      ],
      boards: { [v.board.id]: v.board },
      savedBoards: [],
    };
    currentFolder = 'demo-folder';
    endBoard();
    currentBoard = null;
    window.history.replaceState(null, '', '/#demo');
    showApp('dashboard');
    accountUI();
  } catch (e) {
    notify(e.message);
  }
}
const workflowCreateBoard = createBoard;
createBoard = function () {
  if (demoMode || account?.role === 'student') {
    return upgradeOffer();
  }
  return workflowCreateBoard();
};
createFolder = function () {
  if (
    demoMode ||
    !account ||
    account.role === 'student' ||
    (!account.subscription?.active && state.folders.length >= 1)
  ) {
    return upgradeOffer();
  }
  askName('Nowy folder', 'Nadaj folderowi nazwę.', '', async (name) => {
    try {
      const f = {
        id: uid(),
        name,
        color: state.folders.length % palette.length,
        boards: [],
        files: [],
      };
      const next = [...state.folders, f];
      await api('/workspace', { folders: next });
      state.folders = next;
      currentFolder = f.id;
      activeTab = 'boards';
      navigate('folder');
    } catch (e) {
      notify(e.message);
    }
  });
};
const workflowRename = renameFolder;
renameFolder = function (id) {
  if (account?.role === 'student') {
    return;
  }
  workflowRename(id);
};
const workflowCopy = saveCopy;
saveCopy = function () {
  if (account?.role === 'student') {
    return upgradeOffer();
  }
  return workflowCopy();
};
const workflowPlan = plan;
plan = function () {
  if (!account || account.role === 'student') {
    return upgradeOffer();
  }
  return workflowPlan();
};
const workflowAccountUI = accountUI;
accountUI = function () {
  workflowAccountUI();
  if (demoMode && !account) {
    $('.trial-box').innerHTML =
      '<strong>Demo pracowni</strong><p>1 folder · 1 tablica</p><button class="btn btn-outline btn-small" data-action="pricing">Więcej miejsca ↗</button>';
    $('.profile').innerHTML =
      '<span class="avatar">D</span><div><strong>Demo</strong><small>Korepetytor</small></div>';
  }
  if (account?.role === 'student') {
    $('.trial-box').innerHTML =
      '<strong>Konto ucznia</strong><p>Twoja tablica i lekcje z korepetytorem.</p>';
  }
  if (currentBoard && getBoard(currentBoard)?.expiresAt) {
    $('.board-subtitle').textContent =
      'Tymczasowa · do ' +
      new Date(getBoard(currentBoard).expiresAt).toLocaleString('pl-PL', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
  }
};
const workflowRender = renderApp;
renderApp = function () {
  workflowRender();
  if (account?.role === 'student') {
    $$(
      '[data-action="new-folder"],[data-action="new-board"],[data-rename-folder],[data-action="upload"],.side-item[data-action="pricing"]'
    ).forEach((el) => {
      el.hidden = true;
      el.style.display = 'none';
    });
  }
  accountUI();
};
const workflowAction = action;
action = function (name) {
  if (name === 'demo') {
    return enterDemo();
  }
  if (name === 'back-board' && demoMode && !account) {
    endBoard();
    currentBoard = null;
    window.history.replaceState(null, '', '/#demo');
    showApp('dashboard');
    return;
  }
  if (name === 'guest-board' && account?.role === 'student') {
    const b = Object.values(state.boards).find((b) => !b.temporary);
    if (b) {
      return openBoard(b.id);
    }
    return;
  }
  if (name === 'upload' && demoMode) {
    return notify('Dodawanie plików jest dostępne po założeniu konta.');
  }
  return workflowAction(name);
};
let refreshingSession = false;
async function refreshSessionRole() {
  if (refreshingSession) {
    return;
  }
  refreshingSession = true;
  try {
    const v = await api('/me');
    if ((account?.id || null) !== (v.user?.id || null)) {
      account = v.user;
      state = v.workspace || blank();
      demoMode = false;
      if (!currentBoard) {
        account ? showApp('dashboard') : showHome();
      }
    } else {
      account = v.user;
    }
    accountUI();
    if (currentSection === 'admin' && !account?.subscription?.isAdmin) {
      showApp('dashboard');
    }
  } catch {
  } finally {
    refreshingSession = false;
  }
}
window.addEventListener('focus', refreshSessionRole);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    refreshSessionRole();
  }
});
