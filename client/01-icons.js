const icons = {
  'pencil-ruler':
    '<path d="M3 21l3.8-1 12-12a2.5 2.5 0 0 0-3.6-3.6l-12 12L2 20z"/><path d="m14 6 4 4M9 17l-3-3M18 14l4 4-4 4-4-4"/>',
  'arrow-up-right': '<path d="M7 17 17 7M7 7h10v10"/>',
  'arrow-right': '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  'arrow-left': '<path d="M19 12H5m6 6-6-6 6-6"/>',
  'check-circle': '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  'layout-dashboard':
    '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  folder:
    '<path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  'folder-open': '<path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v3M3 12h18l-2 8H5z"/>',
  'share-2':
    '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.8 10.6 6.4-4.2m-6.4 9 6.4 3.2"/>',
  play: '<path d="m8 5 12 7-12 7z"/>',
  'pen-tool': '<path d="m12 19 7-7 3 3-7 7-4 1zM2 2l8 2 9 8-7 7-8-9z"/><path d="m2 2 7 7"/>',
  users:
    '<circle cx="9" cy="8" r="4"/><path d="M2 21v-2a6 6 0 0 1 12 0v2"/><path d="M17 4a4 4 0 0 1 0 8m1 4a6 6 0 0 1 4 5"/>',
  'file-up':
    '<path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10zM13 3v7h7M12 18v-7m-3 3 3-3 3 3"/>',
  save: '<path d="M4 3h14l3 3v15H3V3zM7 3v7h10V3M7 21v-8h10v8"/>',
  bookmark: '<path d="M5 4h14v18l-7-5-7 5z"/>',
  'credit-card': '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M2 10h20"/>',
  'circle-help':
    '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 1 1 5 2.2c-1.6 1-2 1.5-2 3M12 17h.01"/>',
  search: '<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 8-3 8-3 10h18c0-2-3-2-3-10m-8 13h4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  ellipsis:
    '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  files:
    '<path d="M8 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM3 7v12"/>',
  'file-text':
    '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM13 2v7h7M8 13h8m-8 4h8"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l2-2"/>',
  download: '<path d="M12 3v12m-5-5 5 5 5-5M4 18v3h16v-3"/>',
  pencil: '<path d="M12 20h9M3 17l-1 5 5-1L20 8a3 3 0 0 0-4-4z"/>',
  highlighter: '<path d="m10 15 8-8 4 4-8 8-4-4zM7 18l4-4M2 22h12"/>',
  eraser:
    '<path d="m19 3 3 3a2 2 0 0 1 0 3L11 20H5l-3-3a2 2 0 0 1 0-3L14 3a3 3 0 0 1 5 0zM8 11l6 6M11 20h11"/>',
  hand: '<path d="M8 12V6a2 2 0 0 1 4 0v4-7a2 2 0 0 1 4 0v7-5a2 2 0 0 1 4 0v9c0 5-4 7-8 7-3 0-5-1-7-5l-2-4a2 2 0 0 1 3-2l2 2z"/>',
  minus: '<path d="M5 12h14"/>',
  square: '<rect x="4" y="4" width="16" height="16" rx="1"/>',
  'move-up-right': '<path d="M5 19 19 5M10 5h9v9"/>',
  type: '<path d="M4 6V4h16v2M12 4v16M8 20h8"/>',
  'undo-2': '<path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-2"/>',
  'redo-2': '<path d="m15 14 5-5-5-5m5 5H10a6 6 0 0 0 0 12h2"/>',
  moon: '<path d="M20 14a8 8 0 0 1-10-10A9 9 0 1 0 20 14z"/>',
  'grid-3x3':
    '<rect x="3" y="3" width="18" height="18" rx="1"/><path d="M3 9h18M3 15h18M9 3v18M15 3v18"/>',
  maximize: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',
  'trash-2': '<path d="M3 6h18M9 6V4h6v2M6 6l1 15h10l1-15M10 10v7m4-7v7"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2m10-10h-2M4 12H2m17-7-2 2M7 17l-2 2M5 5l2 2m10 10 2 2"/>',
};
function ico(n, cls = 'icon') {
  return `<svg class="${cls}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true">${icons[n] || icons.square}</svg>`;
}
function stampIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = ico(el.dataset.icon);
    el.removeAttribute('data-icon');
  });
}
stampIcons();
const $ = (q, root = document) => root.querySelector(q);
const $$ = (q, root = document) => Array.from(root.querySelectorAll(q));
