// Timer engine: Pomodoro, countdown, alarms, calendar reminders and snoozes.
// Runs in the main process, so it keeps working while the window is minimized or hidden.
import type { Store } from './db';
import type {
  AlertEvent,
  CountdownState,
  PomodoroPhase,
  PomodoroState,
  TimerState,
} from '../shared/types';
import { atTime, toHHMM, todayISO } from '../shared/dates';

export interface SchedulerHooks {
  emitState(state: TimerState): void;
  alert(a: Omit<AlertEvent, 'id' | 'at'>): AlertEvent;
  focusLogged(): void;
  entriesChanged(): void;
  alarmsChanged(): void;
}

interface Snooze {
  at: number;
  alert: Omit<AlertEvent, 'id' | 'at'>;
}

const MINUTE = 60_000;
const DAY = 86_400_000;

export function formatClock(hhmm: string, h24: boolean) {
  const [h, m] = hhmm.split(':').map(Number);
  if (h24) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${suffix}`;
}

function formatDuration(ms: number) {
  const total = Math.round(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const parts: string[] = [];
  if (h) parts.push(`${h} h`);
  if (m) parts.push(`${m} min`);
  if (s && !h) parts.push(`${s} s`);
  return parts.join(' ') || '0 s';
}

export class Scheduler {
  state: TimerState;
  private snoozes: Snooze[] = [];
  private lastCheckedMinute: number;
  private timer: NodeJS.Timeout;
  private tickCount = 0;

  constructor(
    private store: Store,
    private hooks: SchedulerHooks,
  ) {
    this.state = this.restore();
    this.lastCheckedMinute = Math.floor(Date.now() / MINUTE) * MINUTE - MINUTE;
    this.timer = setInterval(() => this.tick(), 250);
  }

  dispose() {
    clearInterval(this.timer);
    this.persist();
  }

  private durationFor(phase: PomodoroPhase) {
    const s = this.store.getSettings();
    const min = phase === 'focus' ? s.focusMin : phase === 'short' ? s.shortBreakMin : s.longBreakMin;
    return Math.max(1, min) * MINUTE;
  }

  private freshPomodoro(phase: PomodoroPhase = 'focus', round = 0, taskId: string | null = null): PomodoroState {
    const d = this.durationFor(phase);
    return { phase, status: 'idle', endsAt: null, remainingMs: d, durationMs: d, round, taskId, startedAt: null };
  }

  private freshCountdown(durationMs = 5 * MINUTE, label = ''): CountdownState {
    return { status: 'idle', endsAt: null, remainingMs: durationMs, durationMs, label };
  }

  private restore(): TimerState {
    const saved = this.store.getKV<TimerState | null>('timers', null);
    const now = Date.now();
    let pomodoro = this.freshPomodoro();
    let countdown = this.freshCountdown();
    if (saved?.pomodoro) {
      const p = saved.pomodoro;
      if (p.status === 'running' && p.endsAt && p.endsAt > now) pomodoro = p;
      else if (p.status === 'paused') pomodoro = p;
      else pomodoro = this.freshPomodoro(p.phase, p.round, p.taskId);
    }
    if (saved?.countdown) {
      const c = saved.countdown;
      if ((c.status === 'running' && c.endsAt && c.endsAt > now) || c.status === 'paused') countdown = c;
      else countdown = this.freshCountdown(c.durationMs || 5 * MINUTE, c.label);
    }
    return { pomodoro, countdown };
  }

  private persist() {
    this.store.setKV('timers', this.state);
  }

  private commit() {
    this.persist();
    this.hooks.emitState(this.snapshot());
  }

  snapshot(): TimerState {
    return JSON.parse(JSON.stringify(this.state));
  }

  /** Durations changed in settings: refresh an idle Pomodoro. */
  settingsChanged() {
    const p = this.state.pomodoro;
    if (p.status === 'idle') {
      this.state.pomodoro = this.freshPomodoro(p.phase, p.round, p.taskId);
      this.commit();
    }
  }

  // ---------------- Pomodoro ----------------
  pomodoroStart(opts: { phase?: PomodoroPhase; taskId?: string | null } = {}) {
    const p = this.state.pomodoro;
    if (opts.taskId !== undefined) p.taskId = opts.taskId;
    if (p.status === 'running') {
      this.commit();
      return this.snapshot();
    }
    if (p.status === 'paused' && !opts.phase) return this.pomodoroResume();
    if (opts.phase && opts.phase !== p.phase) {
      this.state.pomodoro = this.freshPomodoro(opts.phase, p.round, p.taskId);
    } else if (p.status !== 'idle') {
      this.state.pomodoro = this.freshPomodoro(p.phase, p.round, p.taskId);
    }
    const q = this.state.pomodoro;
    const now = Date.now();
    q.status = 'running';
    q.endsAt = now + q.remainingMs;
    q.startedAt = now - (q.durationMs - q.remainingMs);
    this.commit();
    return this.snapshot();
  }

  pomodoroPause() {
    const p = this.state.pomodoro;
    if (p.status === 'running' && p.endsAt) {
      p.remainingMs = Math.max(0, p.endsAt - Date.now());
      p.endsAt = null;
      p.status = 'paused';
      this.commit();
    }
    return this.snapshot();
  }

  pomodoroResume() {
    const p = this.state.pomodoro;
    if (p.status === 'paused') {
      p.status = 'running';
      p.endsAt = Date.now() + p.remainingMs;
      this.commit();
    }
    return this.snapshot();
  }

  pomodoroReset() {
    const p = this.state.pomodoro;
    this.state.pomodoro = this.freshPomodoro(p.phase, p.round, p.taskId);
    this.commit();
    return this.snapshot();
  }

  pomodoroSetPhase(phase: PomodoroPhase) {
    const p = this.state.pomodoro;
    const round = phase === 'focus' && p.phase === 'long' ? 0 : p.round;
    this.state.pomodoro = this.freshPomodoro(phase, round, p.taskId);
    this.commit();
    return this.snapshot();
  }

  pomodoroSetTask(taskId: string | null) {
    this.state.pomodoro.taskId = taskId;
    this.commit();
    return this.snapshot();
  }

  /** Skip to the next phase without counting the current one. */
  pomodoroSkip() {
    const p = this.state.pomodoro;
    const s = this.store.getSettings();
    let next: PomodoroPhase;
    let round = p.round;
    if (p.phase === 'focus') {
      next = p.round + 1 >= s.longBreakEvery ? 'long' : 'short';
    } else {
      next = 'focus';
      if (p.phase === 'long') round = 0;
    }
    this.state.pomodoro = this.freshPomodoro(next, round, p.taskId);
    this.commit();
    return this.snapshot();
  }

  private completePomodoro(now: number) {
    const p = this.state.pomodoro;
    const s = this.store.getSettings();
    let next: PomodoroPhase;
    let round = p.round;
    let autoStart: boolean;
    if (p.phase === 'focus') {
      this.store.logFocus(p.startedAt ?? now - p.durationMs, now, p.taskId);
      this.hooks.focusLogged();
      round = p.round + 1;
      next = round >= s.longBreakEvery ? 'long' : 'short';
      autoStart = s.autoStartBreaks;
      this.hooks.alert({
        kind: 'pomodoro',
        title: 'Focus session complete',
        body:
          next === 'long'
            ? `Great work. Take a ${s.longBreakMin}-minute long break.`
            : `Nice work. Take a ${s.shortBreakMin}-minute break.`,
        ringing: false,
        nextPhase: next,
      });
    } else {
      if (p.phase === 'long') round = 0;
      next = 'focus';
      autoStart = s.autoStartFocus;
      this.hooks.alert({
        kind: 'pomodoro',
        title: 'Break is over',
        body: `Ready for the next ${s.focusMin}-minute focus session?`,
        ringing: false,
        nextPhase: 'focus',
      });
    }
    const fresh = this.freshPomodoro(next, round, p.taskId);
    if (autoStart) {
      fresh.status = 'running';
      fresh.endsAt = now + fresh.durationMs;
      fresh.startedAt = now;
    }
    this.state.pomodoro = fresh;
    this.commit();
  }

  // ---------------- Countdown ----------------
  countdownStart(durationMs: number, label = '') {
    const d = Math.max(1000, Math.round(durationMs));
    const now = Date.now();
    this.state.countdown = { status: 'running', endsAt: now + d, remainingMs: d, durationMs: d, label };
    this.commit();
    return this.snapshot();
  }

  countdownPause() {
    const c = this.state.countdown;
    if (c.status === 'running' && c.endsAt) {
      c.remainingMs = Math.max(0, c.endsAt - Date.now());
      c.endsAt = null;
      c.status = 'paused';
      this.commit();
    }
    return this.snapshot();
  }

  countdownResume() {
    const c = this.state.countdown;
    if (c.status === 'paused') {
      c.status = 'running';
      c.endsAt = Date.now() + c.remainingMs;
      this.commit();
    }
    return this.snapshot();
  }

  countdownReset() {
    const c = this.state.countdown;
    this.state.countdown = this.freshCountdown(c.durationMs, c.label);
    this.commit();
    return this.snapshot();
  }

  countdownAdd(ms: number) {
    const c = this.state.countdown;
    if (c.status === 'running' && c.endsAt) {
      c.endsAt += ms;
      c.durationMs += ms;
    } else if (c.status === 'paused') {
      c.remainingMs += ms;
      c.durationMs += ms;
    } else {
      return this.countdownStart(ms, c.label);
    }
    this.commit();
    return this.snapshot();
  }

  private completeCountdown() {
    const c = this.state.countdown;
    this.hooks.alert({
      kind: 'countdown',
      title: c.label ? c.label : 'Timer finished',
      body: `${formatDuration(c.durationMs)} timer is done.`,
      ringing: true,
    });
    this.state.countdown = { ...c, status: 'finished', endsAt: null, remainingMs: 0 };
    this.commit();
  }

  // ---------------- Snooze ----------------
  snooze(alert: AlertEvent, minutes: number) {
    this.snoozes.push({
      at: Date.now() + minutes * MINUTE,
      alert: {
        kind: alert.kind,
        title: alert.title,
        body: alert.body,
        ringing: alert.ringing,
        refId: alert.refId,
      },
    });
  }

  // ---------------- Tick ----------------
  tick() {
    const now = Date.now();
    const { pomodoro, countdown } = this.state;
    if (pomodoro.status === 'running' && pomodoro.endsAt && now >= pomodoro.endsAt) this.completePomodoro(now);
    if (countdown.status === 'running' && countdown.endsAt && now >= countdown.endsAt) this.completeCountdown();

    if (this.snoozes.length) {
      const due = this.snoozes.filter((s) => s.at <= now);
      this.snoozes = this.snoozes.filter((s) => s.at > now);
      for (const s of due) this.hooks.alert(s.alert);
    }

    this.tickCount += 1;
    if (this.tickCount % 2 === 0) this.checkReminders(now);
    this.checkAlarms(now);
  }

  private checkAlarms(now: number) {
    const minute = Math.floor(now / MINUTE) * MINUTE;
    if (minute <= this.lastCheckedMinute) return;
    // Catch up on minutes missed while the system was busy or briefly asleep (up to 10).
    const from = Math.max(this.lastCheckedMinute + MINUTE, minute - 10 * MINUTE);
    this.lastCheckedMinute = minute;
    const alarms = this.store.listAlarms().filter((a) => a.enabled);
    if (!alarms.length) return;
    const h24 = this.store.getSettings().clock24h;
    let changed = false;
    for (let t = from; t <= minute; t += MINUTE) {
      const d = new Date(t);
      const hhmm = toHHMM(d);
      const key = `${todayISO(d)}T${hhmm}`;
      for (const a of alarms) {
        if (a.time !== hhmm || a.lastFired === key) continue;
        if (a.days.length && !a.days.includes(d.getDay())) continue;
        const once = a.days.length === 0;
        this.store.markAlarmFired(a.id, key, once);
        a.lastFired = key;
        changed = true;
        this.hooks.alert({
          kind: 'alarm',
          title: a.label || 'Alarm',
          body: `It's ${formatClock(a.time, h24)}.`,
          ringing: true,
          refId: a.id,
        });
      }
    }
    if (changed) this.hooks.alarmsChanged();
  }

  private checkReminders(now: number) {
    const pending = this.store.pendingReminders();
    if (!pending.length) return;
    const h24 = this.store.getSettings().clock24h;
    let changed = false;
    for (const e of pending) {
      const at = atTime(e.date, e.time!).getTime();
      if (now < at) continue;
      this.store.markEntryFired(e.id);
      changed = true;
      if (now - at > DAY) continue; // too old to be useful; mark silently
      const late = now - at > 2 * MINUTE;
      this.hooks.alert({
        kind: 'reminder',
        title: late ? `Missed reminder · ${formatClock(e.time!, h24)}` : 'Reminder',
        body: e.text,
        ringing: false,
        refId: e.id,
      });
    }
    if (changed) this.hooks.entriesChanged();
  }
}
