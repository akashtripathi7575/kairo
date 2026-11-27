import type { Alarm } from '@shared/types';

/** Next time this alarm will ring after `now`, or null when disabled. */
export function nextRing(alarm: Alarm, now: Date): Date | null {
  if (!alarm.enabled) return null;
  const [h, m] = alarm.time.split(':').map(Number);
  for (let i = 0; i < 8; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() + i);
    d.setHours(h, m, 0, 0);
    if (d.getTime() <= now.getTime()) continue;
    if (alarm.days.length && !alarm.days.includes(d.getDay())) continue;
    return d;
  }
  return null;
}

export function untilLabel(target: Date, now: Date): string {
  const mins = Math.max(0, Math.round((target.getTime() - now.getTime()) / 60000));
  if (mins < 1) return 'in less than a minute';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (!h) return `in ${m} min`;
  if (h < 24) return m ? `in ${h} h ${m} min` : `in ${h} h`;
  const d = Math.floor(h / 24);
  return `in ${d} ${d === 1 ? 'day' : 'days'}`;
}
