import { config } from './config.js';

const DAY_MS = 86_400_000;
const offsetMs = () => config.tzOffsetMinutes * 60_000;

/** "YYYY-MM-DD" of a moment in the user's local timezone. */
export function dayKey(date = new Date()) {
  return new Date(date.getTime() + offsetMs()).toISOString().slice(0, 10);
}

/** UTC start/end Date of a local day key. */
export function dayRange(key) {
  const start = new Date(Date.parse(`${key}T00:00:00Z`) - offsetMs());
  return { start, end: new Date(start.getTime() + DAY_MS - 1000) };
}

export function shiftKey(key, days) {
  return new Date(Date.parse(`${key}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Last n day keys ending at `endKey`, oldest first. */
export function lastDays(n, endKey = dayKey()) {
  return Array.from({ length: n }, (_, i) => shiftKey(endKey, i - (n - 1)));
}

export function weekdayShort(key) {
  return new Date(`${key}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
}
