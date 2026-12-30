/**
 * Date helpers use LOCAL calendar dates (YYYY-MM-DD), not UTC timestamps.
 * That way "today" on your phone matches "today" in the database.
 */

export function toLocalDateISO(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isValidDateISO(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  // Parse at local noon to avoid daylight-saving transitions at midnight.
  const parsed = new Date(`${value}T12:00:00`);
  return !Number.isNaN(parsed.getTime()) && toLocalDateISO(parsed) === value;
}

export function shiftDateISO(dateISO, days) {
  const date = new Date(`${dateISO}T12:00:00`);
  date.setDate(date.getDate() + days);
  return toLocalDateISO(date);
}

export function nowTimestamp() {
  return new Date().toISOString();
}
