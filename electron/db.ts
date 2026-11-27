// Local SQLite storage (Node's built-in `node:sqlite`, bundled with Electron).
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_SETTINGS,
  type Alarm,
  type AlarmInput,
  type AlarmPatch,
  type CalendarEntry,
  type City,
  type EntryInput,
  type EntryPatch,
  type FocusStats,
  type Goal,
  type GoalInput,
  type GoalPatch,
  type JournalEntry,
  type JournalSummary,
  type Note,
  type NotePatch,
  type Settings,
  type Task,
  type TaskInput,
  type TaskPatch,
} from '../shared/types';
import { atTime, todayISO } from '../shared/dates';

type Row = Record<string, unknown>;

const MIGRATIONS: string[] = [
  `
  CREATE TABLE goals (
    id TEXT PRIMARY KEY,
    week_start TEXT NOT NULL,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    sort REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX goals_week ON goals(week_start);
  CREATE TABLE tasks (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    notes TEXT NOT NULL DEFAULT '',
    due TEXT,
    urgent INTEGER NOT NULL DEFAULT 0,
    important INTEGER NOT NULL DEFAULT 0,
    done INTEGER NOT NULL DEFAULT 0,
    done_at TEXT,
    goal_id TEXT REFERENCES goals(id) ON DELETE SET NULL,
    planned_for TEXT,
    sort REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE entries (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    text TEXT NOT NULL,
    time TEXT,
    fired_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX entries_date ON entries(date);
  CREATE TABLE notes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL DEFAULT '',
    pinned INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE journal (
    date TEXT PRIMARY KEY,
    body TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
  );
  CREATE TABLE alarms (
    id TEXT PRIMARY KEY,
    time TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    days TEXT NOT NULL DEFAULT '[]',
    enabled INTEGER NOT NULL DEFAULT 1,
    last_fired TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE cities (
    id TEXT PRIMARY KEY,
    tz TEXT NOT NULL,
    label TEXT NOT NULL,
    sort REAL NOT NULL DEFAULT 0
  );
  CREATE TABLE focus_sessions (
    id TEXT PRIMARY KEY,
    started_at TEXT NOT NULL,
    ended_at TEXT NOT NULL,
    day TEXT NOT NULL,
    minutes REAL NOT NULL,
    task_id TEXT
  );
  CREATE INDEX focus_day ON focus_sessions(day);
  CREATE TABLE kv (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  `,
];

const now = () => new Date().toISOString();
const bool = (v: unknown) => v === 1 || v === true;

