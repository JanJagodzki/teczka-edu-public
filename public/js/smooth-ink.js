/* Direct-tip ink: smooth geometry, never delay the pointer with a position filter. */
(function (root) {
  const caches = new WeakMap();
  function addPoint(samples, p, zoom, now, force = false, strength = 0.85) {
    const last = samples.at(-1);
    if (!last) {
      samples.push({ x: p.x, y: p.y, t: now });
      return;
    }
    // Screen-space sampling keeps fine handwriting at any zoom. The final point
    // always follows the input; pointer-up does not have to catch up with a filter.
    const distance = Math.hypot(p.x - last.x, p.y - last.y) * zoom;
    if (distance < (force ? 0.001 : 0.35) || samples.length >= 20000) {
      return;
    }
    samples.push({ x: p.x, y: p.y, t: now });
  }
  function points(samples, now, strength, zoom) {
    let c = caches.get(samples);
    if (!c) {
      c = { next: 1, out: [], start: samples[0], tail: false };
      caches.set(samples, c);
      if (samples.length) {
        c.out.push({ x: samples[0].x, y: samples[0].y });
      }
    }
    if (c.tail) {
      c.out.pop();
      c.tail = false;
    }
    for (; c.next < samples.length - 1; c.next++) {
      const p = samples[c.next];
      const q = samples[c.next + 1];
      if (!strength) {
        c.out.push({ x: p.x, y: p.y });
        c.start = p;
        continue;
      }
      const prev = samples[c.next - 1];
      const ix = p.x - prev.x;
      const iy = p.y - prev.y;
      const ox = q.x - p.x;
      const oy = q.y - p.y;
      const cosine = (ix * ox + iy * oy) / (Math.hypot(ix, iy) * Math.hypot(ox, oy) || 1);
      // Keep intentional corners/cusps in letters, roots and mathematical signs.
      const round =
        Math.max(0, Math.min(1, (cosine - 0.15) / 0.55)) * Math.min(1, strength) * 0.5;
      const end = { x: p.x + (q.x - p.x) * round, y: p.y + (q.y - p.y) * round };
      const a = c.start;
      const steps = Math.max(
        1,
        Math.min(
          32,
          Math.ceil(
            ((Math.hypot(p.x - a.x, p.y - a.y) + Math.hypot(end.x - p.x, end.y - p.y)) * zoom) /
              1.5
          )
        )
      );
      for (let j = 1; j <= steps && c.out.length < 59000; j++) {
        const t = j / steps;
        const u = 1 - t;
        c.out.push({
          x: +(u * u * a.x + 2 * u * t * p.x + t * t * end.x).toFixed(3),
          y: +(u * u * a.y + 2 * u * t * p.y + t * t * end.y).toFixed(3),
        });
      }
      c.start = end;
    }
    if (samples.length > 1) {
      const p = samples.at(-1);
      c.out.push({ x: p.x, y: p.y });
      c.tail = true;
    }
    return c.out;
  }
  root.SmoothInk = { addPoint, points };
  if (typeof module !== 'undefined') {
    module.exports = root.SmoothInk;
  }
})(globalThis);
