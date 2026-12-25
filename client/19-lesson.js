function closeLessonPanel() {
  sidePanel.hidden = true;
  toolPanel = '';
  newTools.querySelectorAll('button').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}
function openLessonPanel(kind) {
  if (toolPanel === kind && !sidePanel.hidden) {
    return closeLessonPanel();
  }
  toolPanel = kind;
  sidePanel.hidden = false;
  newTools
    .querySelectorAll('button')
    .forEach((b) => b.setAttribute('aria-expanded', String(b.dataset.lessonPanel === kind)));
  if (kind === 'pen') {
    sidePanel.innerHTML =
      panelHeader('Pisanie') +
      `<div class="pen-presets"><button data-pen-preset="1">Cienkopis <small>1 px</small></button><button data-pen-preset="3">Pisak <small>3 px</small></button><button data-pen-preset="6">Gruby pisak <small>6 px</small></button><button data-pen-preset="marker">Zakreślacz <small>przezroczysty</small></button></div><label for="textSizeControl">Rozmiar tekstu</label><select id="textSizeControl">${[16, 20, 24, 32, 40, 56, 72, 96].map((n) => `<option ${n === textSize ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="btn btn-outline" id="chooseText">Wstaw tekst na tablicy</button><label class="pen-touch"><input type="checkbox" id="penOnly" ${penOnly ? 'checked' : ''}/> Rysuj tylko rysikiem lub myszą</label><p class="helper">P. pisak · H. zakreślacz · E. gumka · V. przesuwanie. Shift przy rysowaniu linii: co 45°.</p>`;
    sidePanel.querySelectorAll('[data-pen-preset]').forEach(
      (b) =>
        (b.onclick = () => {
          finishStroke();
          const marker = b.dataset.penPreset === 'marker';
          strokeSize = marker ? 4 : Number(b.dataset.penPreset);
          $('#brushSize').value = strokeSize;
          $('#sizeDisplay').textContent = strokeSize + 'px';
          selectTool(marker ? 'marker' : 'pen');
          sidePanel
            .querySelectorAll('[data-pen-preset]')
            .forEach((x) => x.classList.toggle('chosen', x === b));
        })
    );
    $('#textSizeControl').onchange = (e) => (textSize = Number(e.target.value));
    $('#penOnly').onchange = (e) => (penOnly = e.target.checked);
    $('#chooseText').onclick = () => {
      selectTool('text');
      closeLessonPanel();
    };
  } else if (kind === 'paper') {
    sidePanel.innerHTML =
      panelHeader('Papier') +
      `<label for="paperType">Tło tablicy</label><select id="paperType"><option value="0">Kratka</option><option value="1">Kropki</option><option value="2">Gładkie</option></select><label for="paperSize">Rozmiar siatki</label><select id="paperSize"><option value="12">Drobna · 12</option><option value="24">Standard · 24</option><option value="40">Duża · 40</option><option value="64">Bardzo duża · 64</option></select><button id="paperTheme" class="btn btn-outline">${boardDark ? 'Jasny' : 'Ciemny'} papier</button><p class="helper">Widok siatki jest Twój. Nie zmienia notatek innych osób.</p>`;
    $('#paperType').value = gridStyle;
    $('#paperSize').value = paperSize;
    $('#paperSize').disabled = gridStyle === 2;
    $('#paperType').onchange = (e) => {
      gridStyle = Number(e.target.value);
      $('#paperSize').disabled = gridStyle === 2;
      renderViewport();
    };
    $('#paperSize').onchange = (e) => {
      paperSize = Number(e.target.value);
      renderViewport();
    };
    $('#paperTheme').onclick = () => {
      boardDark = !boardDark;
      boardArea.classList.toggle('dark', boardDark);
      renderViewport();
      $('#paperTheme').textContent = (boardDark ? 'Jasny' : 'Ciemny') + ' papier';
    };
  } else if (kind === 'calculator') {
    renderCalculator();
  } else {
    renderFormulaPanel();
  }
  $('#closeLessonPanel').onclick = closeLessonPanel;
}
newTools.addEventListener('click', (e) => {
  const b = e.target.closest('[data-lesson-panel]');
  if (b) {
    openLessonPanel(b.dataset.lessonPanel);
  }
});
const lessonAction = action;
action = function (name) {
  if (name === 'grid') {
    openLessonPanel('paper');
    return;
  }
  return lessonAction(name);
};
const lessonEnd = endBoard;
endBoard = function () {
  closeLessonPanel();
  insertOffset = 0;
  lessonEnd();
};
function placeText(value) {
  if (!currentBoard || getBoard(currentBoard)?.readOnly) {
    notify('Ta tablica jest tylko do odczytu.');
    return;
  }
  finishStroke();
  const rect = svg.getBoundingClientRect();
  const x = (Math.min(rect.width / 3, 280) - offsetX) / scale;
  const y = (Math.min(rect.height / 3, 200) + insertOffset - offsetY) / scale;
  const lines = String(value).split('\n');
  lines.forEach((text, i) =>
    getBoard(currentBoard).elements.push({
      id: uid(),
      type: 'text',
      x,
      y: y + i * (textSize + 10),
      text: text.slice(0, 2000),
      color: penColor,
      size: textSize,
    })
  );
  insertOffset =
    (insertOffset + (lines.length * (textSize + 10) + 20) * scale) %
    Math.max(150, rect.height / 2);
  renderShapes();
  pushHistory();
  notify('Dodano na tablicę.');
}
let calcExpression = '';
let calcResult = '';
let calcMode = 'DEG';
function renderCalculator() {
  sidePanel.innerHTML =
    panelHeader('Kalkulator') +
    `<div class="calc-mode"><label for="calcMode">Kąty</label><select id="calcMode"><option>DEG</option><option>RAD</option></select></div><label class="sr-only" for="calcInput">Działanie</label><input id="calcInput" maxlength="300" autocomplete="off" spellcheck="false" placeholder="np. sin(30) + 2^3" value="${escapeHTML(calcExpression)}"/><output id="calcOutput" aria-live="polite">${escapeHTML(calcResult || '0')}</output><div class="calc-keys">${['sin(', 'cos(', 'tan(', 'sqrt(', '7', '8', '9', '÷', '4', '5', '6', '×', '1', '2', '3', '−', '0', '.', '(', ')', 'π', '^', '%', '+', 'ln(', 'log(', 'C', '⌫'].map((k) => `<button type="button" data-calc-key="${k}">${escapeHTML(k.length > 1 && k.endsWith('(') ? k.slice(0, -1) : k)}</button>`).join('')}</div><button class="btn btn-primary" id="calcEquals">Oblicz =</button><button class="btn btn-outline" id="calcInsert">Wstaw wynik na tablicę</button><p class="helper">DEG: stopnie · RAD: radiany. Znak % dzieli przez 100.</p>`;
  const input = $('#calcInput');
  const out = $('#calcOutput');
  $('#calcMode').value = calcMode;
  function evaluate() {
    calcExpression = input.value;
    try {
      const v = TeczkaMath.calculate(calcExpression, calcMode);
      calcResult = String(v);
      out.textContent = calcResult;
      return true;
    } catch (e) {
      calcResult = '';
      out.textContent = e.message;
      return false;
    }
  }
  input.oninput = () => {
    calcExpression = input.value;
    calcResult = '';
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      evaluate();
    }
  };
  $('#calcMode').onchange = (e) => {
    calcMode = e.target.value;
    calcResult = '';
    out.textContent = '0';
  };
  sidePanel.querySelectorAll('[data-calc-key]').forEach(
    (b) =>
      (b.onclick = () => {
        const key = b.dataset.calcKey;
        const a = input.selectionStart ?? input.value.length;
        const z = input.selectionEnd ?? a;
        if (key === 'C') {
          input.value = '';
        } else if (key === '⌫') {
          input.value =
            input.value.slice(0, a === z ? Math.max(0, a - 1) : a) + input.value.slice(z);
          input.focus();
          input.setSelectionRange(Math.max(0, a - 1), Math.max(0, a - 1));
        } else {
          input.value = input.value.slice(0, a) + key + input.value.slice(z);
          input.focus();
          input.setSelectionRange(a + key.length, a + key.length);
        }
        calcExpression = input.value;
        calcResult = '';
      })
  );
  $('#calcEquals').onclick = evaluate;
  $('#calcInsert').onclick = () => {
    if (evaluate()) {
      placeText(`${calcExpression} = ${calcResult} (${calcMode})`);
    }
  };
}
function boardTextDialog(p) {
  modal(
    `<h2>Tekst na tablicy</h2><form id="boardTextForm"><label for="boardText">Treść</label><textarea id="boardText" maxlength="2000" rows="4" required placeholder="Wpisz notatkę lub wzór…"></textarea><label for="boardTextSize">Rozmiar</label><select id="boardTextSize">${[16, 20, 24, 32, 40, 56, 72, 96].map((n) => `<option ${n === textSize ? 'selected' : ''}>${n}</option>`).join('')}</select><div class="modal-actions"><button type="button" class="btn btn-outline" data-action="close-modal">Anuluj</button><button class="btn btn-primary">Wstaw tekst</button></div></form>`
  );
  $('#boardText').focus();
  $('#boardTextForm').onsubmit = (e) => {
    e.preventDefault();
    const value = $('#boardText').value.trim();
    if (!value) {
      return;
    }
    textSize = Number($('#boardTextSize').value);
    if (!currentBoard || getBoard(currentBoard)?.readOnly) {
      return;
    }
    value
      .split('\n')
      .forEach((text, i) =>
        getBoard(currentBoard).elements.push({
          id: uid(),
          type: 'text',
          x: p.x,
          y: p.y + i * (textSize + 10),
          text,
          color: penColor,
          size: textSize,
        })
      );
    renderShapes();
    pushHistory();
    closeModal();
  };
}
function snappedPoint(o, p, e) {
  if (!e?.shiftKey) {
    return p;
  }
  const dx = p.x - o.x1;
  const dy = p.y - o.y1;
  if (o.type === 'line' || o.type === 'arrow') {
    const angle = (Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * Math.PI) / 4;
    const r = Math.hypot(dx, dy);
    return { ...p, x: o.x1 + r * Math.cos(angle), y: o.y1 + r * Math.sin(angle) };
  }
  if (o.type === 'ellipse' || o.type === 'rectangle') {
    const size = Math.max(Math.abs(dx), Math.abs(dy));
    return { ...p, x: o.x1 + (dx < 0 ? -size : size), y: o.y1 + (dy < 0 ? -size : size) };
  }
  return p;
}
