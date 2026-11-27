import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Bell, BookOpen, ChevronLeft, ChevronRight, Pencil, Plus, StickyNote, Trash2 } from 'lucide-react';
import { useApp } from '../store';
import { useToday } from '../hooks';
import { addDays, diffDays, parseISODate, startOfWeek, toISODate } from '@shared/dates';
import { formatDateLong, formatHHMM, formatMonthYear } from '../lib/format';
import { TaskCheck } from '../components/TaskBits';
import type { CalendarEntry } from '@shared/types';

const dayLabelFmt = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dowFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short' });

function monthStart(iso: string) {
  const d = parseISODate(iso);
  return toISODate(new Date(d.getFullYear(), d.getMonth(), 1));
}

function EntryRow({ entry }: { entry: CalendarEntry }) {
  const h24 = useApp((s) => s.settings.clock24h);
  const { updateEntry, removeEntry } = useApp.getState();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(entry.text);
  const [time, setTime] = useState(entry.time ?? '');

  if (editing) {
    const save = async () => {
      if (!text.trim()) return;
      await updateEntry(entry.id, { text: text.trim(), time: time || null });
      setEditing(false);
    };
    return (
      <div className="stack" style={{ gap: 8, padding: 8 }}>
        <textarea
          className="textarea"
          rows={2}
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void save();
            }
            if (e.key === 'Escape') {
              e.stopPropagation();
              setEditing(false);
            }
          }}
          aria-label="Edit note"
        />
        <div className="row wrap">
          <input type="time" className="input time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Reminder time" />
          {time && (
            <button className="btn sm ghost" onClick={() => setTime('')}>
              No reminder
            </button>
          )}
          <span className="spacer" />
          <button className="btn sm ghost" onClick={() => setEditing(false)}>
            Cancel
          </button>
          <button className="btn sm primary" onClick={() => void save()}>
            Save
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="entry-row" data-entry-id={entry.id}>
      <span className="er-icon" aria-hidden>
        {entry.time ? <Bell size={14} /> : <StickyNote size={14} />}
      </span>
      <div className="er-main">
        <div className="er-text">{entry.text}</div>
        {entry.time && (
          <div className="er-time">
            Reminder · {formatHHMM(entry.time, h24)}
            {entry.firedAt ? ' · done' : ''}
          </div>
        )}
      </div>
      <div className="row-actions">
        <button
          className="icon-btn sm"
          aria-label="Edit"
          title="Edit"
          onClick={() => {
            setText(entry.text);
            setTime(entry.time ?? '');
            setEditing(true);
          }}
        >
          <Pencil size={15} />
        </button>
        <button className="icon-btn sm danger" aria-label="Delete" title="Delete" onClick={() => void removeEntry(entry.id)}>
          <Trash2 size={15} />
        </button>
      </div>
    </div>
  );
}

