svg.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    if (gesture) {
      return;
    }
    const r = svg.getBoundingClientRect();
    const mx = e.clientX - r.left;
    const my = e.clientY - r.top;
    const wx = (mx - offsetX) / scale;
    const wy = (my - offsetY) / scale;
    scale = Math.max(0.15, Math.min(4, scale * (e.deltaY > 0 ? 0.9 : 1.1)));
    offsetX = mx - wx * scale;
    offsetY = my - wy * scale;
    renderViewport();
  },
  { passive: false }
);
function zoomBy(factor) {
  if (gesture) {
    return;
  }
  scale = Math.min(4, Math.max(0.15, scale * factor));
  renderViewport();
}
const colors = [
  '#2d3351',
  '#68748b',
  '#635cf6',
  '#bd58d0',
  '#2383d6',
  '#29b3d1',
  '#19a985',
  '#80b83e',
  '#f6ad41',
  '#ef8050',
  '#f05b74',
  '#a77b58',
];
$('#colors').innerHTML = colors
  .map(
    (c, i) =>
      `<button class="color-dot ${i === 0 ? 'selected' : ''}" data-color="${c}" title="Kolor ${i + 1}"></button>`
  )
  .join('');
$('#colors').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-color]');
  if (!btn) {
    return;
  }
  penColor = btn.dataset.color;
  $$('[data-color]').forEach((b) => b.classList.toggle('selected', b === btn));
});
$('#brushSize').addEventListener('input', (e) => {
  strokeSize = Number(e.target.value);
  $('#sizeDisplay').textContent = strokeSize + 'px';
});
function bounds(els) {
  const pts = [];
  els.forEach((o) => {
    if (o.type === 'stroke') {
      pts.push(...o.points);
    } else if (o.type === 'text') {
      pts.push(
        { x: o.x, y: o.y - (o.size || 22) },
        { x: o.x + o.text.length * (o.size || 22) * 0.65, y: o.y + 5 }
      );
    } else {
      pts.push({ x: o.x1, y: o.y1 }, { x: o.x2, y: o.y2 });
    }
  });
  if (!pts.length) {
    return { x: 0, y: 0, w: 1000, h: 700 };
  }
  let xs = pts.map((p) => p.x);
  let ys = pts.map((p) => p.y);
  let minx = Math.min(...xs) - 45;
  let miny = Math.min(...ys) - 45;
  let maxx = Math.max(...xs) + 45;
  let maxy = Math.max(...ys) + 45;
  return { x: minx, y: miny, w: Math.max(180, maxx - minx), h: Math.max(130, maxy - miny) };
}
function exportSVG() {
  const b = getBoard(currentBoard);
  const bd = bounds(b.elements);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${bd.w}" height="${bd.h}" viewBox="${bd.x} ${bd.y} ${bd.w} ${bd.h}"><rect x="${bd.x}" y="${bd.y}" width="${bd.w}" height="${bd.h}" fill="#ffffff"/>${b.elements.map(svgObject).join('')}</svg>`;
}
function exportBoard() {
  modal(
    `<h2>Eksportuj tablicę</h2><p>Wybierz format. SVG pozostaje w pełni wektorowy i można go dalej edytować. PDF zawiera wektorowe linie i kształty.</p><div data-layout="export"><button class="btn btn-outline" id="exportSVG">${ico('download')} Pobierz SVG (wektor)</button><button class="btn btn-outline" id="exportPDFPrint">${ico('download')} Zapisz jako PDF (druk, pełny tekst)</button><button class="btn btn-outline" id="exportPDF">${ico('download')} Pobierz PDF (bez polskich znaków w tekście)</button><button class="btn btn-outline" id="exportJSON">${ico('download')} Pobierz JSON (do ponownej edycji)</button></div>`
  );
  $('#exportSVG').onclick = () => {
    downloadBlob(
      new Blob([exportSVG()], { type: 'image/svg+xml;charset=utf-8' }),
      (getBoard(currentBoard).name || 'tablica') + '.svg'
    );
    closeModal();
  };
  $('#exportPDFPrint').onclick = () => {
    printVectorPDF();
    closeModal();
  };
  $('#exportPDF').onclick = () => {
    downloadVectorPDF();
    closeModal();
  };
  $('#exportJSON').onclick = () => {
    downloadBlob(
      new Blob([JSON.stringify(getBoard(currentBoard), null, 2)], { type: 'application/json' }),
      (getBoard(currentBoard).name || 'tablica') + '.json'
    );
    closeModal();
  };
}
