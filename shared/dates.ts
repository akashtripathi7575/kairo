// Small local-time date helpers shared by main and renderer.
import type { ISODate, HHMM } from './types';

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function todayISO(now: Date = new Date()): ISODate {
  return toISODate(now);
}

export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: ISODate, days: number): ISODate {
  const d = parseISODate(s);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function toHHMM(d: Date): HHMM {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** First day of the week containing `s`. weekStartsOn: 0 = Sunday, 1 = Monday. */
export function startOfWeek(s: ISODate, weekStartsOn: 0 | 1): ISODate {
  const d = parseISODate(s);
  const diff = (d.getDay() - weekStartsOn + 7) % 7;
  d.setDate(d.getDate() - diff);
  return toISODate(d);
}

/** Combine a local date and HH:MM into a Date. */
export function atTime(date: ISODate, time: HHMM): Date {
  const d = parseISODate(date);
  const [h, m] = time.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

/** Days between two ISO dates (b - a). */
export function diffDays(a: ISODate, b: ISODate): number {
  const ms = parseISODate(b).getTime() - parseISODate(a).getTime();
  return Math.round(ms / 86_400_000);
}