function DayPanel({ date, today, addRef }: { date: string; today: string; addRef: React.RefObject<HTMLTextAreaElement | null> }) {
  const entries = useApp((s) => s.entries);
  const tasks = useApp((s) => s.tasks);
  const journal = useApp((s) => s.journal);
  const { addEntry, set } = useApp.getState();
  const [text, setText] = useState('');
  const [remind, setRemind] = useState(false);
  const [time, setTime] = useState('09:00');
  const list = entries
    .filter((e) => e.date === date)
    .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || a.createdAt.localeCompare(b.createdAt));
  const due = tasks.filter((t) => t.due === date);
  const hasJournal = journal.some((j) => j.date === date);
  const diff = diffDays(today, date);
  const rel = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : diff === -1 ? 'Yesterday' : diff > 0 ? `In ${diff} days` : `${-diff} days ago`;

  const add = async () => {
    const t = text.trim();
    if (!t) return;
    await addEntry({ date, text: t, time: remind ? time : null });
    setText('');
    setRemind(false);
  };

  return (
    <aside className="card cal-side" aria-label={`Details for ${dayLabelFmt.format(parseISODate(date))}`} data-testid="day-panel">
      <div>
        <div className="small muted">{rel}</div>
        <h2 className="cal-side-title">{formatDateLong(date, true)}</h2>
      </div>

      <div className="stack" style={{ gap: 2 }}>
        {list.map((e) => (
          <EntryRow key={e.id} entry={e} />
        ))}
        {!list.length && <p className="muted small">Nothing on this day yet.</p>}
      </div>

      <div className="stack" style={{ gap: 8 }}>
        <textarea
          ref={addRef}
          className="textarea"
          rows={2}
          value={text}
          placeholder="Add a note or reminder…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void add();
            }
          }}
          aria-label="New note or reminder"
          data-testid="entry-input"
        />
        <div className="row wrap">
          <label className="row small" style={{ cursor: 'pointer' }}>
            <input type="checkbox" className="switch" checked={remind} onChange={(e) => setRemind(e.target.checked)} />
            Remind me at
          </label>
          {remind && (
            <input
              type="time"
              className="input time"
              style={{ height: 32 }}
              value={time}
              onChange={(e) => setTime(e.target.value)}
              aria-label="Reminder time"
              data-testid="entry-time"
            />
          )}
          <span className="spacer" />
          <button className="btn sm primary" onClick={() => void add()} disabled={!text.trim()} data-testid="entry-add">
            <Plus size={15} /> Add
          </button>
        </div>
      </div>

      {due.length > 0 && (
        <div className="stack" style={{ gap: 2 }}>
          <div className="section-label">Tasks due</div>
          {due.map((t) => (
            <div key={t.id} className={`goal-task${t.done ? ' done' : ''}`}>
              <TaskCheck task={t} />
              <button className="gt-title" onClick={() => set({ editingTaskId: t.id })}>
                {t.title}
              </button>
            </div>
          ))}
        </div>
      )}

      <button
        className="btn ghost sm"
        style={{ alignSelf: 'flex-start' }}
        onClick={() => set({ journalDate: date, view: 'journal' })}
      >
        <BookOpen size={15} /> {hasJournal ? 'Open journal entry' : 'Write in the journal'}
      </button>
    </aside>
  );
}

