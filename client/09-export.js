function printVectorPDF() {
  const win = window.open('', '_blank');
  if (!win) {
    notify('Zezwól na wyskakujące okno lub pobierz SVG.');
    return;
  }
  const markup = exportSVG();
  win.document.open();
  win.document.write(
    '<!doctype html><html lang="pl"><head><meta charset="utf-8"><title>Tablica do PDF</title><link rel="stylesheet" href="/css/print.css"></head><body>' +
      markup +
      '</body></html>'
  );
  win.document.close();
  win.focus();
  setTimeout(() => {
    try {
      win.print();
    } catch {}
  }, 350);
  notify('W oknie drukowania wybierz «Zapisz jako PDF».');
}
function downloadVectorPDF() {
  const b = getBoard(currentBoard);
  const bd = bounds(b.elements);
  const pageW = Math.max(200, bd.w);
  const pageH = Math.max(200, bd.h);
  const cmds = [];
  const tx = (x) => +(x - bd.x).toFixed(3);
  const ty = (y) => +(pageH - (y - bd.y)).toFixed(3);
  const setStroke = (color, width) => {
    const h = (color || '#222222').replace('#', '');
    let rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    cmds.push(
      `${rgb.map((v) => v.toFixed(4)).join(' ')} RG`,
      `${Math.max(0.3, width || 2).toFixed(2)} w`,
      '1 J 1 j'
    );
  };
  const drawLine = (x1, y1, x2, y2) => cmds.push(`${tx(x1)} ${ty(y1)} m ${tx(x2)} ${ty(y2)} l S`);
  for (const o of b.elements) {
    setStroke(o.color, o.width);
    if (o.type === 'stroke') {
      if (o.marker) {
        cmds.push('/GS1 gs');
      }
      o.points.forEach((p, i) => cmds.push(`${tx(p.x)} ${ty(p.y)} ${i ? 'l' : 'm'}`));
      cmds.push('S');
      if (o.marker) {
        cmds.push('/GS2 gs');
      }
    } else if (o.type === 'rectangle') {
      cmds.push(
        `${tx(Math.min(o.x1, o.x2))} ${ty(Math.max(o.y1, o.y2))} ${Math.abs(o.x2 - o.x1)} ${Math.abs(o.y2 - o.y1)} re S`
      );
    } else if (o.type === 'line' || o.type === 'arrow') {
      drawLine(o.x1, o.y1, o.x2, o.y2);
      if (o.type === 'arrow') {
        const a = Math.atan2(o.y2 - o.y1, o.x2 - o.x1);
        const d = 14;
        drawLine(o.x2 + Math.cos(a + 2.6) * d, o.y2 + Math.sin(a + 2.6) * d, o.x2, o.y2);
        drawLine(o.x2, o.y2, o.x2 + Math.cos(a - 2.6) * d, o.y2 + Math.sin(a - 2.6) * d);
      }
    } else if (o.type === 'text') {
      const txt = Array.from(o.text)
        .map((c) => (c.charCodeAt(0) < 128 ? c : '?'))
        .join('')
        .replace(/[\\()]/g, '\\$&');
      cmds.push(
        'BT /F1 ' + (o.size || 22) + ' Tf ' + tx(o.x) + ' ' + ty(o.y) + ' Td (' + txt + ') Tj ET'
      );
    }
  }
  const content = cmds.join('\n') + '\n';
  const objs = [
    null,
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 5 0 R >> /ExtGState << /GS1 6 0 R /GS2 7 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /ExtGState /ca 0.32 /CA 0.32 >>',
    '<< /Type /ExtGState /ca 1 /CA 1 >>',
  ];
  let out = '%PDF-1.4\n';
  let offsets = [0];
  for (let i = 1; i < objs.length; i++) {
    offsets.push(out.length);
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++)
    out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  out += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  downloadBlob(new Blob([out], { type: 'application/pdf' }), (b.name || 'tablica') + '.pdf');
  if (b.elements.some((o) => o.type === 'text' && /[^\x00-\x7f]/.test(o.text))) {
    notify('PDF: dla polskich znaków tekstowych użyj eksportu SVG.');
  } else {
    notify('Pobrano wektorowy plik PDF');
  }
}
function action(name) {
  switch (name) {
    case 'home':
      showHome();
      break;
    case 'login':
      auth();
      break;
    case 'start':
      auth();
      break;
    case 'demo':
      closeModal();
      showApp('dashboard');
      break;
    case 'new-folder':
      createFolder();
      break;
    case 'new-board':
      createBoard();
      break;
    case 'upload':
      $('#uploadInput').click();
      break;
    case 'back-board':
      endBoard();
      showApp('folder');
      break;
    case 'share':
      shareBoard();
      break;
    case 'save-copy':
      saveCopy();
      break;
    case 'export':
      exportBoard();
      break;
    case 'save-board':
      store();
      notify('Tablica została zapisana');
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'pricing':
      modal(
        `<h2>Twój plan</h2><p>Darmowy plan: jedna tablica i jeden folder. Plan miesięczny: 14,99 zł.</p><div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">Rozumiem</button></div>`
      );
      break;
    case 'help':
      modal(
        `<h2>Pomoc i informacje</h2><p>Demo Teczka pozwala tworzyć foldery i tablice, rysować, dodawać pliki, eksportować SVG/PDF oraz synchronizować otwarte karty tej samej przeglądarki.</p><p>Rejestracja, płatności i współpraca różnych urządzeń wymagają infrastruktury serwerowej.</p><div class="modal-actions"><button class="btn btn-primary" data-action="close-modal">Zamknij</button></div>`
      );
      break;
    case 'undo':
      undo();
      break;
    case 'redo':
      redo();
      break;
    case 'theme':
      boardDark = !boardDark;
      boardArea.classList.toggle('dark', boardDark);
      renderViewport();
      break;
    case 'grid':
      gridStyle = (gridStyle + 1) % 3;
      renderViewport();
      notify(['Kratka', 'Kropki', 'Bez siatki'][gridStyle]);
      break;
    case 'reset-view':
      scale = 1;
      offsetX = window.innerWidth < 680 ? 20 : 135;
      offsetY = 105;
      renderViewport();
      break;
    case 'zoom-in':
      zoomBy(1.2);
      break;
    case 'zoom-out':
      zoomBy(0.83);
      break;
  }
}
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('[data-action]');
  if (a) {
    if (a.matches('a')) {
      ev.preventDefault();
    }
    action(a.dataset.action);
    return;
  }
  const toolBtn = ev.target.closest('[data-tool]');
  if (toolBtn) {
    selectTool(toolBtn.dataset.tool);
    return;
  }
  const rename = ev.target.closest('[data-rename-folder]');
  if (rename) {
    ev.stopPropagation();
    renameFolder(rename.dataset.renameFolder);
    return;
  }
  const f = ev.target.closest('[data-open-folder]');
  if (f) {
    currentFolder = f.dataset.openFolder;
    activeTab = 'boards';
    navigate('folder');
    return;
  }
  const b = ev.target.closest('[data-open-board]');
  if (b) {
    openBoard(b.dataset.openBoard);
    return;
  }
  const file = ev.target.closest('[data-download-file]');
  if (file) {
    downloadFile(file.dataset.downloadFile);
    return;
  }
  const tab = ev.target.closest('[data-tab]');
  if (tab) {
    activeTab = tab.dataset.tab;
    renderApp();
    return;
  }
  const nav = ev.target.closest('[data-section]');
  if (nav) {
    ev.preventDefault();
    navigate(nav.dataset.section);
  }
});
$('#search').addEventListener('input', (e) => {
  searchTerm = e.target.value;
  if (currentSection !== 'folder') {
    renderApp();
  }
});
$('#uploadInput').addEventListener('change', (e) => {
  uploadFiles([...e.target.files]);
  e.target.value = '';
});
document.addEventListener('keydown', (e) => {
  if (
    !currentBoard ||
    $('#modalRoot').children.length ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)
  ) {
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    if (e.key.toLowerCase() === 'z') {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
    } else if (e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
    }
    return;
  }
  const shortcuts = { p: 'pen', h: 'marker', e: 'erase', v: 'hand' };
  if (shortcuts[e.key.toLowerCase()]) {
    selectTool(shortcuts[e.key.toLowerCase()]);
  }
  if (e.key === 'Escape') {
    selectTool('hand');
  }
});
