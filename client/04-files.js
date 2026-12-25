let dbPromise;
function getDb() {
  return (dbPromise ??= new Promise((res, rej) => {
    if (!window.indexedDB) {
      rej(Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open('tablio-demo-files', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('files');
    req.onsuccess = () => res(req.result);
    req.onerror = () => rej(req.error);
  }));
}
async function writeFile(id, blob) {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('files', 'readwrite');
    tx.objectStore('files').put(blob, id);
    tx.oncomplete = resolve;
    tx.onerror = () => reject(tx.error);
  });
}
async function readFile(id) {
  const db = await getDb();
  return new Promise((resolve, reject) => {
    const req = db.transaction('files').objectStore('files').get(id);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}
async function uploadFiles(files) {
  if (!currentFolder) {
    return;
  }
  for (const f of files) {
    if (f.size > 20 * 1024 * 1024) {
      notify(`Plik ${f.name} przekracza 20 MB`);
      continue;
    }
    const id = uid();
    try {
      await writeFile(id, f);
      folder(currentFolder).files.push({ id, name: f.name, size: f.size });
      store();
    } catch {
      notify('Nie udało się zapisać pliku. Sprawdź pamięć przeglądarki.');
    }
  }
  activeTab = 'files';
  renderApp();
  notify('Przesłane pliki zapisano lokalnie');
}
async function downloadFile(id) {
  try {
    const blob = await readFile(id);
    const meta = folder(currentFolder)?.files.find((f) => f.id === id);
    if (!blob) {
      notify('Nie znaleziono pliku.');
      return;
    }
    downloadBlob(blob, meta?.name || 'plik');
  } catch {
    notify('Nie udało się pobrać pliku');
  }
}
function downloadBlob(blob, name) {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function auth() {
  let loginMode = false;
  const draw = () => {
    modal(
      `<div class="auth-tabs"><button id="tabSignup" class="${loginMode ? '' : 'active'}">Rejestracja</button><button id="tabLogin" class="${loginMode ? 'active' : ''}">Logowanie</button></div><h2>${loginMode ? 'Witaj ponownie!' : 'Rozpocznij z Teczka'}</h2><p>${loginMode ? 'Wróć do swoich uczniów i tablic.' : 'Jedna tablica i jeden folder za darmo.'}</p><form id="authForm"><label>Adres e-mail</label><input required type="email" placeholder="twoj@email.pl"/><label>Hasło</label><input required type="password" minlength="6" placeholder="Co najmniej 6 znaków"/><div class="modal-actions"><button class="btn btn-outline" type="button" data-action="close-modal">Anuluj</button><button class="btn btn-primary" type="submit">${loginMode ? 'Zaloguj się' : 'Utwórz konto'} ${ico('arrow-right')}</button></div></form><p class="helper" data-layout="hint">To interaktywny prototyp: formularz otwiera konto demo, bez serwerowej rejestracji.</p>`
    );
    $('#tabSignup').onclick = () => {
      loginMode = false;
      draw();
    };
    $('#tabLogin').onclick = () => {
      loginMode = true;
      draw();
    };
    $('#authForm').onsubmit = (ev) => {
      ev.preventDefault();
      closeModal();
      showApp('dashboard');
      notify('Witaj w demonstracji Teczka');
    };
  };
  draw();
}
function saveCopy() {
  if (!currentBoard) {
    return;
  }
  modal(
    `<h2>Zapisz tablicę u siebie</h2><p>Utwórz niezależną kopię tej tablicy w wybranym folderze. W wersji produkcyjnej dostępne po zalogowaniu.</p><label for="copyTarget">Docelowy folder</label><select id="copyTarget">${state.folders.map((f) => `<option value="${escapeHTML(f.id)}">${escapeHTML(f.name)}</option>`).join('')}</select><div class="modal-actions"><button class="btn btn-outline" data-action="close-modal">Anuluj</button><button id="copyBoardButton" class="btn btn-primary">${ico('bookmark')} Zapisz kopię</button></div>`
  );
  $('#copyBoardButton').onclick = () => {
    const to = folder($('#copyTarget').value);
    if (!to) {
      return;
    }
    const src = getBoard(currentBoard);
    const id = uid();
    state.boards[id] = {
      id,
      name: src.name + ' (kopia)',
      elements: structuredClone(src.elements),
    };
    to.boards.push(id);
    state.savedBoards ??= [];
    state.savedBoards.push(id);
    store();
    closeModal();
    notify('Zapisano kopię w folderze ' + to.name);
  };
}
function shareBoard() {
  const url = location.href.split('#')[0] + '#board=' + currentBoard;
  modal(
    `<h2>Udostępnij tablicę</h2><p>Wyślij link uczniowi. W gotowej aplikacji będzie mógł rysować bez zakładania konta.</p><label>Link do tablicy</label><div class="share-link">${escapeHTML(url)}</div><div class="modal-actions"><button class="btn btn-outline" data-action="close-modal">Zamknij</button><button class="btn btn-primary" id="copyShare">${ico('link')} Kopiuj link</button></div><p class="helper">Demo: link współdziała w tej samej przeglądarce i korzysta z lokalnych danych. Realne udostępnianie przez internet wymaga backendu.</p>`
  );
  $('#copyShare').onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      notify('Skopiowano link!');
    } catch {
      notify('Skopiuj adres z widocznego pola');
    }
    closeModal();
  };
}
