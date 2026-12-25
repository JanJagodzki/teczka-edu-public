// Tutor-owned appointments; persisted with the existing SQLite application state.
module.exports = function ({ db, save, fail, token }) {
  return function calendar(user, method, value) {
    if (!user) {
      fail(401, 'Zaloguj się, aby otworzyć kalendarz.');
    }
    if (user.role !== 'tutor') {
      fail(403, 'Kalendarz jest dostępny dla korepetytorów.');
    }
    const events = user.calendar || [];
    if (method === 'GET') {
      return { events };
    }
    if (value.action === 'delete') {
      if (!events.some((e) => e.id === value.id)) {
        fail(404, 'Nie znaleziono lekcji.');
      }
      user.calendar = events.filter((e) => e.id !== value.id);
      save();
      return { ok: true };
    }
    const title = typeof value.title === 'string' ? value.title.trim() : '';
    const start = Date.parse(value.start);
    const end = Date.parse(value.end);
    if (
      !title ||
      title.length > 100 ||
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      end <= start ||
      end - start > 12 * 3600000
    ) {
      fail(400, 'Podaj tytuł i poprawny termin lekcji (maksymalnie 12 godzin).');
    }
    if (value.id && !events.some((e) => e.id === value.id)) {
      fail(404, 'Nie znaleziono lekcji.');
    }
    if (!value.id && events.length >= 2000) {
      fail(400, 'Kalendarz jest pełny. Usuń stare lekcje.');
    }
    if (
      events.some(
        (e) => e.id !== value.id && start < Date.parse(e.end) && end > Date.parse(e.start)
      )
    ) {
      fail(409, 'Ten termin nakłada się na inną lekcję.');
    }
    const boardId = value.boardId || '';
    if (boardId && db.boards[boardId]?.owner !== user.id) {
      fail(400, 'Wybierz swoją tablicę.');
    }
    const event = {
      id: value.id || token(),
      title,
      start: new Date(start).toISOString(),
      end: new Date(end).toISOString(),
      boardId,
    };
    user.calendar = [...events.filter((e) => e.id !== event.id), event].sort((a, b) =>
      a.start.localeCompare(b.start)
    );
    save();
    return { event };
  };
};
