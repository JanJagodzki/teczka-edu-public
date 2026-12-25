let inkFrame = 0;
function paintInk(now) {
  inkFrame = 0;
  if (!gesture || gesture.type !== 'draw') {
    return;
  }
  gesture.obj.points = SmoothInk.points(gesture.samples, now, gesture.strength, gesture.zoom);
  if (gesture.obj.points.length === 1) {
    gesture.obj.points = [
      gesture.obj.points[0],
      { ...gesture.obj.points[0], x: gesture.obj.points[0].x + 0.01 },
    ];
  }
  gesture.preview.paint(gesture.obj.points);
  streamInk(gesture);
}
function queueInk() {
  cancelAnimationFrame(inkFrame);
  inkFrame = 0;
  paintInk(performance.now());
}
svg.addEventListener('pointerdown', (e) => {
  if (!currentBoard || gesture || e.button === 2 || e.isPrimary === false) {
    return;
  }
  if (getBoard(currentBoard)?.readOnly && tool !== 'hand' && e.button !== 1) {
    notify('Plan właściciela wygasł. Możesz przeglądać i eksportować tablicę.');
    return;
  }
  e.preventDefault();
  const p = worldCoords(e);
  svg.setPointerCapture(e.pointerId);
  if (tool === 'hand' || e.button === 1 || e.altKey) {
    gesture = { type: 'pan', sx: p.px, sy: p.py, ox: offsetX, oy: offsetY };
    boardArea.classList.add('grabbing');
  } else if (tool === 'text') {
    boardTextDialog(p);
    return;
  } else if (tool === 'erase') {
    gesture = { type: 'erase', changed: eraseAt(p) };
  } else if (tool === 'pen' || tool === 'marker') {
    gesture = {
      type: 'draw',
      samples: [{ x: p.x, y: p.y, t: performance.now() }],
      strength: Number($('#inkSmooth').value),
      zoom: scale,
      obj: {
        id: uid(),
        type: 'stroke',
        points: [
          { x: p.x, y: p.y },
          { x: p.x + 0.01, y: p.y },
        ],
        color: penColor,
        width: tool === 'marker' ? Math.max(12, strokeSize * 4) : strokeSize,
        marker: tool === 'marker',
      },
    };
    gesture.preview = new InkPreview(draftEl, gesture.obj);
    gesture.preview.paint(gesture.obj.points);
    queueInk();
  } else {
    gesture = {
      type: 'shape',
      obj: {
        id: uid(),
        type: tool,
        x1: p.x,
        y1: p.y,
        x2: p.x,
        y2: p.y,
        color: penColor,
        width: strokeSize,
      },
    };
  }
  gesture.pointerId = e.pointerId;
});
