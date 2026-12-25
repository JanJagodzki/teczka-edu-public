const escapeHTML = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
const uid = () => Math.random().toString(36).slice(2, 10);
const palette = [
  { color: '#715ff5', bg: '#f0edff' },
  { color: '#efa75a', bg: '#fff2e2' },
  { color: '#30b588', bg: '#e7f8ef' },
  { color: '#e77b9d', bg: '#ffe9f1' },
  { color: '#53a6dc', bg: '#e8f5ff' },
  { color: '#8e92aa', bg: '#eeeff6' },
];
const seed = {
  folders: [
    { id: 'f1', name: 'Zuzia • klasa 6', color: 0, boards: ['b1'], files: [] },
    { id: 'f2', name: 'Kacper • matura', color: 1, boards: ['b2'], files: [] },
    { id: 'f3', name: 'Pola • klasa 4', color: 2, boards: ['b3'], files: [] },
    { id: 'f4', name: 'Ola • liceum', color: 3, boards: [], files: [] },
    { id: 'f5', name: 'Mateusz • egzamin ósmoklasisty', color: 4, boards: [], files: [] },
  ],
  boards: {
    b1: {
      id: 'b1',
      name: 'Ułamki zwykłe',
      elements: [
        {
          id: 's1',
          type: 'text',
          x: 100,
          y: 85,
          text: 'Ułamki zwykłe',
          color: '#494d67',
          size: 29,
        },
        {
          id: 's2',
          type: 'text',
          x: 100,
          y: 148,
          text: '1/2 + 1/4 = 3/4',
          color: '#635cf6',
          size: 26,
        },
      ],
    },
    b2: {
      id: 'b2',
      name: 'Funkcja kwadratowa',
      elements: [
        {
          id: 's3',
          type: 'text',
          x: 120,
          y: 110,
          text: 'f(x) = x² − 4x + 3',
          color: '#635cf6',
          size: 28,
        },
      ],
    },
    b3: {
      id: 'b3',
      name: 'Odejmowanie pisemne',
      elements: [
        {
          id: 's4',
          type: 'text',
          x: 115,
          y: 130,
          text: '36 − 29 = ?',
          color: '#635cf6',
          size: 36,
        },
      ],
    },
  },
  savedBoards: [],
};
let state = { folders: [], boards: {}, savedBoards: [] };
let currentFolder = null;
let currentBoard = null;
let currentSection = 'dashboard';
let searchTerm = '';
let activeTab = 'boards';
let history = [];
let future = [];
let channel = null;
let store = () => {
  try {
    localStorage.setItem('tablio_data', JSON.stringify(state));
  } catch {
    notify('Pamięć demonstracyjna jest pełna.');
  }
};
const getBoard = (id) => state.boards[id];
const folder = (id) => state.folders.find((f) => f.id === id);
function notify(message) {
  $('#toastRoot').innerHTML =
    `<div class="toast">${ico('check-circle')} ${escapeHTML(message)}</div>`;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => ($('#toastRoot').innerHTML = ''), 3200);
}
function showApp(section = 'dashboard') {
  $('#landing').classList.add('hidden');
  $('#application').classList.remove('hidden');
  $('#boardView').classList.remove('visible');
  navigate(section);
  window.scrollTo(0, 0);
}
function showHome() {
  endBoard();
  $('#application').classList.add('hidden');
  $('#landing').classList.remove('hidden');
  window.scrollTo(0, 0);
}
