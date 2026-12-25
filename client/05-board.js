const boardArea = $('#boardArea');
const svg = $('#boardSvg');
const viewport = $('#viewport');
const shapes = $('#shapes');
const draftEl = $('#draft');
let tool = 'pen';
let penColor = '#2d3351';
let strokeSize = 2;
let scale = 1;
let offsetX = 135;
let offsetY = 105;
let boardDark = false;
let gridStyle = 0;
let gesture = null;
let boardObserver = null;
const xmlEsc = escapeHTML;
function svgObject(o) {
  let common = `stroke="${xmlEsc(o.color || '#2d3351')}" stroke-width="${o.width || 3}" stroke-linecap="round" stroke-linejoin="round"`;
  if (o.type === 'stroke') {
    return `<polyline points="${o.points.map((p) => `${p.x},${p.y}`).join(' ')}" fill="none" ${common} opacity="${o.marker ? 0.32 : 1}" />`;
  }
  if (o.type === 'line' || o.type === 'arrow') {
    let head = '';
    if (o.type === 'arrow') {
      const a = Math.atan2(o.y2 - o.y1, o.x2 - o.x1);
      const d = 14;
      const h1 = a + 2.6;
      const h2 = a - 2.6;
      head = `<path d="M${o.x2 + Math.cos(h1) * d},${o.y2 + Math.sin(h1) * d} L${o.x2},${o.y2} L${o.x2 + Math.cos(h2) * d},${o.y2 + Math.sin(h2) * d}" fill="none" ${common}/>`;
    }
    return `<line x1="${o.x1}" y1="${o.y1}" x2="${o.x2}" y2="${o.y2}" ${common}/>${head}`;
  }
  if (o.type === 'rectangle') {
    return `<rect x="${Math.min(o.x1, o.x2)}" y="${Math.min(o.y1, o.y2)}" width="${Math.abs(o.x2 - o.x1)}" height="${Math.abs(o.y2 - o.y1)}" fill="none" ${common}/>`;
  }
  if (o.type === 'text') {
    return `<text x="${o.x}" y="${o.y}" font-family="Arial,sans-serif" font-size="${o.size || 22}" font-weight="500" fill="${xmlEsc(o.color || '#2d3351')}">${xmlEsc(o.text)}</text>`;
  }
  return '';
}
const shapeNodes = new Map();
let shapeBoard = null;
function renderShapes() {
  const b = getBoard(currentBoard);
  if (!b) {
    return;
  }
  if (shapeBoard !== currentBoard) {
    shapes.replaceChildren();
    shapeNodes.clear();
    shapeBoard = currentBoard;
  }
  const keep = new Set();
  for (const o of b.elements) {
    keep.add(o.id);
    const old = shapeNodes.get(o.id);
    old?.selection?.removeAttribute('transform');
    if (old?.object === o) {
      continue;
    }
    const markup = svgObject(o);
    if (old?.markup === markup) {
      old.object = o;
      continue;
    }
    const holder = document.createElementNS(svg.namespaceURI, 'g');
    holder.innerHTML = markup;
    if (old) {
      old.node.replaceWith(holder);
    } else {
      shapes.append(holder);
    }
    shapeNodes.set(o.id, {
      node: holder,
      markup,
      object: o,
      selection: holder.querySelector('[data-selection-id]'),
    });
  }
  for (const [id, v] of shapeNodes)
    if (!keep.has(id)) {
      v.node.remove();
      shapeNodes.delete(id);
    }
}
function renderViewport() {
  viewport.setAttribute('transform', `translate(${offsetX} ${offsetY}) scale(${scale})`);
  $('#zoomText').textContent = Math.round(scale * 100) + '%';
  $('#gridRect').setAttribute(
    'fill',
    gridStyle === 2
      ? 'none'
      : gridStyle === 1
        ? boardDark
          ? 'url(#dotsDark)'
          : 'url(#dotsLight)'
        : boardDark
          ? 'url(#gridDark)'
          : 'url(#gridLight)'
  );
}
function selectTool(name) {
  tool = name;
  $$('[data-tool]').forEach((btn) => btn.classList.toggle('active', btn.dataset.tool === tool));
  boardArea.classList.toggle('hand', tool === 'hand');
}
function openBoard(id) {
  if (!getBoard(id)) {
    return;
  }
  endBoard();
  currentBoard = id;
  let parent = state.folders.find((f) => f.boards.includes(id));
  if (parent) {
    currentFolder = parent.id;
  }
  $('#application').classList.add('hidden');
  $('#landing').classList.add('hidden');
  $('#boardView').classList.add('visible');
  $('#boardName').textContent = getBoard(id).name;
  history = [];
  future = [];
  scale = 1;
  offsetX = window.innerWidth < 680 ? 20 : 135;
  offsetY = 105;
  boardDark = false;
  gridStyle = 0;
  boardArea.classList.remove('dark');
  selectTool('pen');
  renderShapes();
  renderViewport();
  history.push(JSON.stringify(getBoard(id).elements));
  location.hash = 'board=' + id;
}
function endBoard() {
  finishStroke();
  if (channel) {
    channel.close();
    channel = null;
  }
  currentBoard = null;
  $('#boardView').classList.remove('visible');
  if (location.hash.startsWith('#board=')) {
    window.history.replaceState(null, '', location.pathname + location.search);
  }
}
function pushHistory() {
  const els = JSON.stringify(getBoard(currentBoard).elements);
  if (history.at(-1) !== els) {
    history.push(els);
    if (history.length > 80) {
      history.shift();
    }
    future = [];
  }
  store();
  if (channel) {
    channel.postMessage({
      kind: 'elements',
      id: currentBoard,
      elements: getBoard(currentBoard).elements,
    });
  }
}
function undo() {
  if (!currentBoard || history.length < 2) {
    return;
  }
  future.push(history.pop());
  getBoard(currentBoard).elements = JSON.parse(history.at(-1));
  renderShapes();
  store();
  if (channel) {
    channel.postMessage({
      kind: 'elements',
      id: currentBoard,
      elements: getBoard(currentBoard).elements,
    });
  }
}
function redo() {
  if (!currentBoard || !future.length) {
    return;
  }
  const els = future.pop();
  history.push(els);
  getBoard(currentBoard).elements = JSON.parse(els);
  renderShapes();
  store();
  if (channel) {
    channel.postMessage({
      kind: 'elements',
      id: currentBoard,
      elements: getBoard(currentBoard).elements,
    });
  }
}
function worldCoords(e) {
  const r = svg.getBoundingClientRect();
  return {
    x: (e.clientX - r.left - offsetX) / scale,
    y: (e.clientY - r.top - offsetY) / scale,
    px: e.clientX - r.left,
    py: e.clientY - r.top,
  };
}
function distLine(p, a, b) {
  let dx = b.x - a.x;
  let dy = b.y - a.y;
  let l = dx * dx + dy * dy;
  if (!l) {
    return Math.hypot(p.x - a.x, p.y - a.y);
  }
  let t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
function hitElement(o, p) {
  if (o.type === 'stroke') {
    return o.points.some(
      (v, i) => i && distLine(p, o.points[i - 1], v) < 12 / scale + (o.width || 3)
    );
  }
  if (o.type === 'text') {
    return (
      p.x > o.x &&
      p.x < o.x + o.text.length * (o.size || 22) * 0.65 &&
      Math.abs(p.y - o.y) < o.size
    );
  }
  if (o.type === 'rectangle') {
    return [
      distLine(p, { x: o.x1, y: o.y1 }, { x: o.x2, y: o.y1 }),
      distLine(p, { x: o.x2, y: o.y1 }, { x: o.x2, y: o.y2 }),
      distLine(p, { x: o.x2, y: o.y2 }, { x: o.x1, y: o.y2 }),
      distLine(p, { x: o.x1, y: o.y2 }, { x: o.x1, y: o.y1 }),
    ].some((d) => d < 12 / scale);
  }
  return distLine(p, { x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 }) < 12 / scale;
}
function eraseAt(p) {
  const b = getBoard(currentBoard);
  let idx = b.elements.findLastIndex(
    (o) => o.type !== 'image' && o.type !== 'text' && hitElement(o, p)
  );
  if (idx >= 0) {
    b.elements.splice(idx, 1);
    renderShapes();
    return true;
  }
  return false;
}
