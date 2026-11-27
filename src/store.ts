// App state. The main process owns the data; this store mirrors it so every view stays in sync.
import { create } from 'zustand';
import { api } from './api';
import type {
  Alarm,
  AlarmInput,
  AlarmPatch,
  AlertEvent,
  CalendarEntry,
  City,
  EntryInput,
  EntryPatch,
  FocusStats,
  Goal,
  GoalPatch,
  ISODate,
  JournalSummary,
  Note,
  NotePatch,
  Settings,
  Task,
  TaskInput,
  TaskPatch,
  TimerState,
} from '@shared/types';
import { DEFAULT_SETTINGS } from '@shared/types';
import { todayISO } from '@shared/dates';

export type View = 'today' | 'tasks' | 'focus' | 'calendar' | 'goals' | 'journal' | 'notes' | 'clock' | 'settings';
export type FocusTab = 'pomodoro' | 'timer' | 'alarms';

export interface Toast {
  id: number;
  message: string;
  actionLabel?: string;
  action?: () => void;
}

interface State {
  ready: boolean;
  view: View;
  tasks: Task[];
  goals: Goal[];
  entries: CalendarEntry[];
  notes: Note[];
  journal: JournalSummary[];
  alarms: Alarm[];
  cities: City[];
  settings: Settings;
  timers: TimerState | null;
  focusToday: FocusStats;
  dataDir: string;
  version: string;
  alerts: AlertEvent[];
  toast: Toast | null;

  // UI state shared across views
  taskMode: 'list' | 'matrix';
  focusTab: FocusTab;
  calendarDate: ISODate;
  journalDate: ISODate;
  noteId: string | null;
  editingTaskId: string | null;
  quickAdd: null | { defaults?: Partial<TaskInput> };
  shortcutsOpen: boolean;
  /** Narrow windows: the expanded sidebar floats over the content. */
  navOverlay: boolean;
}

interface Actions {
  init(): Promise<void>;
  go(view: View): void;
  set(patch: Partial<State>): void;
  toggleSidebar(): void;
  showToast(t: Omit<Toast, 'id'>): void;

  addTask(input: TaskInput): Promise<Task>;
  updateTask(id: string, patch: TaskPatch): Promise<void>;
  toggleTask(id: string): Promise<void>;
  removeTask(id: string): Promise<void>;

  addGoal(weekStart: ISODate, title: string): Promise<Goal>;
  updateGoal(id: string, patch: GoalPatch): Promise<void>;
  removeGoal(id: string): Promise<void>;

  addEntry(input: EntryInput): Promise<CalendarEntry>;
  updateEntry(id: string, patch: EntryPatch): Promise<void>;
  removeEntry(id: string): Promise<void>;

  addNote(patch?: NotePatch): Promise<Note>;
  saveNote(id: string, patch: NotePatch): Promise<void>;
  removeNote(id: string): Promise<void>;

  saveJournal(date: ISODate, body: string): Promise<void>;

  addAlarm(input: AlarmInput): Promise<void>;
  updateAlarm(id: string, patch: AlarmPatch): Promise<void>;
  removeAlarm(id: string): Promise<void>;

  setCities(cities: Array<Pick<City, 'tz' | 'label'> & { id?: string }>): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;

  startFocus(taskId?: string | null): Promise<void>;
  timer(fn: () => Promise<TimerState>): Promise<void>;
  dismissAlert(id: string): void;
  snoozeAlert(id: string, minutes: number): void;
}

let toastSeq = 0;
let toastTimer: number | undefined;

const replace = <T extends { id: string }>(list: T[], item: T) => list.map((x) => (x.id === item.id ? item : x));

