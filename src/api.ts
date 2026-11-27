// Typed wrapper around the preload bridge.
import type {
  AlarmInput,
  AlarmPatch,
  AlertEvent,
  Alarm,
  Bootstrap,
  CalendarEntry,
  City,
  EntryInput,
  EntryPatch,
  FocusStats,
  Goal,
  GoalInput,
  GoalPatch,
  JournalEntry,
  JournalSummary,
  Note,
  NotePatch,
  PomodoroPhase,
  Settings,
  Task,
  TaskInput,
  TaskPatch,
  ThemeChrome,
  TimerState,
} from '@shared/types';
import type { EventChannel, InvokeChannel } from '@shared/ipc';

declare global {
  interface Window {
    kairo: {
      invoke(channel: InvokeChannel, ...args: unknown[]): Promise<any>;
      on(channel: EventChannel, cb: (payload: any) => void): () => void;
      platform: string;
    };
  }
}

const call = <T>(channel: InvokeChannel, ...args: unknown[]): Promise<T> => window.kairo.invoke(channel, ...args);

export const api = {
  bootstrap: () => call<Bootstrap>('app:bootstrap'),
  openDataFolder: () => call<string>('app:openDataFolder'),
  exportBackup: () => call<string | null>('app:exportBackup'),
  setChrome: (c: ThemeChrome) => call<void>('app:setChrome', c),
  testAlert: () => call<AlertEvent>('app:testAlert'),

  createTask: (input: TaskInput) => call<Task>('tasks:create', input),
  updateTask: (id: string, patch: TaskPatch) => call<Task | null>('tasks:update', id, patch),
  removeTask: (id: string) => call<void>('tasks:remove', id),

  createGoal: (input: GoalInput) => call<Goal>('goals:create', input),
  updateGoal: (id: string, patch: GoalPatch) => call<Goal | null>('goals:update', id, patch),
  removeGoal: (id: string) => call<Task[]>('goals:remove', id),

  createEntry: (input: EntryInput) => call<CalendarEntry>('entries:create', input),
  updateEntry: (id: string, patch: EntryPatch) => call<CalendarEntry | null>('entries:update', id, patch),
  removeEntry: (id: string) => call<void>('entries:remove', id),

  createNote: (patch?: NotePatch) => call<Note>('notes:create', patch ?? {}),
  updateNote: (id: string, patch: NotePatch) => call<Note | null>('notes:update', id, patch),
  removeNote: (id: string) => call<void>('notes:remove', id),

  getJournal: (date: string) => call<JournalEntry | null>('journal:get', date),
  saveJournal: (date: string, body: string) => call<JournalSummary | null>('journal:save', date, body),
  listJournal: (query?: string) => call<JournalSummary[]>('journal:list', query ?? ''),

  createAlarm: (input: AlarmInput) => call<Alarm>('alarms:create', input),
  updateAlarm: (id: string, patch: AlarmPatch) => call<Alarm | null>('alarms:update', id, patch),
  removeAlarm: (id: string) => call<void>('alarms:remove', id),

  setCities: (cities: Array<Pick<City, 'tz' | 'label'> & { id?: string }>) => call<City[]>('cities:set', cities),

  updateSettings: (patch: Partial<Settings>) => call<Settings>('settings:update', patch),
  focusToday: () => call<FocusStats>('focus:today'),

  pomodoro: {
    start: (opts?: { phase?: PomodoroPhase; taskId?: string | null }) => call<TimerState>('pomodoro:start', opts),
    pause: () => call<TimerState>('pomodoro:pause'),
    resume: () => call<TimerState>('pomodoro:resume'),
    reset: () => call<TimerState>('pomodoro:reset'),
    skip: () => call<TimerState>('pomodoro:skip'),
    setPhase: (phase: PomodoroPhase) => call<TimerState>('pomodoro:setPhase', phase),
    setTask: (taskId: string | null) => call<TimerState>('pomodoro:setTask', taskId),
  },
  countdown: {
    start: (ms: number, label?: string) => call<TimerState>('countdown:start', ms, label),
    pause: () => call<TimerState>('countdown:pause'),
    resume: () => call<TimerState>('countdown:resume'),
    reset: () => call<TimerState>('countdown:reset'),
    add: (ms: number) => call<TimerState>('countdown:add', ms),
  },

  dismissAlert: (id: string) => call<void>('alerts:dismiss', id),
  snoozeAlert: (id: string, minutes: number, alert: AlertEvent) => call<void>('alerts:snooze', id, minutes, alert),
  alertPlayed: (id: string, info: { ok: boolean; detail?: string }) => call<void>('alerts:played', id, info),

  on: (channel: EventChannel, cb: (payload: any) => void) => window.kairo.on(channel, cb),
};
