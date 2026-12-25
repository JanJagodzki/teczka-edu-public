let paperSize = 24;
let textSize = 24;
let penOnly = false;
let toolPanel = '';
let insertOffset = 0;
svg.insertBefore($('#gridRect'), viewport);
const paperViewport = renderViewport;
renderViewport = function () {
  paperViewport();
  for (const id of ['gridLight', 'gridDark', 'dotsLight', 'dotsDark']) {
    const pattern = $('#' + id);
    if (!pattern) {
      continue;
    }
    pattern.setAttribute('width', paperSize);
    pattern.setAttribute('height', paperSize);
    pattern.setAttribute('patternTransform', `translate(${offsetX} ${offsetY}) scale(${scale})`);
    const path = pattern.querySelector('path');
    if (path) {
      path.setAttribute('d', `M ${paperSize} 0 L 0 0 0 ${paperSize}`);
    }
  }
};
function shapePoints(o) {
  if (o.type === 'ellipse') {
    const x = (o.x1 + o.x2) / 2;
    const y = (o.y1 + o.y2) / 2;
    const rx = Math.abs(o.x2 - o.x1) / 2;
    const ry = Math.abs(o.y2 - o.y1) / 2;
    return Array.from({ length: 97 }, (_, i) => ({
      x: x + rx * Math.cos((i * Math.PI) / 48),
      y: y + ry * Math.sin((i * Math.PI) / 48),
    }));
  }
  return [
    { x: (o.x1 + o.x2) / 2, y: o.y1 },
    { x: o.x2, y: o.y2 },
    { x: o.x1, y: o.y2 },
    { x: (o.x1 + o.x2) / 2, y: o.y1 },
  ];
}
const basicSvgObject = svgObject;
svgObject = function (o) {
  return basicSvgObject(
    ['ellipse', 'triangle'].includes(o.type)
      ? { ...o, type: 'stroke', points: shapePoints(o) }
      : o
  );
};
svg.addEventListener(
  'pointerdown',
  (e) => {
    if (penOnly && e.pointerType === 'touch' && tool !== 'hand') {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true
);
const newTools = document.createElement('div');
newTools.className = 'lesson-tools';
newTools.innerHTML =
  '<button type="button" data-lesson-panel="pen" title="Ustawienia pisania">✎ <span>Pisanie</span></button><button type="button" data-lesson-panel="paper" title="Rodzaj i rozmiar siatki">▦ <span>Papier</span></button><button type="button" data-lesson-panel="calculator" title="Kalkulator naukowy">⌗ <span>Kalkulator</span></button><button type="button" data-lesson-panel="formulas" title="Matematyka, fizyka i chemia">ƒ <span>Wzory</span></button>';
$('#boardArea').append(newTools);
const sidePanel = document.createElement('aside');
sidePanel.className = 'lesson-panel';
sidePanel.hidden = true;
sidePanel.setAttribute('aria-label', 'Narzędzia lekcji');
$('#boardArea').append(sidePanel);
const circleTool = document.createElement('button');
circleTool.className = 'tool';
circleTool.dataset.tool = 'ellipse';
circleTool.title = 'Okrąg / elipsa';
circleTool.setAttribute('aria-label', 'Okrąg / elipsa');
circleTool.textContent = '◯';
$('.toolbar [data-tool="rectangle"]').after(circleTool);
const triangleTool = document.createElement('button');
triangleTool.className = 'tool';
triangleTool.dataset.tool = 'triangle';
triangleTool.title = 'Trójkąt';
triangleTool.setAttribute('aria-label', 'Trójkąt');
triangleTool.textContent = '△';
circleTool.after(triangleTool);
const extendedColors = [
  '#17251e',
  '#000000',
  '#ffffff',
  '#6b7280',
  '#cbd5e1',
  '#7f1d1d',
  '#dc2626',
  '#f97316',
  '#fbbf24',
  '#fef08a',
  '#14532d',
  '#16a34a',
  '#84cc16',
  '#2dd4bf',
  '#0e7490',
  '#0284c7',
  '#2563eb',
  '#1e3a8a',
  '#7c3aed',
  '#c084fc',
  '#db2777',
  '#f9a8d4',
  '#92400e',
  '#c89e76',
];
$('#colors').innerHTML = extendedColors
  .map(
    (c) =>
      `<button class="color-dot ${c === penColor ? 'selected' : ''}" data-color="${c}" title="Kolor ${c}" aria-label="Kolor ${c}"></button>`
  )
  .join('');
const customColor = document.createElement('label');
customColor.className = 'custom-color';
customColor.innerHTML =
  'Własny kolor <input type="color" aria-label="Własny kolor pisaka" value="#2d3351" />';
$('.brushbar').append(customColor);
customColor.querySelector('input').oninput = (e) => {
  penColor = e.target.value;
  $$('[data-color]').forEach((b) => b.classList.toggle('selected', b.dataset.color === penColor));
};
$('#brushSize').max = 32;
function panelHeader(title) {
  return `<div class="lesson-panel-head"><h2>${title}</h2><button type="button" id="closeLessonPanel" aria-label="Zamknij narzędzia">×</button></div>`;
}
