function finishSelection(commit) {
  const g = selectionGesture;
  if (!g) {
    return;
  }
  selectionGesture = null;
  if (commit && clipboardBoardReady()) {
    if (g.kind === 'lasso') {
      selectedIds = new Set([
        ...g.add,
        ...getBoard(currentBoard)
          .elements.filter((o) => g.path.length > 2 && lassoHits(o, g.path))
          .map((o) => o.id),
      ]);
    } else if (Math.abs(g.dx) + Math.abs(g.dy) + Math.abs(g.factor - 1) > 0.001) {
      const originals = new Map(g.original.map((o) => [o.id, o]));
      getBoard(currentBoard).elements = getBoard(currentBoard).elements.map((o) => {
        const old = originals.get(o.id);
        return old && JSON.stringify(old) === JSON.stringify(o)
          ? transformObject(o, g.anchor, g.dx, g.dy, g.factor)
          : o;
      });
      pushHistory();
    }
  }
  if (svg.hasPointerCapture(g.pointerId)) {
    svg.releasePointerCapture(g.pointerId);
  }
  renderShapes();
}
for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
  svg.addEventListener(
    event,
    (e) => {
      if (selectionGesture?.pointerId === e.pointerId) {
        stopSelectionEvent(e);
        finishSelection(event === 'pointerup');
      }
    },
    true
  );
window.addEventListener('blur', () => finishSelection(false));
document.addEventListener('keydown', (e) => {
  if (!clipboardBoardReady() || clipboardFormTarget(e.target)) {
    return;
  }
  if (e.key === 'Escape') {
    finishSelection(false);
    selectedIds.clear();
    paintSelection();
  }
  if (e.key.toLowerCase() === 'l' && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    selectTool('lasso');
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && tool === 'lasso' && !selectionGesture) {
    e.preventDefault();
    getBoard(currentBoard).elements = getBoard(currentBoard).elements.filter(
      (o) => !selectedIds.has(o.id)
    );
    selectedIds.clear();
    renderShapes();
    pushHistory();
  }
});
let cutSelection = null;
document.addEventListener('cut', (e) => {
  if (
    !clipboardBoardReady() ||
    clipboardFormTarget(e.target) ||
    selectionGesture ||
    gesture ||
    !e.clipboardData
  ) {
    return;
  }
  const items = selectedItems();
  if (!items.length) {
    return;
  }
  const saved = structuredClone(items);
  const token = uid();
  try {
    e.clipboardData.setData('application/x-teczka-selection', token);
    e.clipboardData.setData(
      'text/plain',
      items
        .filter((o) => o.type === 'text')
        .map((o) => o.text)
        .join('\n') || 'Zaznaczenie z tablicy Teczka'
    );
  } catch {
    return;
  }
  e.preventDefault();
  cutSelection = { token, items: saved };
  getBoard(currentBoard).elements = getBoard(currentBoard).elements.filter(
    (o) => !selectedIds.has(o.id)
  );
  selectedIds.clear();
  renderShapes();
  pushHistory();
});
document.addEventListener(
  'paste',
  (e) => {
    if (
      !cutSelection ||
      !clipboardBoardReady() ||
      clipboardFormTarget(e.target) ||
      selectionGesture ||
      gesture ||
      e.clipboardData?.getData('application/x-teczka-selection') !== cutSelection.token
    ) {
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    const items = cutSelection.items.map((o) => ({ ...structuredClone(o), id: uid() }));
    getBoard(currentBoard).elements.push(...items);
    renderShapes();
    pushHistory();
    selectObjects(items.map((o) => o.id));
  },
  true
);
const selectionPlaceText = placeText;
placeText = function (value) {
  const before = new Set(getBoard(currentBoard)?.elements.map((o) => o.id) || []);
  selectionPlaceText(value);
  if (clipboardBoardReady()) {
    selectObjects(
      getBoard(currentBoard)
        .elements.filter((o) => !before.has(o.id))
        .map((o) => o.id)
    );
  }
};
sendOps = function (ops) {
  let batch = { upserts: [], remove: ops.remove || [] };
  let bytes = JSON.stringify(batch).length;
  for (const o of ops.upserts || []) {
    const size = JSON.stringify(o).length;
    if (bytes + size > 1800000 && batch.upserts.length) {
      outgoing.push({ id: currentBoard, ops: structuredClone(batch) });
      batch = { upserts: [], remove: [] };
      bytes = 40;
    }
    batch.upserts.push(o);
    bytes += size;
  }
  if (batch.upserts.length || batch.remove.length) {
    outgoing.push({ id: currentBoard, ops: structuredClone(batch) });
  }
  statusText('Zapisywanie…');
  flushOps();
};
