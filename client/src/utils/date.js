/** Local calendar date helpers (YYYY-MM-DD), matching the backend's date rules. */

export function toLocalDateISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function shiftDateISO(dateISO, days) {
  const date = new Date(`${dateISO}T12:00:00`);
  date.setDate(date.getDate() + days);
  return toLocalDateISO(date);
}

export function formatDisplayDate(dateISO) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(`${dateISO}T12:00:00`));
}

export function formatShortDay(dateISO) {
  return new Intl.DateTimeFormat(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(new Date(`${dateISO}T12:00:00`));
}

export function formatWeekday(dateISO) {
  return new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(
    new Date(`${dateISO}T12:00:00`),
  );
}
