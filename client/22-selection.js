function inLasso(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}
function segmentsCross(a, b, c, d) {
  const cross = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const ab1 = cross(a, b, c);
  const ab2 = cross(a, b, d);
  const cd1 = cross(c, d, a);
  const cd2 = cross(c, d, b);
  return (
    ab1 * ab2 <= 0 &&
    cd1 * cd2 <= 0 &&
    Math.max(a.x, b.x) >= Math.min(c.x, d.x) &&
    Math.max(c.x, d.x) >= Math.min(a.x, b.x) &&
    Math.max(a.y, b.y) >= Math.min(c.y, d.y) &&
    Math.max(c.y, d.y) >= Math.min(a.y, b.y)
  );
}
function lassoHits(o, poly) {
  const b = objectBox(o);
  const box = [
    { x: b.x, y: b.y },
    { x: b.x + b.w, y: b.y },
    { x: b.x + b.w, y: b.y + b.h },
    { x: b.x, y: b.y + b.h },
  ];
  const pts =
    o.type === 'stroke'
      ? o.points
      : ['line', 'arrow'].includes(o.type)
        ? [
            { x: o.x1, y: o.y1 },
            { x: o.x2, y: o.y2 },
          ]
        : [...box, box[0]];
  if (pts.some((p) => inLasso(p, poly))) {
    return true;
  }
  if (['image', 'text'].includes(o.type) && poly.some((p) => inLasso(p, box))) {
    return true;
  }
  for (let i = 1; i < pts.length; i++)
    for (let j = 0; j < poly.length; j++)
      if (segmentsCross(pts[i - 1], pts[i], poly[j], poly[(j + 1) % poly.length])) {
        return true;
      }
  return false;
}
function transformObject(o, anchor, dx, dy, factor) {
  const out = structuredClone(o);
  const p = (v) => ({
    x: anchor.x + (v.x - anchor.x) * factor + dx,
    y: anchor.y + (v.y - anchor.y) * factor + dy,
  });
  if (o.type === 'stroke') {
    out.points = o.points.map(p);
  } else if (o.type === 'text' || o.type === 'image') {
    Object.assign(out, p(o));
    if (o.type === 'text') {
      out.size = o.size * factor;
    } else {
      out.w = o.w * factor;
      out.h = o.h * factor;
    }
  } else {
    const a = p({ x: o.x1, y: o.y1 });
    const b = p({ x: o.x2, y: o.y2 });
    Object.assign(out, { x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  if (o.width) {
    out.width = Math.max(0.5, Math.min(64, o.width * factor));
  }
  return out;
}
const selectionSvg = svgObject;
svgObject = function (o) {
  return `<g data-selection-id="${xmlEsc(o.id)}">${selectionSvg(o)}</g>`;
};
let selectedIds = new Set();
let selectionGesture = null;
svg.addEventListener('contextmenu', (e) => e.preventDefault());
svg.addEventListener(
  'pointerdown',
  (e) => {
    if (e.button !== 2 || !currentBoard) {
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    finishSelection(false);
    finishStroke();
    const p = worldCoords(e);
    svg.setPointerCapture(e.pointerId);
    gesture = {
      type: 'pan',
      pointerId: e.pointerId,
      sx: p.px,
      sy: p.py,
      ox: offsetX,
      oy: offsetY,
    };
    boardArea.classList.add('grabbing');
  },
  true
);
svg.addEventListener(
  'pointerdown',
  (e) => {
    if (
      !e.shiftKey ||
      tool !== 'pen' ||
      e.button !== 0 ||
      e.altKey ||
      gesture ||
      !clipboardBoardReady()
    ) {
      return;
    }
    e.preventDefault();
    e.stopImmediatePropagation();
    const p = worldCoords(e);
    svg.setPointerCapture(e.pointerId);
    gesture = {
      type: 'shape',
      pointerId: e.pointerId,
      obj: {
        id: uid(),
        type: 'line',
        x1: p.x,
        y1: p.y,
        x2: p.x,
        y2: p.y,
        color: penColor,
        width: strokeSize,
      },
    };
  },
  true
);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Shift' && gesture?.type === 'draw' && tool === 'pen') {
    cancelAnimationFrame(inkFrame);
    inkFrame = 0;
    const a = gesture.samples[0];
    const b = gesture.samples.at(-1);
    gesture.type = 'shape';
    gesture.obj = {
      id: gesture.obj.id,
      type: 'line',
      x1: a.x,
      y1: a.y,
      x2: b.x,
      y2: b.y,
      color: gesture.obj.color,
      width: gesture.obj.width,
    };
    draftEl.innerHTML = svgObject(gesture.obj);
  }
});
const selectionLayer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
selectionLayer.style.pointerEvents = 'none';
viewport.append(selectionLayer);
const lassoButton = document.createElement('button');
lassoButton.className = 'tool';
lassoButton.dataset.tool = 'lasso';
lassoButton.title = 'Lasso / zaznaczanie (L)';
lassoButton.setAttribute('aria-label', lassoButton.title);
lassoButton.innerHTML =
  '<svg width="23" height="23" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path stroke-dasharray="3 2" d="M5 17C-5 3 23-2 22 10c-1 8-15 11-17 5"/><path d="M5 15c-5 7 7 10 5 3"/></svg>';
$('#tools [data-tool="hand"]').after(lassoButton);
function selectedItems() {
  return (getBoard(currentBoard)?.elements || []).filter((o) => selectedIds.has(o.id));
}
function paintSelection() {
  const items = selectedItems();
  if (!items.length) {
    selectionLayer.innerHTML = '';
    return;
  }
  const b = selectedBox(items);
  const r = 5 / scale;
  selectionLayer.innerHTML =
    `<rect x="${b.x - r}" y="${b.y - r}" width="${b.w + 2 * r}" height="${b.h + 2 * r}" fill="none" stroke="#376b55" stroke-width="${1.5 / scale}" stroke-dasharray="${5 / scale} ${3 / scale}"/>` +
    [
      [b.x, b.y],
      [b.x + b.w, b.y],
      [b.x, b.y + b.h],
      [b.x + b.w, b.y + b.h],
    ]
      .map(
        ([x, y]) =>
          `<rect x="${x - r}" y="${y - r}" width="${r * 2}" height="${r * 2}" fill="white" stroke="#376b55" stroke-width="${1.5 / scale}"/>`
      )
      .join('');
}
function selectObjects(ids) {
  selectedIds = new Set(ids);
  selectTool('lasso');
  paintSelection();
  notify('Przeciągnij zaznaczenie. Narożniki zmieniają rozmiar.');
}
const selectionRender = renderShapes;
renderShapes = function () {
  selectionRender();
  paintSelection();
};
const selectionViewport = renderViewport;
renderViewport = function () {
  selectionViewport();
  paintSelection();
};
const selectionTool = selectTool;
selectTool = function (name) {
  if (selectionGesture) {
    finishSelection(false);
  }
  selectionTool(name);
  if (name !== 'lasso') {
    selectedIds.clear();
    paintSelection();
  }
  boardArea.classList.toggle('selecting', name === 'lasso');
};
const selectionEnd = endBoard;
endBoard = function () {
  if (selectionGesture) {
    finishSelection(false);
  }
  selectedIds.clear();
  selectionEnd();
  paintSelection();
};
function stopSelectionEvent(e) {
  e.preventDefault();
  e.stopImmediatePropagation();
}
svg.addEventListener(
  'pointerdown',
  (e) => {
    if (
      tool !== 'lasso' ||
      e.button !== 0 ||
      e.altKey ||
      !clipboardBoardReady() ||
      gesture ||
      selectionGesture
    ) {
      return;
    }
    stopSelectionEvent(e);
    const p = worldCoords(e);
    const items = selectedItems();
    let b = items.length ? selectedBox(items) : null;
    let anchor = null;
    if (b) {
      const corners = [
        { x: b.x, y: b.y },
        { x: b.x + b.w, y: b.y },
        { x: b.x, y: b.y + b.h },
        { x: b.x + b.w, y: b.y + b.h },
      ];
      const corner = corners.findIndex((c) => Math.hypot(c.x - p.x, c.y - p.y) < 12 / scale);
      if (corner >= 0) {
        anchor = corners[3 - corner];
      }
    }
    const inside = b && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
    if (!anchor && !inside) {
      const hit = getBoard(currentBoard).elements.findLast((o) => hitElement(o, p));
      if (hit) {
        if (e.shiftKey) {
          selectedIds.has(hit.id) ? selectedIds.delete(hit.id) : selectedIds.add(hit.id);
        } else {
          selectedIds = new Set([hit.id]);
        }
        b = selectedItems().length ? selectedBox(selectedItems()) : null;
      } else {
        if (!e.shiftKey) {
          selectedIds.clear();
        }
        b = null;
      }
    }
    selectionGesture = {
      pointerId: e.pointerId,
      start: p,
      kind: anchor ? 'resize' : b ? 'move' : 'lasso',
      anchor: anchor || p,
      original: structuredClone(selectedItems()),
      path: [p],
      add: new Set(selectedIds),
      dx: 0,
      dy: 0,
      factor: 1,
    };
    svg.setPointerCapture(e.pointerId);
    paintSelection();
  },
  true
);
svg.addEventListener(
  'pointermove',
  (e) => {
    const g = selectionGesture;
    if (!g || e.pointerId !== g.pointerId) {
      return;
    }
    stopSelectionEvent(e);
    const p = worldCoords(e);
    if (g.kind === 'lasso') {
      if (Math.hypot(p.x - g.path.at(-1).x, p.y - g.path.at(-1).y) > 2 / scale) {
        g.path.push(p);
      }
      selectionLayer.innerHTML = `<polygon points="${g.path.map((p) => `${p.x},${p.y}`).join(' ')}" fill="#376b5518" stroke="#376b55" stroke-width="${1.5 / scale}" stroke-dasharray="${4 / scale} ${3 / scale}"/>`;
      return;
    }
    g.dx = p.x - g.start.x;
    g.dy = p.y - g.start.y;
    if (g.kind === 'resize') {
      const vx = g.start.x - g.anchor.x;
      const vy = g.start.y - g.anchor.y;
      let min = 0.05;
      let max = 20;
      for (const o of g.original) {
        if (o.type === 'text') {
          min = Math.max(min, 12 / o.size);
          max = Math.min(max, 96 / o.size);
        }
        if (o.type === 'image') {
          max = Math.min(max, 10000 / o.w, 10000 / o.h);
        }
      }
      g.factor = Math.max(
        min,
        Math.min(
          max,
          ((p.x - g.anchor.x) * vx + (p.y - g.anchor.y) * vy) / (vx * vx + vy * vy || 1)
        )
      );
      g.dx = 0;
      g.dy = 0;
    }
    const originalBox = selectedBox(g.original);
    const box = {
      x: g.anchor.x + (originalBox.x - g.anchor.x) * g.factor + g.dx,
      y: g.anchor.y + (originalBox.y - g.anchor.y) * g.factor + g.dy,
      w: originalBox.w * g.factor,
      h: originalBox.h * g.factor,
    };
    for (const node of shapes.querySelectorAll('[data-selection-id]'))
      if (selectedIds.has(node.getAttribute('data-selection-id'))) {
        node.setAttribute(
          'transform',
          `translate(${g.anchor.x + g.dx} ${g.anchor.y + g.dy}) scale(${g.factor}) translate(${-g.anchor.x} ${-g.anchor.y})`
        );
      }
    selectionLayer.innerHTML = `<rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="none" stroke="#376b55" stroke-width="${1.5 / scale}"/>`;
  },
  true
);
