import type { ISODate, Task } from '@shared/types';
import { addDays, diffDays, parseISODate } from '@shared/dates';

const pad = (n: number) => String(n).padStart(2, '0');

export function formatTime(d: Date, h24: boolean, seconds = false): string {
  const h = d.getHours();
  const m = pad(d.getMinutes());
  const s = seconds ? `:${pad(d.getSeconds())}` : '';
  if (h24) return `${pad(h)}:${m}${s}`;
  return `${h % 12 || 12}:${m}${s} ${h >= 12 ? 'PM' : 'AM'}`;
}

export function formatHHMM(hhmm: string, h24: boolean): string {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return formatTime(d, h24);
}

const longFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const longYearFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const dayMonthFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const weekdayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long' });
const monthYearFmt = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' });

export const formatDateLong = (iso: ISODate, withYear = false) =>
  (withYear ? longYearFmt : longFmt).format(parseISODate(iso));
export const formatDateShort = (iso: ISODate) => shortFmt.format(parseISODate(iso));
export const formatDayMonth = (iso: ISODate) => dayMonthFmt.format(parseISODate(iso));
export const formatMonthYear = (d: Date) => monthYearFmt.format(d);

export function relativeDay(iso: ISODate, today: ISODate): string {
  const diff = diffDays(today, iso);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff === -1) return 'Yesterday';
  if (diff > 1 && diff < 7) return weekdayFmt.format(parseISODate(iso));
  return formatDateShort(iso);
}

export function dueLabel(task: Task, today: ISODate): { text: string; tone: 'overdue' | 'today' | 'soon' | 'later' } | null {
  if (!task.due) return null;
  const diff = diffDays(today, task.due);
  if (!task.done && diff < 0) return { text: `Overdue · ${formatDayMonth(task.due)}`, tone: 'overdue' };
  if (diff === 0) return { text: 'Due today', tone: 'today' };
  if (diff === 1) return { text: 'Tomorrow', tone: 'soon' };
  if (diff > 1 && diff < 7) return { text: weekdayFmt.format(parseISODate(task.due)), tone: 'soon' };
  return { text: formatDayMonth(task.due), tone: 'later' };
}

/** "Nov 23 – 29" / "23–29 Nov" depending on locale. */
export function weekRangeLabel(weekStart: ISODate): string {
  const a = parseISODate(weekStart);
  const b = parseISODate(addDays(weekStart, 6));
  const fmt = dayMonthFmt as Intl.DateTimeFormat & { formatRange?: (x: Date, y: Date) => string };
  if (fmt.formatRange) return fmt.formatRange(a, b);
  return `${dayMonthFmt.format(a)} – ${dayMonthFmt.format(b)}`;
}

/** mm:ss, or h:mm:ss when an hour or longer. */
export function formatMs(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function plural(n: number, one: string, many = one + 's') {
  return `${n} ${n === 1 ? one : many}`;
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export function repeatLabel(days: number[]): string {
  if (!days.length) return 'Once';
  const set = [...new Set(days)].sort();
  if (set.length === 7) return 'Every day';
  if (set.length === 5 && [1, 2, 3, 4, 5].every((d) => set.includes(d))) return 'Weekdays';
  if (set.length === 2 && set.includes(0) && set.includes(6)) return 'Weekends';
  return set.map((d) => DAY_NAMES[d]).join(', ');
}
