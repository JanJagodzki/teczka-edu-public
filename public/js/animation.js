(() => {
  const root = document.querySelector('.lesson-cinema');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduce.matches;
  let visible = false;
  let frame = 0;
  let last = 0;
  let time = 0;
  const ease = (t) => t * t * (3 - 2 * t);
  const scenes = [...root.querySelectorAll('.lesson-film svg')].map((svg) => {
    const cursors = {
      marta: { node: svg.querySelector('.writer-marta'), home: { x: 25, y: 120 }, events: [] },
      antek: { node: svg.querySelector('.writer-antek'), home: { x: 305, y: 220 }, events: [] },
    };
    for (const c of Object.values(cursors)) c.position = { ...c.home };
    let at = 0.8;
    const strokes = [];
    function move(c, to, duration) {
      const from = { ...c.position };
      c.events.push({ start: at, end: at + duration, from, to });
      at += duration;
      c.position = { ...to };
    }
    for (const group of svg.querySelectorAll('.written-ink')) {
      const c = cursors[group.dataset.writer];
      at += 0.45;
      for (const p of group.querySelectorAll('path')) {
        const length = p.getTotalLength();
        const matrix = p.transform.baseVal.consolidate().matrix;
        const point = (n) => {
          const q = p.getPointAtLength(n);
          return {
            x: q.x * matrix.a + q.y * matrix.c + matrix.e,
            y: q.x * matrix.b + q.y * matrix.d + matrix.f,
          };
        };
        const first = point(0);
        const distance = Math.hypot(first.x - c.position.x, first.y - c.position.y);
        move(c, first, Math.min(0.65, 0.12 + distance / 450));
        const duration = length / 105;
        const stroke = { p, length, start: at, end: at + duration, point };
        p.style.strokeDasharray = length + ' ' + length;
        strokes.push(stroke);
        c.events.push(stroke);
        at += duration;
        c.position = point(length);
      }
      move(c, { x: 315, y: c.position.y + 8 }, 0.55);
      at += 0.45;
    }
    return {
      svg,
      cursors,
      strokes,
      duration: at + 3.8,
      playback: svg.querySelector('.film-playback'),
    };
  });
  function draw() {
    for (const scene of scenes) {
      const t = reduce.matches ? scene.duration - 2 : time % scene.duration;
      scene.playback.style.opacity = String(
        reduce.matches ? 1 : Math.min(1, t / 0.5, (scene.duration - t) / 0.7)
      );
      for (const s of scene.strokes) {
        const f = Math.max(0, Math.min(1, (t - s.start) / (s.end - s.start)));
        s.p.style.strokeDashoffset = String(s.length * (1 - f));
      }
      for (const c of Object.values(scene.cursors)) {
        let position = c.home;
        for (const e of c.events) {
          if (t < e.start) {
            break;
          }
          const progress = Math.min(1, (t - e.start) / (e.end - e.start));
          if (e.p) {
            position = e.point(e.length * progress);
          } else {
            const f = ease(progress);
            position = {
              x: e.from.x + (e.to.x - e.from.x) * f,
              y: e.from.y + (e.to.y - e.from.y) * f,
            };
          }
        }
        c.node.setAttribute('transform', 'translate(' + position.x + ' ' + position.y + ')');
      }
    }
  }
  function tick(now) {
    frame = 0;
    if (paused || !visible || document.hidden || reduce.matches) {
      return;
    }
    if (last) {
      time += Math.min((now - last) / 1000, 0.06);
    }
    last = now;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    const stop = paused || !visible || document.hidden || reduce.matches;
    root.classList.toggle('film-paused', stop);
    cancelAnimationFrame(frame);
    frame = 0;
    last = 0;
    if (!stop) {
      frame = requestAnimationFrame(tick);
    }
  }
  new IntersectionObserver(
    (e) => {
      visible = e[0].isIntersecting;
      sync();
    },
    { threshold: 0.1 }
  ).observe(root);
  document.addEventListener('visibilitychange', sync);
  reduce.addEventListener('change', () => {
    paused = reduce.matches;
    draw();
    sync();
  });
  draw();
  sync();
})();
