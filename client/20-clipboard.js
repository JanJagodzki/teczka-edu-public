const clipboardSvg = svgObject;
svgObject = function (o) {
  return o.type === 'image'
    ? `<image x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" href="${xmlEsc(o.src)}" preserveAspectRatio="xMidYMid meet"/>`
    : clipboardSvg(o);
};
const clipboardHit = hitElement;
hitElement = function (o, p) {
  return o.type === 'image'
    ? p.x >= o.x && p.x <= o.x + o.w && p.y >= o.y && p.y <= o.y + o.h
    : clipboardHit(o, p);
};
const clipboardBounds = bounds;
bounds = function (els) {
  return clipboardBounds(
    els.map((o) =>
      o.type === 'image'
        ? { type: 'rectangle', x1: o.x, y1: o.y, x2: o.x + o.w, y2: o.y + o.h }
        : o
    )
  );
};
const clipboardPDF = downloadVectorPDF;
downloadVectorPDF = function () {
  if (getBoard(currentBoard)?.elements.some((o) => o.type === 'image')) {
    return printVectorPDF();
  }
  return clipboardPDF();
};
function clipboardBoardReady() {
  return (
    currentBoard &&
    !getBoard(currentBoard)?.readOnly &&
    $('#boardView').classList.contains('visible')
  );
}
async function placeImage(blob, boardId = currentBoard) {
  if (!clipboardBoardReady() || currentBoard !== boardId) {
    return;
  }
  if (!/^image\/(png|jpeg|webp)$/.test(blob.type)) {
    throw Error('Wklej obraz PNG, JPEG lub WebP.');
  }
  if (blob.size > 20000000) {
    throw Error('Obraz jest za duży. Wybierz wycinek do 20 MB.');
  }
  const bitmap = await createImageBitmap(blob);
  try {
    const ratio = Math.min(1, 1800 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    let src = canvas.toDataURL('image/png');
    if (src.length > 1300000) {
      src = canvas.toDataURL('image/webp', 0.9);
    }
    if (src.length > 1400000) {
      throw Error('Obraz jest zbyt szczegółowy. Wklej mniejszy wycinek.');
    }
    if (!clipboardBoardReady() || currentBoard !== boardId) {
      return;
    }
    finishStroke();
    const rect = svg.getBoundingClientRect();
    const factor = Math.min(
      1,
      (rect.width * 0.65) / canvas.width,
      (rect.height * 0.65) / canvas.height
    );
    const w = (canvas.width * factor) / scale;
    const h = (canvas.height * factor) / scale;
    getBoard(boardId).elements.push({
      id: uid(),
      type: 'image',
      src,
      x: (rect.width * 0.18 - offsetX) / scale,
      y: (rect.height * 0.16 + insertOffset - offsetY) / scale,
      w,
      h,
    });
    insertOffset = (insertOffset + 24) % 120;
    renderShapes();
    pushHistory();
    closeLessonPanel();
    selectObjects([getBoard(boardId).elements.at(-1).id]);
  } finally {
    bitmap.close();
  }
}
function clipboardText(text) {
  const value = String(text).slice(0, 2000);
  if (value.trim()) {
    placeText(value.split(/\r?\n/).slice(0, 80).join('\n'));
  }
}
function clipboardFormTarget(target) {
  return (
    target?.closest?.('input,textarea,select,[contenteditable],[role="textbox"]') ||
    $('#modalRoot').children.length
  );
}
document.addEventListener('paste', (e) => {
  if (!clipboardBoardReady() || clipboardFormTarget(e.target)) {
    return;
  }
  const item = Array.from(e.clipboardData?.items || []).find((i) =>
    /^image\/(png|jpeg|webp)$/.test(i.type)
  );
  if (item) {
    const blob = item.getAsFile();
    if (blob) {
      e.preventDefault();
      placeImage(blob).catch((err) => notify(err.message));
    }
    return;
  }
  const text = e.clipboardData?.getData('text/plain');
  if (text) {
    e.preventDefault();
    clipboardText(text);
  }
});
const pasteButton = document.createElement('button');
pasteButton.type = 'button';
pasteButton.title = 'Wklej tekst lub obraz ze schowka (Ctrl+V)';
pasteButton.innerHTML = '▣ <span>Wklej</span>';
newTools.append(pasteButton);
pasteButton.onclick = async () => {
  if (!clipboardBoardReady()) {
    notify('Ta tablica jest tylko do odczytu.');
    return;
  }
  const boardId = currentBoard;
  try {
    if (navigator.clipboard?.read) {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((t) => /^image\/(png|jpeg|webp)$/.test(t));
        if (type) {
          await placeImage(await item.getType(type), boardId);
          return;
        }
      }
      for (const item of items) {
        if (item.types.includes('text/plain')) {
          const text = await (await item.getType('text/plain')).text();
          if (currentBoard === boardId && clipboardBoardReady()) {
            clipboardText(text);
          }
          return;
        }
      }
      notify('Skopiuj tekst lub obraz, a potem wklej go tutaj.');
    } else {
      const text = await navigator.clipboard.readText();
      if (currentBoard === boardId && clipboardBoardReady()) {
        clipboardText(text);
      }
    }
  } catch {
    notify('Kliknij tablicę i naciśnij Ctrl+V (na Macu ⌘V). Wycinek ekranu: Win+Shift+S.');
  }
};
