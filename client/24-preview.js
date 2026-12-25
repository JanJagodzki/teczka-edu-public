(() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hero = document.querySelector('.studio-hero');
  if (hero) {
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-network';
    canvas.setAttribute('aria-hidden', 'true');
    hero.prepend(canvas);
    const ctx = canvas.getContext('2d');
    let w = 0;
    let h = 0;
    let frame = 0;
    let target = { x: 0, y: 0 };
    let pos = { x: 0, y: 0 };
    let visible = false;
    const nodes = [
      [0.02, 0.18],
      [0.12, 0.07],
      [0.28, 0.12],
      [0.42, 0.03],
      [0.59, 0.1],
      [0.77, 0.035],
      [0.96, 0.14],
      [0.99, 0.42],
      [0.95, 0.8],
      [0.8, 0.96],
      [0.64, 0.9],
      [0.49, 0.98],
      [0.25, 0.93],
      [0.08, 0.86],
      [0.01, 0.62],
    ];
    const edges = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 7],
      [7, 8],
      [8, 9],
      [9, 10],
      [10, 11],
      [11, 12],
      [12, 13],
      [13, 14],
      [14, 0],
      [0, 2],
      [4, 6],
      [8, 10],
      [12, 14],
    ];
    function draw() {
      ctx.clearRect(0, 0, w, h);
      const points = nodes.map(([x, y], i) => ({
        x: x * w + pos.x * (i % 2 ? 7 : 13),
        y: y * h + pos.y * (i % 2 ? 7 : 13),
      }));
      ctx.strokeStyle = 'rgba(72,99,68,.12)';
      ctx.lineWidth = 0.8;
      for (const [a, b] of edges) {
        ctx.beginPath();
        ctx.moveTo(points[a].x, points[a].y);
        ctx.lineTo(points[b].x, points[b].y);
        ctx.stroke();
      }
      for (const [i, p] of points.entries()) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, i % 3 === 0 ? 2.6 : 1.6, 0, Math.PI * 2);
        ctx.fillStyle = i % 3 === 0 ? '#9cae91' : '#c3cdb8';
        ctx.fill();
        if (i % 3 === 0) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 7, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(72,99,68,.12)';
          ctx.stroke();
        }
      }
    }
    function tick() {
      frame = 0;
      if (!visible || document.hidden || reduced.matches) {
        return;
      }
      pos.x += (target.x - pos.x) * 0.08;
      pos.y += (target.y - pos.y) * 0.08;
      draw();
      if (Math.abs(target.x - pos.x) + Math.abs(target.y - pos.y) > 0.001) {
        frame = requestAnimationFrame(tick);
      }
    }
    function start() {
      if (!frame && visible && !document.hidden && !reduced.matches) {
        frame = requestAnimationFrame(tick);
      }
    }
    new ResizeObserver(() => {
      const r = hero.getBoundingClientRect();
      w = r.width;
      h = r.height;
      const d = Math.min(devicePixelRatio || 1, 2);
      canvas.width = w * d;
      canvas.height = h * d;
      ctx.setTransform(d, 0, 0, d, 0, 0);
      draw();
    }).observe(hero);
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      if (visible) {
        start();
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    }).observe(hero);
    hero.addEventListener(
      'pointermove',
      (e) => {
        if (e.pointerType === 'touch') {
          return;
        }
        const r = hero.getBoundingClientRect();
        target = { x: (e.clientX - r.left) / w - 0.5, y: (e.clientY - r.top) / h - 0.5 };
        start();
      },
      { passive: true }
    );
    hero.addEventListener('pointerleave', () => {
      target = { x: 0, y: 0 };
      start();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        cancelAnimationFrame(frame);
        frame = 0;
      } else {
        start();
      }
    });
    reduced.addEventListener('change', () => {
      cancelAnimationFrame(frame);
      frame = 0;
      pos = { x: 0, y: 0 };
      draw();
    });
  }
  const section = document.querySelector('.lesson-examples');
  if (!section) {
    return;
  }
  const a = document.querySelector('#parabolaA');
  const amplitude = document.querySelector('#springAmplitude');
  let frame = 0;
  let visible = false;
  let paused = reduced.matches;
  let phase = 0;
  let last = 0;
  const fmt = (n) =>
    n.toLocaleString('pl-PL', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
  function plot() {
    const coefficient = Number(a.value);
    document.querySelector('#parabolaValue').textContent = fmt(coefficient);
    document.querySelector('#parabolaEquation').textContent = `y = ${fmt(coefficient)}x²`;
    let d = '';
    const limit = Math.sqrt(200 / (30 * coefficient));
    for (let i = 0; i <= 100; i++) {
      const x = -limit + (2 * limit * i) / 100;
      d += `${i ? 'L' : 'M'}${260 + x * 60},${235 - coefficient * x * x * 30} `;
    }
    document.querySelector('#parabolaCurve').setAttribute('d', d);
  }
  function draw() {
    const x = Math.sin(phase * 0.55) * 1.7;
    const px = 260 + x * 60;
    const py = 235 - Number(a.value) * x * x * 30;
    document.querySelector('#parabolaPoint').setAttribute('cx', px);
    document.querySelector('#parabolaPoint').setAttribute('cy', py);
    document.querySelector('#parabolaGuide').setAttribute('d', `M${px} 235V${py}H260`);
    const amount = Number(amplitude.value);
    const dx = amount * Math.cos(phase * 0.85);
    const mass = 285 + dx;
    document.querySelector('#springValue').textContent = amount + ' cm';
    document.querySelector('#springPosition').textContent = `x = ${Math.round(dx)} cm`;
    document.querySelector('#springMass').setAttribute('transform', `translate(${mass} 0)`);
    const end = mass - 29;
    const start = 68;
    let coil = 'M50 145H68';
    for (let i = 0; i <= 24; i++) {
      coil += `L${start + ((end - start) * i) / 24},${i === 0 || i === 24 ? 145 : 145 + (i % 2 ? 11 : -11)}`;
    }
    document.querySelector('#springCoil').setAttribute('d', coil);
    document.querySelector('#springDistance').setAttribute('d', `M285 225H${mass}`);
  }
  function sync() {
    document.querySelector('#landing').classList.toggle('motion-paused', paused);
  }
  function tick(now) {
    frame = 0;
    if (paused || !visible || document.hidden) {
      return;
    }
    if (last) {
      phase += Math.min((now - last) / 1000, 0.05);
    }
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function start() {
    last = 0;
    if (!frame && !paused && visible && !document.hidden) {
      frame = requestAnimationFrame(tick);
    }
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
  }
  a.oninput = () => {
    plot();
    draw();
  };
  amplitude.oninput = draw;
  new IntersectionObserver(
    (entries) => {
      visible = entries[0].isIntersecting;
      if (visible) {
        start();
      } else {
        stop();
      }
    },
    { threshold: 0.08 }
  ).observe(section);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      stop();
    } else {
      start();
    }
  });
  reduced.addEventListener('change', () => {
    paused = reduced.matches;
    sync();
    if (paused) {
      stop();
    } else {
      start();
    }
  });
  plot();
  draw();
  sync();
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add('in-view');
          observer.unobserve(e.target);
        }
      }),
    { threshold: 0.12 }
  );
  document.querySelectorAll('.workflow-features article,.studio-strip article').forEach((el) => {
    el.classList.add('reveal-once');
    observer.observe(el);
  });
})();
