const calendarAccountUI = accountUI;
accountUI = function () {
  calendarAccountUI();
  let nav = $('#calendarNav');
  if (!nav) {
    nav = document.createElement('button');
    nav.id = 'calendarNav';
    nav.className = 'side-item';
    nav.dataset.section = 'calendar';
    nav.title = 'Kalendarz';
    nav.innerHTML = '<span aria-hidden="true">▦</span><span>Kalendarz</span>';
    $('.side-item[data-section="shared"]').after(nav);
  }
  nav.hidden = account?.role !== 'tutor';
  nav.style.display = nav.hidden ? 'none' : '';
  nav.classList.toggle('active', currentSection === 'calendar');
};
let calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let calendarEvents = [];
let calendarRequest = 0;
const localDay = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const localTime = (d) =>
  `${localDay(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const lessonTime = (e) =>
  new Date(e.start).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
const calendarRender = renderApp;
renderApp = function () {
  if (currentSection === 'calendar') {
    accountUI();
    if (account?.role !== 'tutor') {
      return navigate('dashboard');
    }
    renderCalendar();
    return;
  }
  calendarRender();
};
async function renderCalendar() {
  const request = ++calendarRequest;
  const owner = account?.id;
  const root = $('#mainBody');
  $('#breadcrumb').textContent = 'Przestrzeń / Kalendarz';
  root.innerHTML = '<p role="status">Wczytywanie kalendarza…</p>';
  try {
    const v = await api('/calendar');
    if (currentSection !== 'calendar' || request !== calendarRequest || account?.id !== owner) {
      return;
    }
    calendarEvents = v.events;
    paintCalendar();
  } catch (e) {
    if (currentSection === 'calendar' && request === calendarRequest) {
      root.innerHTML = `<p role="alert">${escapeHTML(e.message)}</p><button class="btn btn-outline" id="retryCalendar">Spróbuj ponownie</button>`;
      $('#retryCalendar').onclick = renderCalendar;
    }
  }
}
function paintCalendar() {
  const first = new Date(calendarMonth);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first);
  start.setDate(1 - offset);
  const today = localDay(new Date());
  const cells = Array.from({ length: 42 }, (_, i) => {
    const day = new Date(start);
    day.setDate(start.getDate() + i);
    const key = localDay(day);
    const events = calendarEvents.filter((e) => localDay(new Date(e.start)) === key);
    return `<div class="calendar-day ${day.getMonth() !== first.getMonth() ? 'outside' : ''} ${key === today ? 'today' : ''}"><button class="day-number" data-calendar-day="${key}" aria-label="Dodaj lekcję: ${day.toLocaleDateString('pl-PL')}">${day.getDate()}</button>${events.map((e) => `<button class="calendar-event" data-edit-lesson="${e.id}"><time>${lessonTime(e)}</time><span>${escapeHTML(e.title)}</span></button>`).join('')}</div>`;
  }).join('');
  const upcoming = calendarEvents.filter((e) => Date.parse(e.end) >= Date.now()).slice(0, 5);
  $('#mainBody').innerHTML =
    `<div class="headrow calendar-heading"><div><div class="eyebrow">Twój plan lekcji</div><h1>Kalendarz</h1></div><button class="btn btn-primary" id="addLesson">+ Nowa lekcja</button></div><div class="calendar-toolbar"><button class="btn btn-outline" id="prevMonth" aria-label="Poprzedni miesiąc">←</button><h2>${first.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' })}</h2><button class="btn btn-outline" id="nextMonth" aria-label="Następny miesiąc">→</button><button class="btn btn-quiet" id="todayMonth">Dzisiaj</button></div><p class="helper">Godziny lokalne · ${escapeHTML(Intl.DateTimeFormat().resolvedOptions().timeZone)}</p><div class="calendar-scroll"><div class="calendar-grid">${['Pon', 'Wt', 'Śr', 'Czw', 'Pt', 'Sob', 'Ndz'].map((d) => `<div class="calendar-weekday">${d}</div>`).join('')}${cells}</div></div><section class="upcoming"><h2>Najbliższe lekcje</h2>${upcoming.length ? upcoming.map((e) => `<article><button class="lesson-summary" data-edit-lesson="${e.id}"><time>${new Date(e.start).toLocaleDateString('pl-PL', { day: 'numeric', month: 'short' })} · ${lessonTime(e)}</time><strong>${escapeHTML(e.title)}</strong></button>${e.boardId ? `<button class="btn btn-outline btn-small" data-open-board="${e.boardId}">Otwórz tablicę ↗</button>` : ''}</article>`).join('') : '<p>Wybierz dzień i dodaj pierwszą lekcję.</p>'}</section>`;
  $('#prevMonth').onclick = () => {
    calendarMonth = new Date(first.getFullYear(), first.getMonth() - 1, 1);
    paintCalendar();
  };
  $('#nextMonth').onclick = () => {
    calendarMonth = new Date(first.getFullYear(), first.getMonth() + 1, 1);
    paintCalendar();
  };
  $('#todayMonth').onclick = () => {
    calendarMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
    paintCalendar();
  };
  $('#addLesson').onclick = () => lessonForm();
  $$('[data-calendar-day]').forEach(
    (b) => (b.onclick = () => lessonForm(null, b.dataset.calendarDay))
  );
  $$('[data-edit-lesson]').forEach(
    (b) =>
      (b.onclick = () => lessonForm(calendarEvents.find((e) => e.id === b.dataset.editLesson)))
  );
}
function lessonForm(event, day) {
  const initial = new Date();
  initial.setHours(initial.getHours() + 1, 0, 0, 0);
  const start = event ? new Date(event.start) : day ? new Date(day + 'T16:00') : initial;
  const end = event ? new Date(event.end) : new Date(+start + 3600000);
  modal(
    `<span class="small-label">KALENDARZ</span><h2>${event ? 'Edytuj lekcję' : 'Nowa lekcja'}</h2><form id="lessonForm"><label for="lessonTitle">Uczeń / temat</label><input id="lessonTitle" name="title" required maxlength="100" placeholder="np. Ania · matematyka" value="${escapeHTML(event?.title || '')}"/><div class="lesson-dates"><div><label for="lessonStart">Od</label><input id="lessonStart" name="start" type="datetime-local" required value="${localTime(start)}"/></div><div><label for="lessonEnd">Do</label><input id="lessonEnd" name="end" type="datetime-local" required value="${localTime(end)}"/></div></div><label for="lessonBoard">Tablica (opcjonalnie)</label><select id="lessonBoard" name="boardId"><option value="">Bez tablicy</option>${Object.values(
      state.boards
    )
      .filter((b) => !b.temporary)
      .map(
        (b) =>
          `<option value="${b.id}" ${event?.boardId === b.id ? 'selected' : ''}>${escapeHTML(b.name)}</option>`
      )
      .join(
        ''
      )}</select><p class="form-error" id="lessonError" role="alert"></p><div class="modal-actions"><button type="button" class="btn btn-outline" data-action="close-modal">Anuluj</button><button class="btn btn-primary" type="submit">Zapisz lekcję</button></div>${event ? '<button type="button" class="btn btn-quiet danger" id="deleteLesson">Usuń lekcję</button>' : ''}</form>`
  );
  $('#lessonTitle').focus();
  $('#lessonForm').onsubmit = async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const v = Object.fromEntries(new FormData(form));
    const button = form.querySelector('[type=submit]');
    button.disabled = true;
    try {
      await api('/calendar', {
        ...v,
        id: event?.id,
        start: new Date(v.start).toISOString(),
        end: new Date(v.end).toISOString(),
      });
      closeModal();
      renderCalendar();
      notify('Lekcja zapisana.');
    } catch (err) {
      $('#lessonError').textContent = err.message;
      button.disabled = false;
    }
  };
  if (event) {
    $('#deleteLesson').onclick = () => {
      modal(
        `<h2>Usunąć lekcję?</h2><p>${escapeHTML(event.title)}</p><p class="form-error" id="deleteError" role="alert"></p><div class="modal-actions"><button class="btn btn-outline" id="cancelDelete">Wróć</button><button class="btn btn-primary" id="confirmDelete">Usuń lekcję</button></div>`
      );
      $('#cancelDelete').onclick = () => lessonForm(event);
      $('#confirmDelete').onclick = async () => {
        const b = $('#confirmDelete');
        b.disabled = true;
        try {
          await api('/calendar', { action: 'delete', id: event.id });
          closeModal();
          renderCalendar();
        } catch (e) {
          $('#deleteError').textContent = e.message;
          b.disabled = false;
        }
      };
    };
  }
}
