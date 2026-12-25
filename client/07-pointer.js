svg.addEventListener('pointermove', (e) => {
  if (!gesture || e.pointerId !== gesture.pointerId) {
    return;
  }
  const p = worldCoords(e);
  if (gesture.type === 'pan') {
    offsetX = gesture.ox + p.px - gesture.sx;
    offsetY = gesture.oy + p.py - gesture.sy;
    renderViewport();
    return;
  }
  if (gesture.type === 'erase') {
    if (eraseAt(p)) {
      gesture.changed = true;
    }
    return;
  }
  if (gesture.type === 'draw') {
    const events = e.getCoalescedEvents?.();
    const rect = svg.getBoundingClientRect();
    for (const sample of events?.length ? events : [e])
      SmoothInk.addPoint(
        gesture.samples,
        {
          x: (sample.clientX - rect.left - offsetX) / scale,
          y: (sample.clientY - rect.top - offsetY) / scale,
        },
        gesture.zoom,
        sample.timeStamp,
        false,
        gesture.strength
      );
    queueInk();
  } else {
    const snap = snappedPoint(gesture.obj, p, e);
    gesture.obj.x2 = snap.x;
    gesture.obj.y2 = snap.y;
    draftEl.innerHTML = svgObject(gesture.obj);
  }
});
function finishStroke(e) {
  if (!gesture || (e && e.pointerId !== gesture.pointerId)) {
    return;
  }
  cancelAnimationFrame(inkFrame);
  inkFrame = 0;
  if (gesture.type === 'erase') {
    if (gesture.changed) {
      pushHistory();
    }
  } else if (gesture.obj) {
    const o = gesture.obj;
    if (gesture.type === 'draw') {
      if (e?.type === 'pointerup') {
        SmoothInk.addPoint(
          gesture.samples,
          worldCoords(e),
          gesture.zoom,
          performance.now(),
          true,
          gesture.strength
        );
      }
      o.points = SmoothInk.points(gesture.samples, Infinity, gesture.strength, gesture.zoom);
      if (o.points.length === 1) {
        o.points.push({ ...o.points[0], x: o.points[0].x + 0.01 });
      }
    } else if (e?.type === 'pointerup') {
      const p = snappedPoint(o, worldCoords(e), e);
      o.x2 = p.x;
      o.y2 = p.y;
    }
    if (['ellipse', 'triangle'].includes(o.type)) {
      o.points = shapePoints(o);
      o.type = 'stroke';
      delete o.x1;
      delete o.y1;
      delete o.x2;
      delete o.y2;
    }
    getBoard(currentBoard).elements.push(o);
    renderShapes();
    commitInk(o);
  }
  const pointerId = gesture.pointerId;
  gesture = null;
  draftEl.innerHTML = '';
  boardArea.classList.remove('grabbing');
  if (svg.hasPointerCapture(pointerId)) {
    svg.releasePointerCapture(pointerId);
  }
}
svg.addEventListener('pointerup', finishStroke);
svg.addEventListener('pointercancel', finishStroke);
svg.addEventListener('lostpointercapture', finishStroke);
window.addEventListener('blur', () => finishStroke());
