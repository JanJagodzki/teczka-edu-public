(() => {
  'use strict';
  const svg = document.getElementById('uc');
  if (!svg) {
    return;
  }
  const $ = (id) => document.getElementById(id);
  const TAU = Math.PI * 2;
  const cx = 120;
  const cy = 140;
  const R = 86;
  const x0 = 252;
  const W = 264;
  let angle = Math.PI / 4;
  let dragging = false;
  const gx = (a) => x0 + (W * a) / TAU;
  const format = (n) => (Math.abs(n) < 0.00001 ? 0 : n).toFixed(2).replace('.', ',');
  function curve(fn, end) {
    const pts = [];
    for (let t = 0; t < end; t += 0.025) pts.push([gx(t), cy - R * fn(t)]);
    pts.push([gx(end), cy - R * fn(end)]);
    return pts.map((p, i) => (i ? 'L' : 'M') + p.map((n) => n.toFixed(2)).join(' ')).join(' ');
  }
  $('fs').setAttribute('d', curve(Math.sin, TAU));
  $('fc').setAttribute('d', curve(Math.cos, TAU));
  $('grid').innerHTML = Array.from(
    { length: 5 },
    (_, i) => `<path d="M${gx((i * TAU) / 4)} 48V232"/>`
  ).join('');
  $('ticks').innerHTML = ['0', 'π/2', 'π', '3π/2', '2π']
    .map((s, i) => `<text x="${gx((i * TAU) / 4)}" y="254">${s}</text>`)
    .join('');
  function point(id, x, y) {
    $(id).setAttribute('cx', x);
    $(id).setAttribute('cy', y);
  }
  function draw() {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const x = cx + R * c;
    const y = cy - R * s;
    const plotX = gx(angle);
    const degrees = Math.round((angle * 180) / Math.PI);
    $('rad').setAttribute('d', `M${cx} ${cy}L${x} ${y}`);
    $('cosL').setAttribute('d', `M${cx} ${cy}H${x}`);
    $('sinL').setAttribute('d', `M${x} ${cy}V${y}`);
    $('arc').setAttribute(
      'd',
      angle >= TAU - 0.00001
        ? ''
        : `M150 140A30 30 0 ${angle > Math.PI ? 1 : 0} 0 ${cx + 30 * c} ${cy - 30 * s}`
    );
    point('pt', x, y);
    point('dS', plotX, y);
    point('dC', plotX, cy - R * c);
    $('link').setAttribute('d', `M${x} ${y}H${plotX}`);
    $('cur').setAttribute('d', `M${plotX} 48V232`);
    $('ts').setAttribute('d', curve(Math.sin, angle));
    $('tc').setAttribute('d', curve(Math.cos, angle));
    $('tA').setAttribute('x', cx + 42 * Math.cos(angle / 2));
    $('tA').setAttribute('y', cy - 42 * Math.sin(angle / 2));
    $('tC').setAttribute('x', cx + (x - cx) / 2);
    $('tC').setAttribute('y', cy + 20);
    $('tC').setAttribute('text-anchor', 'middle');
    $('tS').setAttribute('x', x + (c >= 0 ? 10 : -10));
    $('tS').setAttribute('y', cy - (s * R) / 2);
    $('tS').setAttribute('text-anchor', c >= 0 ? 'start' : 'end');
    $('oA').textContent = `α = ${degrees}°`;
    $('oC').textContent = 'cos ' + format(c);
    $('oS').textContent = 'sin ' + format(s);
    svg.setAttribute('aria-valuenow', degrees);
    svg.setAttribute(
      'aria-valuetext',
      `${degrees} stopni, sinus ${format(s)}, cosinus ${format(c)}`
    );
    $('angleControl').value = degrees;
  }
  function set(e) {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    angle =
      p.x >= x0 - 8
        ? Math.max(0, Math.min(TAU, ((p.x - x0) / W) * TAU))
        : (Math.atan2(cy - p.y, p.x - cx) + TAU) % TAU;
    draw();
  }
  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) {
      return;
    }
    e.preventDefault();
    dragging = true;
    svg.setPointerCapture(e.pointerId);
    set(e);
  });
  svg.addEventListener('pointermove', (e) => {
    if (dragging) {
      set(e);
    }
  });
  for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
    svg.addEventListener(event, () => (dragging = false));
  svg.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
      return;
    }
    e.preventDefault();
    angle =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? TAU
          : Math.max(
              0,
              Math.min(
                TAU,
                angle + ((['ArrowRight', 'ArrowUp'].includes(e.key) ? 1 : -1) * Math.PI) / 36
              )
            );
    draw();
  });
  $('angleControl').addEventListener('input', (e) => {
    angle = (Number(e.target.value) * Math.PI) / 180;
    draw();
  });
  $('circleReset').onclick = () => {
    angle = Math.PI / 4;
    draw();
  };
  draw();
})();