function toTask(r: Row): Task {
  return {
    id: r.id as string,
    title: r.title as string,
    notes: r.notes as string,
    due: (r.due as string) ?? null,
    urgent: bool(r.urgent),
    important: bool(r.important),
    done: bool(r.done),
    doneAt: (r.done_at as string) ?? null,
    goalId: (r.goal_id as string) ?? null,
    plannedFor: (r.planned_for as string) ?? null,
    sort: r.sort as number,
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}
function toGoal(r: Row): Goal {
  return {
    id: r.id as string,
    weekStart: r.week_start as string,
    title: r.title as string,
    done: bool(r.done),
    sort: r.sort as number,
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}
function toEntry(r: Row): CalendarEntry {
  return {
    id: r.id as string,
    date: r.date as string,
    text: r.text as string,
    time: (r.time as string) ?? null,
    firedAt: (r.fired_at as string) ?? null,
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}
function toNote(r: Row): Note {
  return {
    id: r.id as string,
    title: r.title as string,
    body: r.body as string,
    pinned: bool(r.pinned),
    createdAt: r.created_at as string,
    updatedAt: r.updated_at as string,
  };
}
function toAlarm(r: Row): Alarm {
  let days: number[] = [];
  try {
    days = JSON.parse(r.days as string);
  } catch {
    days = [];
  }
  return {
    id: r.id as string,
    time: r.time as string,
    label: r.label as string,
    days,
    enabled: bool(r.enabled),
    lastFired: (r.last_fired as string) ?? null,
    createdAt: r.created_at as string,
  };
}

function snippetOf(body: string, max = 140) {
  const flat = body.replace(/\s+/g, ' ').trim();
  return flat.length > max ? flat.slice(0, max - 1) + '…' : flat;
}
function wordCount(body: string) {
  const m = body.trim().match(/\S+/g);
  return m ? m.length : 0;
}

export class Store {
  readonly db: DatabaseSync;
  readonly file: string;

  constructor(dir: string) {
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'kairo.db');
    this.db = new DatabaseSync(this.file);
    this.db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;');
    this.migrate();
  }

  private migrate() {
    const row = this.db.prepare('PRAGMA user_version').get() as Row;
    let version = Number(row.user_version ?? 0);
    while (version < MIGRATIONS.length) {
      this.db.exec('BEGIN');
      try {
        this.db.exec(MIGRATIONS[version]);
        version += 1;
        this.db.exec(`PRAGMA user_version = ${version}`);
        this.db.exec('COMMIT');
      } catch (e) {
        this.db.exec('ROLLBACK');
        throw e;
      }
    }
  }

  close() {
    try {
      this.db.close();
    } catch {
      /* already closed */
    }
  }

  /** Keep one compact snapshot per day for the last 7 days. */
  dailyBackup(dir: string) {
    const backups = path.join(dir, 'backups');
    fs.mkdirSync(backups, { recursive: true });
    const target = path.join(backups, `kairo-${todayISO()}.db`);
    if (!fs.existsSync(target)) {
      this.db.exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
    }
    const files = fs
      .readdirSync(backups)
      .filter((f) => /^kairo-\d{4}-\d{2}-\d{2}\.db$/.test(f))
      .sort();
    for (const f of files.slice(0, Math.max(0, files.length - 7))) {
      fs.rmSync(path.join(backups, f), { force: true });
    }
  }

  // ---------- key/value ----------
  getKV<T>(key: string, fallback: T): T {
    const r = this.db.prepare('SELECT value FROM kv WHERE key = ?').get(key) as Row | undefined;
    if (!r) return fallback;
    try {
      return JSON.parse(r.value as string) as T;
    } catch {
      return fallback;
    }
  }
  setKV(key: string, value: unknown) {
    this.db
      .prepare('INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, JSON.stringify(value));
  }

  getSettings(): Settings {
    return { ...DEFAULT_SETTINGS, ...this.getKV<Partial<Settings>>('settings', {}) };
  }
  updateSettings(patch: Partial<Settings>): Settings {
    const next = { ...this.getSettings(), ...patch };
    this.setKV('settings', next);
    return next;
  }

  // ---------- tasks ----------
  listTasks(): Task[] {
    return (this.db.prepare('SELECT * FROM tasks ORDER BY sort ASC, created_at ASC').all() as Row[]).map(toTask);
  }
  getTask(id: string): Task | null {
    const r = this.db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as Row | undefined;
    return r ? toTask(r) : null;
  }
  createTask(input: TaskInput): Task {
    const id = randomUUID();
    const t = now();
    const maxSort = (this.db.prepare('SELECT COALESCE(MAX(sort), 0) AS m FROM tasks').get() as Row).m as number;
    this.db
      .prepare(
        `INSERT INTO tasks (id, title, notes, due, urgent, important, done, done_at, goal_id, planned_for, sort, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.title.trim(),
        input.notes ?? '',
        input.due ?? null,
        input.urgent ? 1 : 0,
        input.important ? 1 : 0,
        input.done ? 1 : 0,
        input.done ? t : null,
        input.goalId ?? null,
        input.plannedFor ?? null,
        input.sort ?? maxSort + 1,
        t,
        t,
      );
    return this.getTask(id)!;
  }
  updateTask(id: string, patch: TaskPatch): Task | null {
    const cur = this.getTask(id);
    if (!cur) return null;
    const next: Task = { ...cur, ...patch, updatedAt: now() };
    if (patch.done !== undefined && patch.done !== cur.done) {
      next.doneAt = patch.done ? now() : null;
    }
    this.db
      .prepare(
        `UPDATE tasks SET title = ?, notes = ?, due = ?, urgent = ?, important = ?, done = ?, done_at = ?,
         goal_id = ?, planned_for = ?, sort = ?, updated_at = ? WHERE id = ?`,
      )
      .run(
        next.title.trim() || cur.title,
        next.notes,
        next.due,
        next.urgent ? 1 : 0,
        next.important ? 1 : 0,
        next.done ? 1 : 0,
        next.doneAt,
        next.goalId,
        next.plannedFor,
        next.sort,
        next.updatedAt,
        id,
      );
    return this.getTask(id);
  }
  removeTask(id: string) {
    this.db.prepare('DELETE FROM tasks WHERE id = ?').run(id);
  }

  // ---------- goals ----------
  listGoals(): Goal[] {
    return (this.db.prepare('SELECT * FROM goals ORDER BY week_start ASC, sort ASC').all() as Row[]).map(toGoal);
  }
  getGoal(id: string): Goal | null {
    const r = this.db.prepare('SELECT * FROM goals WHERE id = ?').get(id) as Row | undefined;
    return r ? toGoal(r) : null;
  }
  createGoal(input: GoalInput): Goal {
    const id = randomUUID();
    const t = now();
    const maxSort = (
      this.db.prepare('SELECT COALESCE(MAX(sort), 0) AS m FROM goals WHERE week_start = ?').get(input.weekStart) as Row
    ).m as number;
    this.db
      .prepare('INSERT INTO goals (id, week_start, title, done, sort, created_at, updated_at) VALUES (?, ?, ?, 0, ?, ?, ?)')
      .run(id, input.weekStart, input.title.trim(), maxSort + 1, t, t);
    return this.getGoal(id)!;
  }
  updateGoal(id: string, patch: GoalPatch): Goal | null {
    const cur = this.getGoal(id);
    if (!cur) return null;
    const next = { ...cur, ...patch, updatedAt: now() };
    this.db
      .prepare('UPDATE goals SET week_start = ?, title = ?, done = ?, sort = ?, updated_at = ? WHERE id = ?')
      .run(next.weekStart, next.title.trim() || cur.title, next.done ? 1 : 0, next.sort, next.updatedAt, id);
    return this.getGoal(id);
  }
  removeGoal(id: string) {
    this.db.prepare('DELETE FROM goals WHERE id = ?').run(id);
  }

  // ---------- calendar entries ----------
  listEntries(): CalendarEntry[] {
    return (this.db.prepare('SELECT * FROM entries ORDER BY date ASC, time ASC, created_at ASC').all() as Row[]).map(toEntry);
  }
  getEntry(id: string): CalendarEntry | null {
    const r = this.db.prepare('SELECT * FROM entries WHERE id = ?').get(id) as Row | undefined;
    return r ? toEntry(r) : null;
  }
  /** A reminder whose time already passed counts as fired, so it never rings late on creation. */
  private firedFor(date: string, time: string | null): string | null {
    if (!time) return null;
    return atTime(date, time).getTime() <= Date.now() ? now() : null;
  }
  createEntry(input: EntryInput): CalendarEntry {
    const id = randomUUID();
    const t = now();
    const time = input.time || null;
    this.db
      .prepare('INSERT INTO entries (id, date, text, time, fired_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, input.date, input.text.trim(), time, this.firedFor(input.date, time), t, t);
    return this.getEntry(id)!;
  }
  updateEntry(id: string, patch: EntryPatch): CalendarEntry | null {
    const cur = this.getEntry(id);
    if (!cur) return null;
    const next = { ...cur, ...patch, updatedAt: now() };
    next.time = next.time || null;
    const scheduleChanged = next.date !== cur.date || next.time !== cur.time;
    const firedAt = scheduleChanged ? this.firedFor(next.date, next.time) : cur.firedAt;
    this.db
      .prepare('UPDATE entries SET date = ?, text = ?, time = ?, fired_at = ?, updated_at = ? WHERE id = ?')
      .run(next.date, next.text.trim() || cur.text, next.time, firedAt, next.updatedAt, id);
    return this.getEntry(id);
  }
  markEntryFired(id: string) {
    this.db.prepare('UPDATE entries SET fired_at = ? WHERE id = ?').run(now(), id);
  }
  removeEntry(id: string) {
    this.db.prepare('DELETE FROM entries WHERE id = ?').run(id);
  }
  /** Timed reminders that have not rung yet. */
  pendingReminders(): CalendarEntry[] {
    return (
      this.db.prepare('SELECT * FROM entries WHERE time IS NOT NULL AND fired_at IS NULL').all() as Row[]
    ).map(toEntry);
  }

  // ---------- notes ----------
  listNotes(): Note[] {
    return (this.db.prepare('SELECT * FROM notes ORDER BY pinned DESC, updated_at DESC').all() as Row[]).map(toNote);
  }
  getNote(id: string): Note | null {
    const r = this.db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as Row | undefined;
    return r ? toNote(r) : null;
  }
  createNote(patch: NotePatch = {}): Note {
    const id = randomUUID();
    const t = now();
    this.db
      .prepare('INSERT INTO notes (id, title, body, pinned, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)')
      .run(id, patch.title ?? '', patch.body ?? '', patch.pinned ? 1 : 0, t, t);
    return this.getNote(id)!;
  }
  updateNote(id: string, patch: NotePatch): Note | null {
    const cur = this.getNote(id);
    if (!cur) return null;
    const next = { ...cur, ...patch, updatedAt: now() };
    this.db
      .prepare('UPDATE notes SET title = ?, body = ?, pinned = ?, updated_at = ? WHERE id = ?')
      .run(next.title, next.body, next.pinned ? 1 : 0, next.updatedAt, id);
    return this.getNote(id);
  }
  removeNote(id: string) {
    this.db.prepare('DELETE FROM notes WHERE id = ?').run(id);
  }

  // ---------- journal ----------
  getJournal(date: string): JournalEntry | null {
    const r = this.db.prepare('SELECT * FROM journal WHERE date = ?').get(date) as Row | undefined;
    return r ? { date: r.date as string, body: r.body as string, updatedAt: r.updated_at as string } : null;
  }
  saveJournal(date: string, body: string): JournalSummary | null {
    const t = now();
    if (!body.trim()) {
      this.db.prepare('DELETE FROM journal WHERE date = ?').run(date);
      return null;
    }
    this.db
      .prepare(
        'INSERT INTO journal (date, body, updated_at) VALUES (?, ?, ?) ON CONFLICT(date) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at',
      )
      .run(date, body, t);
    return { date, snippet: snippetOf(body), words: wordCount(body), updatedAt: t };
  }
  listJournal(query = ''): JournalSummary[] {
    const q = query.trim();
    const rows = (
      q
        ? this.db.prepare("SELECT * FROM journal WHERE body LIKE ? ESCAPE '\\' ORDER BY date DESC").all(`%${q.replace(/[\\%_]/g, (c) => '\\' + c)}%`)
        : this.db.prepare('SELECT * FROM journal ORDER BY date DESC').all()
    ) as Row[];
    return rows.map((r) => {
      const body = r.body as string;
      let snippet = snippetOf(body);
      if (q) {
        const i = body.toLowerCase().indexOf(q.toLowerCase());
        if (i > 40) snippet = '…' + snippetOf(body.slice(i - 30));
      }
      return { date: r.date as string, snippet, words: wordCount(body), updatedAt: r.updated_at as string };
    });
  }

  // ---------- alarms ----------
  listAlarms(): Alarm[] {
    return (this.db.prepare('SELECT * FROM alarms ORDER BY time ASC').all() as Row[]).map(toAlarm);
  }
  getAlarm(id: string): Alarm | null {
    const r = this.db.prepare('SELECT * FROM alarms WHERE id = ?').get(id) as Row | undefined;
    return r ? toAlarm(r) : null;
  }
  createAlarm(input: AlarmInput): Alarm {
    const id = randomUUID();
    this.db
      .prepare('INSERT INTO alarms (id, time, label, days, enabled, last_fired, created_at) VALUES (?, ?, ?, ?, 1, NULL, ?)')
      .run(id, input.time, input.label ?? '', JSON.stringify(input.days ?? []), now());
    return this.getAlarm(id)!;
  }
  updateAlarm(id: string, patch: AlarmPatch): Alarm | null {
    const cur = this.getAlarm(id);
    if (!cur) return null;
    const next = { ...cur, ...patch };
    this.db
      .prepare('UPDATE alarms SET time = ?, label = ?, days = ?, enabled = ? WHERE id = ?')
      .run(next.time, next.label, JSON.stringify(next.days), next.enabled ? 1 : 0, id);
    return this.getAlarm(id);
  }
  markAlarmFired(id: string, key: string, disable: boolean) {
    this.db
      .prepare('UPDATE alarms SET last_fired = ?, enabled = CASE WHEN ? THEN 0 ELSE enabled END WHERE id = ?')
      .run(key, disable ? 1 : 0, id);
  }
  removeAlarm(id: string) {
    this.db.prepare('DELETE FROM alarms WHERE id = ?').run(id);
  }

  // ---------- world clock cities ----------
  listCities(): City[] {
    return (this.db.prepare('SELECT * FROM cities ORDER BY sort ASC').all() as Row[]).map((r) => ({
      id: r.id as string,
      tz: r.tz as string,
      label: r.label as string,
      sort: r.sort as number,
    }));
  }
  setCities(cities: Array<Pick<City, 'tz' | 'label'> & { id?: string }>): City[] {
    this.db.exec('BEGIN');
    try {
      this.db.exec('DELETE FROM cities');
      const ins = this.db.prepare('INSERT INTO cities (id, tz, label, sort) VALUES (?, ?, ?, ?)');
      cities.forEach((c, i) => ins.run(c.id ?? randomUUID(), c.tz, c.label, i));
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return this.listCities();
  }

  // ---------- focus sessions ----------
  logFocus(startedAt: number, endedAt: number, taskId: string | null) {
    const minutes = Math.max(0, (endedAt - startedAt) / 60000);
    this.db
      .prepare('INSERT INTO focus_sessions (id, started_at, ended_at, day, minutes, task_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(randomUUID(), new Date(startedAt).toISOString(), new Date(endedAt).toISOString(), todayISO(new Date(endedAt)), minutes, taskId);
  }
  focusStats(day = todayISO()): FocusStats {
    const r = this.db
      .prepare('SELECT COUNT(*) AS n, COALESCE(SUM(minutes), 0) AS m FROM focus_sessions WHERE day = ?')
      .get(day) as Row;
    return { sessions: Number(r.n), minutes: Math.round(Number(r.m)) };
  }

  exportAll() {
    return {
      app: 'Kairo',
      exportedAt: now(),
      tasks: this.listTasks(),
      goals: this.listGoals(),
      entries: this.listEntries(),
      notes: this.listNotes(),
      journal: (this.db.prepare('SELECT * FROM journal ORDER BY date ASC').all() as Row[]).map((r) => ({
        date: r.date,
        body: r.body,
        updatedAt: r.updated_at,
      })),
      alarms: this.listAlarms(),
      cities: this.listCities(),
      settings: this.getSettings(),
    };
  }
}
