const formulaBooks = {
  mat: {
    title: 'Matematyka',
    prefix: 'mat',
    pages: 36,
    pdf: 'matematyka',
    source: 'https://bip.cke.gov.pl/attachments/download/8359',
    chapters: [
      [1, 'Okładka'],
      [3, 'Spis treści'],
      [4, 'Wartość bezwzględna, potęgi i pierwiastki'],
      [5, 'Logarytmy'],
      [6, 'Silnia i współczynnik dwumianowy'],
      [7, 'Dwumian Newtona, skrócone mnożenie, funkcja kwadratowa'],
      [9, 'Ciągi'],
      [11, 'Trygonometria'],
      [15, 'Planimetria'],
      [22, 'Geometria analityczna'],
      [26, 'Stereometria'],
      [28, 'Kombinatoryka'],
      [29, 'Prawdopodobieństwo'],
      [31, 'Statystyka'],
      [32, 'Pochodne'],
      [34, 'Tablica trygonometryczna'],
    ],
  },
  fiz: {
    title: 'Fizyka i chemia',
    prefix: 'fiz',
    pages: 24,
    pdf: 'fizykochemia',
    source: 'https://bip.cke.gov.pl/attachments/download/10004',
    chapters: [
      [1, 'Okładka'],
      [3, 'Spis treści'],
      [4, 'Biologia'],
      [6, 'Aminokwasy'],
      [8, 'Stałe dysocjacji'],
      [10, 'Iloczyn rozpuszczalności i logarytmy'],
      [11, 'Wskaźniki'],
      [12, 'Potencjały redukcji'],
      [13, 'Entalpia'],
      [14, 'Tabela rozpuszczalności'],
      [15, 'Układ okresowy'],
      [16, 'Mechanika i grawitacja'],
      [17, 'Fale, optyka i termodynamika'],
      [18, 'Elektryczność i magnetyzm'],
      [19, 'Fizyka atomowa i jednostki'],
      [20, 'Stałe fizyczne'],
    ],
  },
};
let bookletSubject = 'mat';
let bookletPage = { mat: 1, fiz: 1 };
function renderFormulaPanel() {
  const book = formulaBooks[bookletSubject];
  const page = bookletPage[bookletSubject];
  const src = `/formula-assets/${book.prefix}-${String(page).padStart(2, '0')}.webp`;
  sidePanel.innerHTML =
    panelHeader('Maturalne karty wzorów') +
    `<div class="formula-tabs">${Object.entries(formulaBooks)
      .map(
        ([id, b]) =>
          `<button data-book="${id}" aria-pressed="${id === bookletSubject}">${b.title}</button>`
      )
      .join(
        ''
      )}</div><p class="booklet-source">Oryginalna karta CKE · Formuła 2023</p><label class="sr-only" for="bookletChapter">Przejdź do działu</label><select id="bookletChapter">${book.chapters.map(([n, title]) => `<option value="${n}">${title}</option>`).join('')}</select><div class="booklet-nav"><button id="bookletPrev" aria-label="Poprzednia strona" ${page === 1 ? 'disabled' : ''}>←</button><label>Strona <input id="bookletPage" type="number" min="1" max="${book.pages}" value="${page}"/> / ${book.pages}</label><button id="bookletNext" aria-label="Następna strona" ${page === book.pages ? 'disabled' : ''}>→</button></div><a href="${src}" target="_blank" rel="noopener" title="Otwórz stronę w pełnym rozmiarze"><img class="booklet-page" src="${src}" alt="${book.title}. oryginalna strona ${page} karty CKE"/></a><div class="booklet-actions"><button id="bookletInsert" class="btn btn-primary">+ Strona na tablicę</button><a class="btn btn-outline" href="/formula-assets/${book.pdf}.pdf" target="_blank" rel="noopener">Otwórz PDF</a></div><p class="helper">Kliknij stronę, aby ją powiększyć. Fragment wzoru: Win+Shift+S, potem Ctrl+V na tablicy.</p><a class="booklet-source" href="${book.source}" target="_blank" rel="noopener">Źródło: Centralna Komisja Egzaminacyjna ↗</a>`;
  const navigate = (n) => {
    if (!Number.isInteger(n) || n < 1 || n > book.pages) {
      return;
    }
    bookletPage[bookletSubject] = n;
    renderFormulaPanel();
  };
  $('#bookletChapter').value = [...book.chapters].reverse().find(([n]) => n <= page)[0];
  $('#bookletChapter').onchange = (e) => navigate(Number(e.target.value));
  $('#bookletPage').onchange = (e) => navigate(Number(e.target.value));
  $('#bookletPrev').onclick = () => navigate(page - 1);
  $('#bookletNext').onclick = () => navigate(page + 1);
  sidePanel.querySelectorAll('[data-book]').forEach(
    (b) =>
      (b.onclick = () => {
        bookletSubject = b.dataset.book;
        renderFormulaPanel();
      })
  );
  $('#closeLessonPanel').onclick = closeLessonPanel;
  $('#bookletInsert').onclick = async (e) => {
    const button = e.currentTarget;
    const boardId = currentBoard;
    button.disabled = true;
    try {
      const r = await fetch(src);
      if (!r.ok) {
        throw Error('Nie udało się pobrać strony. Spróbuj ponownie.');
      }
      await placeImage(await r.blob(), boardId);
    } catch (err) {
      notify(err.message);
    } finally {
      button.disabled = false;
    }
  };
}
function objectBox(o) {
  let pts =
    o.type === 'stroke'
      ? o.points
      : o.type === 'image'
        ? [
            { x: o.x, y: o.y },
            { x: o.x + o.w, y: o.y + o.h },
          ]
        : o.type === 'text'
          ? [
              { x: o.x, y: o.y - o.size },
              { x: o.x + Math.max(1, o.text.length) * o.size * 0.65, y: o.y + 5 },
            ]
          : [
              { x: o.x1, y: o.y1 },
              { x: o.x2, y: o.y2 },
            ];
  let x = Infinity;
  let y = Infinity;
  let right = -Infinity;
  let bottom = -Infinity;
  for (const p of pts) {
    x = Math.min(x, p.x);
    y = Math.min(y, p.y);
    right = Math.max(right, p.x);
    bottom = Math.max(bottom, p.y);
  }
  return { x, y, w: Math.max(1, right - x), h: Math.max(1, bottom - y) };
}
function selectedBox(items) {
  const boxes = items.map(objectBox);
  return {
    x: Math.min(...boxes.map((b) => b.x)),
    y: Math.min(...boxes.map((b) => b.y)),
    w: Math.max(...boxes.map((b) => b.x + b.w)) - Math.min(...boxes.map((b) => b.x)),
    h: Math.max(...boxes.map((b) => b.y + b.h)) - Math.min(...boxes.map((b) => b.y)),
  };
}
