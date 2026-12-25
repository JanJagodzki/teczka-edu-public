saveCopy = async function () {
  if (!account) {
    return auth(false);
  }
  if (!currentBoard) {
    return;
  }
  try {
    await flushOps();
    const src = structuredClone(getBoard(currentBoard));
    const v = await api('/boards', { name: src.name + ' (kopia)', folderId: currentFolder });
    await api('/boards/' + v.board.id + '/ops', {
      upserts: src.elements,
      remove: [],
      client: clientId,
    });
    state.boards[v.board.id] = { ...v.board, elements: src.elements };
    (folder(currentFolder) || state.folders[0]).boards.push(v.board.id);
    await openBoard(v.board.id);
    notify('Tablica zapisana na Twoim koncie.');
  } catch (e) {
    notify(e.message);
  }
};
shareBoard = function () {
  const url = location.origin + '/#board=' + currentBoard;
  modal(
    `<h2>Zaproś do wspólnej tablicy</h2><p>Każdy, kto ma ten link, może pisać i rysować. Uczeń nie potrzebuje konta.</p><label for="shareAddress">Link z dostępem do edycji</label><input id="shareAddress" readonly value="${escapeHTML(url)}"/><p class="helper">Test lokalny: otwórz link w drugiej karcie lub innej przeglądarce na tym komputerze. Dostęp przez internet wymaga hostingu.</p>${getBoard(currentBoard).temporary ? '<p>Ta tablica jest tymczasowa. Wygaśnie 24 godziny po utworzeniu, niezależnie od aktywności uczestników.</p>' : ''}<div class="modal-actions"><button class="btn btn-outline" data-action="close-modal">Zamknij</button><button class="btn btn-primary" id="copyShare">Kopiuj link</button></div>`
  );
  $('#copyShare').onclick = () =>
    navigator.clipboard
      .writeText(url)
      .then(() => notify('Skopiowano link'))
      .catch(() => $('#shareAddress').select());
};
const cursorViews = new Map();
let cursorFrame = 0;
let cursorFrameTime = 0;
function paintCursors() {
  const root = $('#remoteCursors');
  for (const [id, p] of remotePointers) {
    if (Date.now() - p.seen > 8000) {
      remotePointers.delete(id);
      continue;
    }
    if (!cursorViews.has(id)) {
      const el = document.createElement('div');
      el.className = 'remote-pointer';
      el.style.color =
        p.role === 'tutor' ? '#2b5647' : p.role === 'student' ? '#2368c4' : '#a45122';
      el.innerHTML =
        '<svg width="22" height="26" viewBox="0 0 22 26" aria-hidden="true"><path d="M2 2v20l6-6 4 8 4-2-4-8h8Z" fill="currentColor" stroke="white" stroke-width="1.5"/></svg><b></b>';
      el.querySelector('b').textContent = p.nickname;
      root.append(el);
      cursorViews.set(id, { el, x: p.x, y: p.y });
    }
  }
  for (const [id, v] of cursorViews)
    if (!remotePointers.has(id)) {
      v.el.remove();
      cursorViews.delete(id);
    }
  if (cursorViews.size && !cursorFrame) {
    cursorFrame = requestAnimationFrame(animateCursors);
  }
}
function animateCursors(time) {
  cursorFrame = 0;
  const dt = cursorFrameTime ? Math.min(50, time - cursorFrameTime) : 16.67;
  cursorFrameTime = time;
  const alpha = 1 - Math.exp(-dt / 28);
  let moving = false;
  for (const [id, v] of cursorViews) {
    const p = remotePointers.get(id);
    if (!p) {
      continue;
    }
    const dx = p.x - v.x;
    const dy = p.y - v.y;
    if (Math.hypot(dx, dy) * scale > 0.1) {
      v.x += dx * alpha;
      v.y += dy * alpha;
      moving = true;
    } else {
      v.x = p.x;
      v.y = p.y;
    }
    v.el.style.transform = `translate3d(${v.x * scale + offsetX}px,${v.y * scale + offsetY}px,0)`;
  }
  if (moving) {
    cursorFrame = requestAnimationFrame(animateCursors);
  } else {
    cursorFrameTime = 0;
  }
}
renderViewport = function () {
  oldViewport();
  paintCursors();
};
setInterval(paintCursors, 2000);
let cursorPending = null;
let cursorTimer = 0;
let cursorSentAt = 0;
let cursorSequence = 0;
let cursorRequests = 0;
function sendCursor() {
  cursorTimer = 0;
  if (!cursorPending || !currentBoard) {
    return;
  }
  if (cursorRequests >= 2) {
    cursorTimer = setTimeout(sendCursor, 16);
    return;
  }
  const wait = 33 - (performance.now() - cursorSentAt);
  if (wait > 0) {
    cursorTimer = setTimeout(sendCursor, wait);
    return;
  }
  const p = cursorPending;
  cursorPending = null;
  if (p.board !== currentBoard) {
    return;
  }
  cursorSentAt = performance.now();
  cursorRequests++;
  fetch('/api/boards/' + p.board + '/cursor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(1000),
    body: JSON.stringify({ client: clientId, x: p.x, y: p.y, seq: ++cursorSequence }),
  })
    .catch(() => {})
    .finally(() => {
      cursorRequests--;
      if (cursorPending && !cursorTimer) {
        sendCursor();
      }
    });
}
svg.addEventListener('pointermove', (e) => {
  if (!currentBoard || document.hidden) {
    return;
  }
  const p = worldCoords(e);
  cursorPending = { x: p.x, y: p.y, board: currentBoard };
  if (!cursorTimer) {
    sendCursor();
  }
});
const cursorEnd = endBoard;
endBoard = function () {
  cursorEnd();
  clearTimeout(cursorTimer);
  cursorTimer = 0;
  cursorPending = null;
  cancelAnimationFrame(cursorFrame);
  cursorFrame = 0;
  cursorFrameTime = 0;
  cursorViews.clear();
};
const oldAction = action;
