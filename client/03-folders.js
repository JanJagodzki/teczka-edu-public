function navigate(section) {
  currentSection = section;
  $$('.side-item[data-section]').forEach((btn) =>
    btn.classList.toggle('active', btn.dataset.section === section)
  );
  renderApp();
}
function renderApp() {
  const body = $('#mainBody');
  if (currentSection === 'folder') {
    const f = folder(currentFolder);
    if (!f) {
      navigate('dashboard');
      return;
    }
    $('#breadcrumb').innerHTML =
      `Przestrzeń / <a href="#" data-section="folders">Moi uczniowie</a> / <strong>${escapeHTML(f.name)}</strong>`;
    renderFolder(f, body);
    return;
  }
  $('#breadcrumb').innerHTML =
    `Przestrzeń / <strong>${currentSection === 'folders' ? 'Moi uczniowie' : currentSection === 'shared' ? 'Udostępnione' : 'Pulpit'}</strong>`;
  if (currentSection === 'shared') {
    renderShared(body);
    return;
  }
  const filtered = state.folders.filter((f) =>
    f.name.toLowerCase().includes(searchTerm.toLowerCase())
  );
  const allBoards = Object.keys(state.boards).length;
  const allFiles = state.folders.reduce((s, f) => s + f.files.length, 0);
  body.innerHTML = `<div class="headrow"><div><div class="eyebrow">Twoja przestrzeń do nauki</div><h1>${currentSection === 'folders' ? 'Moi uczniowie' : 'Twoja pracownia'}</h1><p></p></div><button class="btn btn-primary" data-action="new-folder">${ico('plus')} Nowy folder</button></div>${currentSection === 'dashboard' ? `<div class="stat-grid"><div class="stat-card"><span class="stat-icon">${ico('users')}</span><div><small>Foldery uczniów</small><strong>${state.folders.length}</strong></div></div><div class="stat-card"><span class="stat-icon">${ico('pen-tool')}</span><div><small>Twoje tablice</small><strong>${allBoards}</strong></div></div><div class="stat-card"><span class="stat-icon">${ico('files')}</span><div><small>Dodane pliki</small><strong>${allFiles}</strong></div></div></div>` : ''}<div class="section-bar" data-section="${currentSection}"><h2>Foldery uczniów</h2><small>${filtered.length} folderów</small></div><div class="folders-grid">${filtered.map(folderCard).join('')}<button class="folder-card new-folder" data-action="new-folder"><span>${ico('plus')}</span> Utwórz nowy folder</button></div>${currentSection === 'dashboard' ? renderRecentHTML() : ''}`;
}
function folderCard(f) {
  const c = palette[f.color % palette.length];
  return `<article class="folder-card" data-open-folder="${escapeHTML(f.id)}"><div class="folder-top"><span class="folder-glyph" data-folder="${c.color}">${ico('folder')}</span><button class="dots" data-rename-folder="${escapeHTML(f.id)}" title="Zmień nazwę">···</button></div><h3>${escapeHTML(f.name)}</h3><p>${f.boards.length} tablic · ${f.files.length} plików</p></article>`;
}
function renderRecentHTML() {
  const entries = state.folders
    .flatMap((f) => f.boards.map((id) => ({ board: getBoard(id), folder: f })))
    .filter((e) => e.board)
    .slice(-4)
    .reverse();
  return `<div class="recent"><div class="section-bar"><h2>Ostatnio używane tablice</h2></div><div class="recent-list">${entries.length ? entries.map(({ board, folder }) => `<div class="recent-row" data-open-board="${board.id}"><span class="recent-ico">${ico('pen-tool')}</span><div><strong>${escapeHTML(board.name)}</strong><small>${escapeHTML(folder.name)}</small></div><span class="right">Otwórz →</span></div>`).join('') : '<div class="empty">Nie masz jeszcze tablic.</div>'}</div></div>`;
}
function renderFolder(f, body) {
  body.innerHTML = `<div class="headrow"><div><div class="eyebrow">Folder ucznia</div><h1>${escapeHTML(f.name)}</h1><p>Przechowuj tablice i pliki z lekcji w jednym miejscu.</p></div><div class="folder-toolbar"><button class="btn btn-outline" data-action="upload">${ico('file-up')} Dodaj plik</button><button class="btn btn-primary" data-action="new-board">${ico('plus')} Nowa tablica</button></div></div><div class="folder-hint">${ico('check-circle', 'icon tiny')} Pliki do 20 MB każdy. Pliki są przechowywane tylko w tej przeglądarce. Synchronizacja plików nie jest jeszcze dostępna.</div><div data-layout="tabs"><button class="btn ${activeTab === 'boards' ? 'btn-quiet' : ''}" data-tab-button data-tab="boards">Tablice (${f.boards.length})</button><button class="btn ${activeTab === 'files' ? 'btn-quiet' : ''}" data-tab-button data-tab="files">Pliki (${f.files.length})</button></div>${
    activeTab === 'boards'
      ? `<div class="recent-list">${
          f.boards.length
            ? f.boards
                .map((id) => {
                  const b = getBoard(id);
                  return b
                    ? `<div class="recent-row" data-open-board="${id}"><span class="recent-ico">${ico('pen-tool')}</span><div><strong>${escapeHTML(b.name)}</strong><small>Tablica wektorowa • edytowalna</small></div><span class="right">Otwórz →</span></div>`
                    : '';
                })
                .join('')
            : `<div class="empty">${ico('pen-tool')}<h3>Nie ma tu jeszcze tablic</h3><p>Utwórz pierwszą tablicę, aby rozpocząć lekcję.</p><button class="btn btn-primary btn-small" data-action="new-board">${ico('plus')} Nowa tablica</button></div>`
        }</div>`
      : `<div class="recent-list">${f.files.length ? f.files.map((file) => `<div class="recent-row file-row" data-download-file="${file.id}"><span class="recent-ico">${ico('file-text')}</span><div><strong>${escapeHTML(file.name)}</strong><small>${(file.size / 1024 / 1024).toFixed(2)} MB</small></div><span class="right">Pobierz ↓</span></div>`).join('') : `<div class="empty">${ico('file-up')}<h3>Brak plików</h3><p>Dodaj PDF, obraz lub inny materiał do 20 MB.</p><button class="btn btn-primary btn-small" data-action="upload">${ico('plus')} Dodaj pliki</button></div>`}</div>`
  }`;
}
function renderShared(body) {
  const saved = (state.savedBoards || []).map((id) => getBoard(id)).filter(Boolean);
  body.innerHTML = `<div class="headrow"><div><div class="eyebrow">Zapisane przez Ciebie</div><h1>Udostępnione tablice</h1><p>Kopie tablic, które zapisano ze wspólnego linku.</p></div></div><div data-layout="recent" class="recent-list">${saved.length ? saved.map((b) => `<div class="recent-row" data-open-board="${b.id}"><span class="recent-ico">${ico('bookmark')}</span><div><strong>${escapeHTML(b.name)}</strong><small>W Twojej bibliotece</small></div><span class="right">Otwórz →</span></div>`).join('') : `<div class="empty">${ico('bookmark')}<h3>Jeszcze nic tu nie ma</h3><p>Zalogowani użytkownicy mogą zapisywać tablice z otrzymanych linków.</p></div>`}</div>`;
}
function modal(html) {
  $('#modalRoot').innerHTML =
    `<div class="modal-scrim"><div class="modal" role="dialog" aria-modal="true">${html}</div></div>`;
  $('.modal-scrim').addEventListener('pointerdown', (ev) => {
    if (ev.target === ev.currentTarget) {
      closeModal();
    }
  });
}
function closeModal() {
  $('#modalRoot').innerHTML = '';
}
function askName(title, description, defaultValue, onSubmit) {
  modal(
    `<h2>${escapeHTML(title)}</h2><p>${escapeHTML(description)}</p><form id="nameForm"><label for="nameValue">Nazwa</label><input id="nameValue" maxlength="85" required value="${escapeHTML(defaultValue || '')}" autofocus placeholder="Wpisz nazwę..."/><div class="modal-actions"><button type="button" class="btn btn-outline" data-action="close-modal">Anuluj</button><button class="btn btn-primary" type="submit">Zapisz ${ico('arrow-right')}</button></div></form>`
  );
  $('#nameForm').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const value = $('#nameValue').value.trim();
    if (value) {
      closeModal();
      onSubmit(value);
    }
  });
  $('#nameValue').focus();
  $('#nameValue').select();
}
function createFolder() {
  if (account && !account.subscription?.active && state.folders.length >= 1) {
    notify('Masz już darmowy folder. Kolejne dodasz w planie miesięcznym.');
    return plan();
  }
  askName('Nowy folder', 'Nadaj folderowi nazwę ucznia lub grupy.', '', (name) => {
    const id = uid();
    state.folders.push({
      id,
      name,
      color: state.folders.length % palette.length,
      boards: [],
      files: [],
    });
    store();
    currentFolder = id;
    activeTab = 'boards';
    navigate('folder');
    notify('Folder został utworzony');
  });
}
function renameFolder(id) {
  const f = folder(id);
  if (!f) {
    return;
  }
  askName('Zmień nazwę folderu', 'Możesz zmienić ją w dowolnym momencie.', f.name, (name) => {
    f.name = name;
    store();
    renderApp();
    notify('Zmieniono nazwę folderu');
  });
}
function createBoard() {
  if (!currentFolder) {
    notify('Najpierw otwórz folder ucznia.');
    return;
  }
  askName(
    'Nowa tablica',
    'Tablica będzie przechowywana we wskazanym folderze.',
    'Nowa tablica',
    (name) => {
      const id = uid();
      state.boards[id] = { id, name, elements: [] };
      folder(currentFolder).boards.push(id);
      store();
      openBoard(id);
    }
  );
}