export const useApp = create<State & Actions>((set, get) => ({
  ready: false,
  view: 'today',
  tasks: [],
  goals: [],
  entries: [],
  notes: [],
  journal: [],
  alarms: [],
  cities: [],
  settings: DEFAULT_SETTINGS,
  timers: null,
  focusToday: { sessions: 0, minutes: 0 },
  dataDir: '',
  version: '',
  alerts: [],
  toast: null,
  taskMode: 'list',
  focusTab: 'pomodoro',
  calendarDate: todayISO(),
  journalDate: todayISO(),
  noteId: null,
  editingTaskId: null,
  quickAdd: null,
  shortcutsOpen: false,
  navOverlay: false,

  async init() {
    const b = await api.bootstrap();
    set({
      ready: true,
      tasks: b.tasks,
      goals: b.goals,
      entries: b.entries,
      notes: b.notes,
      journal: b.journal,
      alarms: b.alarms,
      cities: b.cities,
      settings: b.settings,
      timers: b.timers,
      focusToday: b.focusToday,
      dataDir: b.dataDir,
      version: b.version,
      alerts: b.pendingAlerts,
    });
    api.on('timer:state', (timers: TimerState) => set({ timers }));
    api.on('alert:new', (a: AlertEvent) => set((s) => ({ alerts: [...s.alerts.filter((x) => x.id !== a.id), a] })));
    api.on('alert:closed', (id: string) => set((s) => ({ alerts: s.alerts.filter((x) => x.id !== id) })));
    api.on('entries:changed', (entries: CalendarEntry[]) => set({ entries }));
    api.on('alarms:changed', (alarms: Alarm[]) => set({ alarms }));
    api.on('focus:stats', (focusToday: FocusStats) => set({ focusToday }));
    api.on('nav:go', (view: View) => set({ view, ...(view === 'focus' ? { focusTab: 'pomodoro' as FocusTab } : {}) }));
  },

  go(view) {
    set({ view, navOverlay: false });
  },
  set(patch) {
    set(patch);
  },
  toggleSidebar() {
    // Wide windows: switch (and remember) rail vs. full sidebar.
    // Narrow windows: the rail stays; the full sidebar opens over the content.
    if (window.matchMedia('(max-width: 899px)').matches) {
      set((s) => ({ navOverlay: !s.navOverlay }));
    } else {
      set({ navOverlay: false });
      void get().updateSettings({ sidebarCollapsed: !get().settings.sidebarCollapsed });
    }
  },
  showToast(t) {
    window.clearTimeout(toastTimer);
    const toast = { ...t, id: ++toastSeq };
    set({ toast });
    toastTimer = window.setTimeout(() => {
      if (get().toast?.id === toast.id) set({ toast: null });
    }, 5000);
  },

  // ---- tasks ----
  async addTask(input) {
    const task = await api.createTask(input);
    set((s) => ({ tasks: [...s.tasks, task] }));
    return task;
  },
  async updateTask(id, patch) {
    // Optimistic: both list and matrix read from this array, so they update together instantly.
    const prev = get().tasks;
    set({ tasks: prev.map((t) => (t.id === id ? { ...t, ...patch } : t)) });
    const task = await api.updateTask(id, patch);
    if (task) set((s) => ({ tasks: replace(s.tasks, task) }));
  },
  async toggleTask(id) {
    const t = get().tasks.find((x) => x.id === id);
    if (t) await get().updateTask(id, { done: !t.done });
  },
  async removeTask(id) {
    const t = get().tasks.find((x) => x.id === id);
    set((s) => ({ tasks: s.tasks.filter((x) => x.id !== id) }));
    await api.removeTask(id);
    if (t) {
      get().showToast({
        message: `Deleted “${t.title}”`,
        actionLabel: 'Undo',
        action: () => {
          const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = t;
          void get().addTask(rest);
        },
      });
    }
  },

  // ---- goals ----
  async addGoal(weekStart, title) {
    const goal = await api.createGoal({ weekStart, title });
    set((s) => ({ goals: [...s.goals, goal] }));
    return goal;
  },
  async updateGoal(id, patch) {
    set((s) => ({ goals: s.goals.map((g) => (g.id === id ? { ...g, ...patch } : g)) }));
    const goal = await api.updateGoal(id, patch);
    if (goal) set((s) => ({ goals: replace(s.goals, goal) }));
  },
  async removeGoal(id) {
    const tasks = await api.removeGoal(id);
    set((s) => ({ goals: s.goals.filter((g) => g.id !== id), tasks }));
  },

  // ---- calendar ----
  async addEntry(input) {
    const entry = await api.createEntry(input);
    set((s) => ({ entries: [...s.entries, entry] }));
    return entry;
  },
  async updateEntry(id, patch) {
    const entry = await api.updateEntry(id, patch);
    if (entry) set((s) => ({ entries: replace(s.entries, entry) }));
  },
  async removeEntry(id) {
    const e = get().entries.find((x) => x.id === id);
    set((s) => ({ entries: s.entries.filter((x) => x.id !== id) }));
    await api.removeEntry(id);
    if (e) {
      get().showToast({
        message: 'Entry deleted',
        actionLabel: 'Undo',
        action: () => void get().addEntry({ date: e.date, text: e.text, time: e.time }),
      });
    }
  },

  // ---- notes ----
  async addNote(patch) {
    const note = await api.createNote(patch);
    set((s) => ({ notes: [note, ...s.notes], noteId: note.id }));
    return note;
  },
  async saveNote(id, patch) {
    const note = await api.updateNote(id, patch);
    if (note) set((s) => ({ notes: replace(s.notes, note) }));
  },
  async removeNote(id) {
    const n = get().notes.find((x) => x.id === id);
    set((s) => ({ notes: s.notes.filter((x) => x.id !== id), noteId: s.noteId === id ? null : s.noteId }));
    await api.removeNote(id);
    if (n) {
      get().showToast({
        message: 'Note deleted',
        actionLabel: 'Undo',
        action: () => void get().addNote({ title: n.title, body: n.body, pinned: n.pinned }),
      });
    }
  },

  // ---- journal ----
  async saveJournal(date, body) {
    const summary = await api.saveJournal(date, body);
    set((s) => {
      const rest = s.journal.filter((j) => j.date !== date);
      const journal = summary ? [...rest, summary] : rest;
      journal.sort((a, b) => (a.date < b.date ? 1 : -1));
      return { journal };
    });
  },

  // ---- alarms ----
  async addAlarm(input) {
    const alarm = await api.createAlarm(input);
    set((s) => ({ alarms: [...s.alarms, alarm].sort((a, b) => a.time.localeCompare(b.time)) }));
  },
  async updateAlarm(id, patch) {
    set((s) => ({ alarms: s.alarms.map((a) => (a.id === id ? { ...a, ...patch } : a)) }));
    const alarm = await api.updateAlarm(id, patch);
    if (alarm) set((s) => ({ alarms: replace(s.alarms, alarm).sort((a, b) => a.time.localeCompare(b.time)) }));
  },
  async removeAlarm(id) {
    set((s) => ({ alarms: s.alarms.filter((a) => a.id !== id) }));
    await api.removeAlarm(id);
  },

  async setCities(cities) {
    const saved = await api.setCities(cities);
    set({ cities: saved });
  },

  async updateSettings(patch) {
    set((s) => ({ settings: { ...s.settings, ...patch } }));
    const settings = await api.updateSettings(patch);
    set({ settings });
  },

  // ---- timers & alerts ----
  async startFocus(taskId) {
    const timers = await api.pomodoro.start({ phase: 'focus', ...(taskId !== undefined ? { taskId } : {}) });
    set({ timers });
  },
  async timer(fn) {
    const timers = await fn();
    set({ timers });
  },
  dismissAlert(id) {
    set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) }));
    void api.dismissAlert(id);
  },
  snoozeAlert(id, minutes) {
    const alert = get().alerts.find((a) => a.id === id);
    set((s) => ({ alerts: s.alerts.filter((a) => a.id !== id) }));
    if (alert) void api.snoozeAlert(id, minutes, alert);
  },
}));