export function CalendarView() {
  const today = useToday();
  const selected = useApp((s) => s.calendarDate);
  const weekStartsOn = useApp((s) => s.settings.weekStartsOn);
  const entries = useApp((s) => s.entries);
  const tasks = useApp((s) => s.tasks);
  const journal = useApp((s) => s.journal);
  const set = useApp((s) => s.set);
  const [month, setMonth] = useState(() => monthStart(selected));
  const gridRef = useRef<HTMLDivElement>(null);
  const addRef = useRef<HTMLTextAreaElement>(null);
  const focusAfterMove = useRef(false);

  // Follow selections made elsewhere (Today, reminders) to their month.
  useEffect(() => {
    if (monthStart(selected) !== month) setMonth(monthStart(selected));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  // Keyboard moves keep focus on the newly selected day, right after the DOM updates.
  useLayoutEffect(() => {
    if (!focusAfterMove.current) return;
    const cell = gridRef.current?.querySelector<HTMLButtonElement>(`[data-date="${selected}"]`);
    if (cell) {
      focusAfterMove.current = false;
      cell.focus();
    }
  }, [selected, month]);

  const days = useMemo(() => {
    const first = startOfWeek(month, weekStartsOn);
    const m = parseISODate(month);
    const last = toISODate(new Date(m.getFullYear(), m.getMonth() + 1, 0));
    const count = diffDays(first, last) + 1;
    const total = Math.ceil(count / 7) * 7;
    return Array.from({ length: total }, (_, i) => addDays(first, i));
  }, [month, weekStartsOn]);

  const marks = useMemo(() => {
    const e = new Map<string, number>();
    for (const x of entries) e.set(x.date, (e.get(x.date) ?? 0) + 1);
    const t = new Map<string, number>();
    for (const x of tasks) if (x.due && !x.done) t.set(x.due, (t.get(x.due) ?? 0) + 1);
    const j = new Set(journal.map((x) => x.date));
    return { e, t, j };
  }, [entries, tasks, journal]);

  const select = (d: string, focus = false) => {
    focusAfterMove.current = focus;
    if (monthStart(d) !== month) setMonth(monthStart(d));
    set({ calendarDate: d });
  };

  const onKey = (e: React.KeyboardEvent) => {
    const map: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (e.key in map) {
      e.preventDefault();
      select(addDays(selected, map[e.key]), true);
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      const d = parseISODate(selected);
      d.setMonth(d.getMonth() + (e.key === 'PageUp' ? -1 : 1));
      select(toISODate(d), true);
    } else if (e.key === 'Home') {
      e.preventDefault();
      select(startOfWeek(selected, weekStartsOn), true);
    } else if (e.key === 'End') {
      e.preventDefault();
      select(addDays(startOfWeek(selected, weekStartsOn), 6), true);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      addRef.current?.focus();
    }
  };

  const shiftMonth = (n: number) => {
    const d = parseISODate(month);
    setMonth(toISODate(new Date(d.getFullYear(), d.getMonth() + n, 1)));
  };

  const mDate = parseISODate(month);
  const dows = days.slice(0, 7).map((d) => dowFmt.format(parseISODate(d)));

  return (
    <div className="page" data-testid="calendar">
      <div className="page-head">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-sub">Pick a date to add a note or a timed reminder.</p>
        </div>
      </div>
      <div className="cal-layout">
        <section className="card cal" aria-label="Month">
          <div className="cal-head">
            <h2 className="cal-month" aria-live="polite">
              {formatMonthYear(mDate)}
            </h2>
            <button className="btn sm ghost" onClick={() => select(today, true)}>
              Today
            </button>
            <button className="icon-btn" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
              <ChevronLeft size={18} />
            </button>
            <button className="icon-btn" aria-label="Next month" onClick={() => shiftMonth(1)}>
              <ChevronRight size={18} />
            </button>
          </div>
          <div className="cal-grid" role="grid" aria-label={formatMonthYear(mDate)} ref={gridRef} onKeyDown={onKey}>
            <div role="row" style={{ display: 'contents' }}>
              {dows.map((d, i) => (
                <div key={i} className="cal-dow" role="columnheader">
                  {d}
                </div>
              ))}
            </div>
            {Array.from({ length: days.length / 7 }, (_, w) => (
              <div role="row" key={days[w * 7]} style={{ display: 'contents' }}>
            {days.slice(w * 7, w * 7 + 7).map((d) => {
              const dt = parseISODate(d);
              const out = dt.getMonth() !== mDate.getMonth();
              const nEntries = marks.e.get(d) ?? 0;
              const nTasks = marks.t.get(d) ?? 0;
              const hasJ = marks.j.has(d);
              const parts = [dayLabelFmt.format(dt)];
              if (nEntries) parts.push(`${nEntries} ${nEntries === 1 ? 'note' : 'notes'}`);
              if (nTasks) parts.push(`${nTasks} ${nTasks === 1 ? 'task' : 'tasks'} due`);
              if (hasJ) parts.push('journal entry');
              const inMonthSelected = monthStart(selected) === month ? selected : null;
              const tabbable = inMonthSelected ? d === selected : d === month;
              return (
                <button
                  key={d}
                  role="gridcell"
                  data-date={d}
                  className={`cal-day${out ? ' out' : ''}${d === today ? ' today' : ''}${d === selected ? ' selected' : ''}`}
                  aria-selected={d === selected}
                  aria-current={d === today ? 'date' : undefined}
                  aria-label={parts.join(', ')}
                  tabIndex={tabbable ? 0 : -1}
                  onClick={() => select(d)}
                  onDoubleClick={() => {
                    select(d);
                    requestAnimationFrame(() => addRef.current?.focus());
                  }}
                >
                  <span className="cal-num">{dt.getDate()}</span>
                  <span className="cal-dots" aria-hidden>
                    {nEntries > 0 && <i />}
                    {nTasks > 0 && <i className="task" />}
                    {hasJ && <i className="journal" />}
                  </span>
                </button>
              );
            })}
              </div>
            ))}
          </div>
          <div className="cal-legend" aria-hidden>
            <span>
              <i style={{ background: 'var(--q-do)' }} /> Note or reminder
            </span>
            <span>
              <i style={{ background: 'var(--q-schedule)' }} /> Task due
            </span>
            <span>
              <i style={{ background: 'var(--muted)' }} /> Journal
            </span>
          </div>
        </section>
        <DayPanel key={selected} date={selected} today={today} addRef={addRef} />
      </div>
    </div>
  );
}
