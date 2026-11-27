// Types shared between the Electron main process and the renderer.

/** Local calendar date, `YYYY-MM-DD`. */
export type ISODate = string;
/** Local wall-clock time, `HH:MM` (24h). */
export type HHMM = string;

export interface Task {
  id: string;
  title: string;
  notes: string;
  due: ISODate | null;
  urgent: boolean;
  important: boolean;
  done: boolean;
  doneAt: string | null;
  goalId: string | null;
  /** Date the task was pinned to "Today". Carries forward until done. */
  plannedFor: ISODate | null;
  sort: number;
  createdAt: string;
  updatedAt: string;
}
export type TaskInput = Partial<Omit<Task, 'id' | 'createdAt' | 'updatedAt'>> & { title: string };
export type TaskPatch = Partial<Omit<Task, 'id' | 'createdAt' | 'updatedAt'>>;

export interface Goal {
  id: string;
  /** First day of the week this goal belongs to. */
  weekStart: ISODate;
  title: string;
  done: boolean;
  sort: number;
  createdAt: string;
  updatedAt: string;
}
export type GoalInput = { weekStart: ISODate; title: string };
export type GoalPatch = Partial<Pick<Goal, 'title' | 'done' | 'sort' | 'weekStart'>>;

/** A note or reminder attached to a calendar date. */
export interface CalendarEntry {
  id: string;
  date: ISODate;
  text: string;
  /** When set, a reminder notification fires at this time on `date`. */
  time: HHMM | null;
  firedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export type EntryInput = { date: ISODate; text: string; time?: HHMM | null };
export type EntryPatch = Partial<Pick<CalendarEntry, 'date' | 'text' | 'time'>>;

export interface Note {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}
export type NotePatch = Partial<Pick<Note, 'title' | 'body' | 'pinned'>>;

export interface JournalEntry {
  date: ISODate;
  body: string;
  updatedAt: string;
}
export interface JournalSummary {
  date: ISODate;
  snippet: string;
  words: number;
  updatedAt: string;
}

export interface Alarm {
  id: string;
  time: HHMM;
  label: string;
  /** Repeat days, 0 = Sunday … 6 = Saturday. Empty = rings once. */
  days: number[];
  enabled: boolean;
  lastFired: string | null;
  createdAt: string;
}
export type AlarmInput = { time: HHMM; label?: string; days?: number[] };
export type AlarmPatch = Partial<Pick<Alarm, 'time' | 'label' | 'days' | 'enabled'>>;

export interface City {
  id: string;
  tz: string;
  label: string;
  sort: number;
}

export type ThemeName = 'light' | 'dark' | 'sage' | 'slate' | 'sand' | 'system';

export interface Settings {
  theme: ThemeName;
  clock24h: boolean;
  weekStartsOn: 0 | 1;
  focusMin: number;
  shortBreakMin: number;
  longBreakMin: number;
  longBreakEvery: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  sound: boolean;
  volume: number;
  closeToTray: boolean;
  launchAtLogin: boolean;
  /** Sidebar shown as a slim icon rail instead of icons + labels. */
  sidebarCollapsed: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'light',
  clock24h: false,
  weekStartsOn: 1,
  focusMin: 25,
  shortBreakMin: 5,
  longBreakMin: 15,
  longBreakEvery: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
  sound: true,
  volume: 0.7,
  closeToTray: true,
  launchAtLogin: false,
  sidebarCollapsed: false,
};

export type TimerStatus = 'idle' | 'running' | 'paused';
export type PomodoroPhase = 'focus' | 'short' | 'long';

export interface PomodoroState {
  phase: PomodoroPhase;
  status: TimerStatus;
  /** Epoch ms when the running phase ends. */
  endsAt: number | null;
  /** Remaining ms when paused/idle. */
  remainingMs: number;
  durationMs: number;
  /** Focus sessions completed in the current cycle (resets after a long break). */
  round: number;
  taskId: string | null;
  startedAt: number | null;
}

export interface CountdownState {
  status: TimerStatus | 'finished';
  endsAt: number | null;
  remainingMs: number;
  durationMs: number;
  label: string;
}

export interface TimerState {
  pomodoro: PomodoroState;
  countdown: CountdownState;
}

export interface FocusStats {
  sessions: number;
  minutes: number;
}

export type AlertKind = 'pomodoro' | 'countdown' | 'alarm' | 'reminder' | 'info';

export interface AlertEvent {
  id: string;
  kind: AlertKind;
  title: string;
  body: string;
  at: number;
  /** Alarms keep ringing until dismissed or snoozed. */
  ringing: boolean;
  /** Pomodoro alerts offer to start the next phase. */
  nextPhase?: PomodoroPhase;
  refId?: string;
}

export interface Bootstrap {
  tasks: Task[];
  goals: Goal[];
  entries: CalendarEntry[];
  notes: Note[];
  journal: JournalSummary[];
  alarms: Alarm[];
  cities: City[];
  settings: Settings;
  timers: TimerState;
  focusToday: FocusStats;
  dataDir: string;
  version: string;
  pendingAlerts: AlertEvent[];
}

export interface ThemeChrome {
  bg: string;
  fg: string;
}
