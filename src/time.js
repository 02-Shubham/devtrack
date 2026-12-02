// Every user has their own timezone offset in minutes (IST = 330).
const DAY_MS = 86_400_000;
export const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** Local date key, minutes since local midnight, and weekday (0 = Sun). */
export function local(tz, date = new Date()) {
  const d = new Date(date.getTime() + tz * 60_000);
  return {
    key: d.toISOString().slice(0, 10),
    minutes: d.getUTCHours() * 60 + d.getUTCMinutes(),
    weekday: d.getUTCDay(),
  };
}

export function dayRange(key, tz) {
  const start = Date.parse(`${key}T00:00:00Z`) - tz * 60_000;
  return { start: new Date(start), end: new Date(start + DAY_MS - 1000) };
}

export function shiftKey(key, days) {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** n day keys ending at endKey, oldest first. */
export function lastDays(n, endKey) {
  return Array.from({ length: n }, (_, i) => shiftKey(endKey, i - (n - 1)));
}

export function weekdayShort(key) {
  const w = new Date(`${key}T00:00:00Z`).getUTCDay();
  return DAYS[w][0].toUpperCase() + DAYS[w].slice(1);
}

/** "17:00", "17", "5pm", "5:30pm", "9.30" -> minutes since midnight, or null. */
export function parseTime(s) {
  const m = String(s).trim().toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?$/);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3]) {
    if (h < 1 || h > 12) return null;
    if (m[3] === 'pm' && h !== 12) h += 12;
    if (m[3] === 'am' && h === 12) h = 0;
  }
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

export function fmtTime(min) {
  const h = Math.floor(min / 60), m = min % 60;
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}

/** "+5:30", "5:30", "-4", "+0" -> minutes, or null. */
export function parseOffset(s) {
  const m = String(s).trim().replace(/^utc/i, '').match(/^([+-])?(\d{1,2})(?::?(\d{2}))?$/);
  if (!m) return null;
  const v = (Number(m[2]) * 60 + Number(m[3] ?? 0)) * (m[1] === '-' ? -1 : 1);
  return Math.abs(v) <= 14 * 60 ? v : null;
}

export function fmtOffset(tz) {
  const sign = tz < 0 ? '-' : '+';
  const a = Math.abs(tz);
  return `UTC${sign}${Math.floor(a / 60)}:${String(a % 60).padStart(2, '0')}`;
}
