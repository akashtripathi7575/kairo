import { useMemo, useState } from 'react';
import {
  AlarmClock,
  ArrowRight,
  Bell,
  CalendarPlus,
  Pause,
  Play,
  Plus,
  StickyNote,
  SunDim,
  Sun,
  Square,
} from 'lucide-react';
import { useApp } from '../store';
import { useNow, useRemaining } from '../hooks';
import { quoteFor } from '../lib/quotes';
import { formatDateLong, formatHHMM, formatMs, formatTime, relativeDay, plural } from '../lib/format';
import { compareTasks, goalProgress, isTodayTask, quadrantOf, todayPriorities } from '../lib/tasks';
import { nextRing } from '../lib/alarms';
import { addDays, startOfWeek, todayISO, toISODate } from '@shared/dates';
import { api } from '../api';
import { DueChip, GoalChip, TaskCheck } from '../components/TaskBits';
import type { Task } from '@shared/types';

function TileClock({ now, h24, onToggle }: { now: Date; h24: boolean; onToggle: () => void }) {
  let h = now.getHours();
  const ampm = h >= 12 ? 'PM' : 'AM';
  if (!h24) h = h % 12 || 12;
  const hh = String(h).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return (
    <button
      className="clock"
      onClick={onToggle}
      title={`Switch to ${h24 ? '12' : '24'}-hour time`}
      aria-label={`${formatTime(now, h24)}. Switch to ${h24 ? '12' : '24'}-hour time`}
      data-testid="tile-clock"
    >
      <span className="tile" aria-hidden>
        <span className="digit">{hh[0]}</span>
        <span className="digit">{hh[1]}</span>
      </span>
      <span className="colon" aria-hidden>
        <i />
        <i />
      </span>
      <span className="tile" aria-hidden>
        <span className="digit">{mm[0]}</span>
        <span className="digit">{mm[1]}</span>
        {!h24 && <span className="ampm">{ampm}</span>}
      </span>
    </button>
  );
}

function FocusCta() {
  const timers = useApp((s) => s.timers);
  const focusMin = useApp((s) => s.settings.focusMin);
  const shortMin = useApp((s) => s.settings.shortBreakMin);
  const longMin = useApp((s) => s.settings.longBreakMin);
  const task = useApp((s) => s.tasks.find((t) => t.id === s.timers?.pomodoro.taskId));
  const { startFocus, timer, go } = useApp.getState();
  const p = timers?.pomodoro;
  const remaining = useRemaining(p?.status ?? 'idle', p?.endsAt ?? null, p?.remainingMs ?? 0);
  if (!p) return null;

  if (p.status === 'idle') {
    const isBreak = p.phase !== 'focus';
    return (
      <div className="focus-cta">
        <button
          className="btn primary lg"
          onClick={() => (isBreak ? void timer(() => api.pomodoro.start({})) : void startFocus())}
          data-testid="start-focus"
        >
          <Play size={18} fill="currentColor" />
          {isBreak
            ? `Start ${p.phase === 'long' ? 'long' : 'short'} break · ${p.phase === 'long' ? longMin : shortMin} min`
            : `Start focus · ${focusMin} min`}
        </button>
        {isBreak && (
          <button className="btn ghost lg" onClick={() => void timer(api.pomodoro.skip)}>
            Skip break
          </button>
        )}
      </div>
    );
  }

  const phase = p.phase === 'focus' ? 'Focus' : p.phase === 'short' ? 'Short break' : 'Long break';
  return (
    <div className="focus-cta">
      <div className="focus-live" role="group" aria-label="Current focus session">
        <span className="fl-phase">
          {phase}
          {p.status === 'paused' ? ' · paused' : ''}
        </span>
        <span className="fl-time" aria-live="off">
          {formatMs(remaining)}
        </span>
        {task && p.phase === 'focus' && <span className="fl-task truncate">{task.title}</span>}
        {p.status === 'running' ? (
          <button className="icon-btn" aria-label="Pause" title="Pause" onClick={() => void timer(api.pomodoro.pause)}>
            <Pause size={18} />
          </button>
        ) : (
          <button className="icon-btn" aria-label="Resume" title="Resume" onClick={() => void timer(api.pomodoro.resume)}>
            <Play size={18} />
          </button>
        )}
        <button className="icon-btn" aria-label="Stop" title="Stop and reset" onClick={() => void timer(api.pomodoro.reset)}>
          <Square size={16} />
        </button>
        <button className="icon-btn" aria-label="Open focus" title="Open focus" onClick={() => go('focus')}>
          <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}

function PriorityRow({ task, today }: { task: Task; today: string }) {
  const goal = useApp((s) => (task.goalId ? s.goals.find((g) => g.id === task.goalId) : undefined));
  const { set, updateTask, startFocus, go } = useApp.getState();
  const planned = !!task.plannedFor && task.plannedFor <= today;
  const overdue = !!task.due && task.due < today && !task.done;
  return (
    <div className={`prio-row${task.done ? ' done' : ''}`} data-task-id={task.id}>
      <TaskCheck task={task} />
      <div className="pr-main">
        <button className="pr-title" onClick={() => set({ editingTaskId: task.id })} title="Edit task">
          {task.title}
        </button>
        {(goal || overdue) && (
          <div className="pr-meta">
            {goal && <GoalChip goal={goal} onClick={() => go('goals')} />}
            {overdue && <DueChip task={task} today={today} />}
          </div>
        )}
      </div>
      {!task.done && (
        <div className="row-actions">
          <button
            className="icon-btn sm"
            aria-label={`Focus on “${task.title}”`}
            title="Start focus on this"
            onClick={() => {
              void startFocus(task.id);
            }}
          >
            <Play size={16} />
          </button>
          {planned && (
            <button
              className="icon-btn sm"
              aria-label="Remove from today"
              title="Remove from today"
              onClick={() => void updateTask(task.id, { plannedFor: null })}
            >
              <SunDim size={16} />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Priorities({ today }: { today: string }) {
  const tasks = useApp((s) => s.tasks);
  const { addTask, updateTask, go } = useApp.getState();
  const [title, setTitle] = useState('');
  const list = useMemo(() => todayPriorities(tasks, today), [tasks, today]);
  const open = list.filter((t) => !t.done);
  const doneCount = list.length - open.length;
  const shown = list.slice(0, 6);
  const suggestions = useMemo(
    () =>
      open.length >= 3
        ? []
        : tasks
            .filter((t) => !t.done && !isTodayTask(t, today) && (quadrantOf(t) === 'do' || (t.due && t.due <= addDays(today, 2))))
            .sort(compareTasks)
            .slice(0, 3),
    [tasks, today, open.length],
  );

  const add = async () => {
    const t = title.trim();
    if (!t) return;
    setTitle('');
    await addTask({ title: t, plannedFor: today, urgent: true, important: true });
  };

  return (
    <section className="card" aria-labelledby="prio-title">
      <div className="card-head">
        <h2 className="card-title" id="prio-title">
          Today's priorities
        </h2>
        {list.length > 0 && (
          <span className="card-count">
            {doneCount} of {list.length} done
          </span>
        )}
        <span className="spacer" />
        <button className="link" onClick={() => go('tasks')}>
          All tasks <ArrowRight size={14} />
        </button>
      </div>
      {list.length > 0 && (
        <div className="progress-line" aria-hidden>
          <i style={{ width: `${(doneCount / list.length) * 100}%` }} />
        </div>
      )}
      <div className="card-body">
        {shown.map((t) => (
          <PriorityRow key={t.id} task={t} today={today} />
        ))}
        {list.length > shown.length && (
          <button className="link" style={{ padding: '6px 10px' }} onClick={() => go('tasks')}>
            +{list.length - shown.length} more
          </button>
        )}
        {!list.length && (
          <p className="muted small" style={{ padding: '8px 10px 4px' }}>
            Nothing planned yet. Add the one thing that would make today a win.
          </p>
        )}
        <label className="inline-add">
          <span className="plus" aria-hidden>
            <Plus size={16} />
          </span>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void add()}
            placeholder="Add a priority for today"
            aria-label="Add a priority for today"
            data-testid="today-add"
          />
        </label>
        {suggestions.length > 0 && (
          <div style={{ padding: '10px 8px 0' }}>
            <div className="section-label" style={{ marginBottom: 4 }}>
              Suggested
            </div>
            {suggestions.map((t) => (
              <div key={t.id} className="prio-row">
                <Sun size={16} className="muted" aria-hidden />
                <span className="pr-main truncate">{t.title}</span>
                <button className="btn sm ghost" onClick={() => void updateTask(t.id, { plannedFor: today })}>
                  Add to today
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

interface UpItem {
  key: string;
  kind: 'reminder' | 'note' | 'alarm';
  text: string;
  when: string;
  sortKey: string;
  onClick: () => void;
}

function Upcoming({ now }: { now: Date }) {
  const entries = useApp((s) => s.entries);
  const alarms = useApp((s) => s.alarms);
  const h24 = useApp((s) => s.settings.clock24h);
  const focusToday = useApp((s) => s.focusToday);
  const { set, go } = useApp.getState();
  const today = todayISO(now);
  const horizon = addDays(today, 7);
  const nowHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const items = useMemo(() => {
    const out: UpItem[] = [];
    for (const e of entries) {
      if (e.date < today || e.date > horizon) continue;
      if (e.date === today && e.time && e.time < nowHHMM) continue;
      const day = relativeDay(e.date, today);
      out.push({
        key: e.id,
        kind: e.time ? 'reminder' : 'note',
        text: e.text,
        when: e.time ? `${day} · ${formatHHMM(e.time, h24)}` : day,
        sortKey: `${e.date}T${e.time ?? '00:00'}`,
        onClick: () => {
          set({ calendarDate: e.date });
          go('calendar');
        },
      });
    }
    for (const a of alarms) {
      const next = nextRing(a, now);
      if (!next || next.getTime() - now.getTime() > 86_400_000) continue;
      const d = toISODate(next);
      out.push({
        key: a.id,
        kind: 'alarm',
        text: a.label || 'Alarm',
        when: `${relativeDay(d, today)} · ${formatTime(next, h24)}`,
        sortKey: `${d}T${a.time}`,
        onClick: () => {
          set({ focusTab: 'alarms' });
          go('focus');
        },
      });
    }
    return out.sort((a, b) => a.sortKey.localeCompare(b.sortKey)).slice(0, 5);
  }, [entries, alarms, today, horizon, nowHHMM, h24, now, set, go]);

  const Icon = { reminder: Bell, note: StickyNote, alarm: AlarmClock };

  return (
    <section className="card" aria-labelledby="up-title">
      <div className="card-head">
        <h2 className="card-title" id="up-title">
          Upcoming
        </h2>
        <span className="spacer" />
        <button
          className="link"
          onClick={() => {
            set({ calendarDate: today });
            go('calendar');
          }}
        >
          Calendar <ArrowRight size={14} />
        </button>
      </div>
      <div className="card-body">
        {items.map((it) => {
          const I = Icon[it.kind];
          return (
            <button key={it.key} className="up-row" onClick={it.onClick}>
              <span className="up-icon" aria-hidden>
                <I size={15} />
              </span>
              <span className="up-main">
                <span className="truncate" style={{ display: 'block' }}>
                  {it.text}
                </span>
                <span className="up-when">{it.when}</span>
              </span>
            </button>
          );
        })}
        {!items.length && (
          <div className="empty" style={{ padding: '14px 10px' }}>
            <span className="empty-text">No reminders or alarms in the next 7 days.</span>
            <button
              className="btn sm"
              onClick={() => {
                set({ calendarDate: today });
                go('calendar');
              }}
            >
              <CalendarPlus size={15} /> Add a reminder
            </button>
          </div>
        )}
        <div className="muted small" style={{ padding: '10px 10px 0', borderTop: '1px solid var(--border)', marginTop: 8 }}>
          Focus today: <b style={{ color: 'var(--text)' }}>{plural(focusToday.sessions, 'session')}</b> ·{' '}
          {focusToday.minutes} min
        </div>
      </div>
    </section>
  );
}

function MiniRing({ ratio }: { ratio: number }) {
  const r = 7;
  const c = 2 * Math.PI * r;
  return (
    <svg className="mini-ring" width="18" height="18" viewBox="0 0 18 18" aria-hidden>
      <circle cx="9" cy="9" r={r} fill="none" stroke="var(--track)" strokeWidth="2.5" />
      <circle
        cx="9"
        cy="9"
        r={r}
        fill="none"
        stroke="var(--accent)"
        strokeWidth="2.5"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - ratio)}
        strokeLinecap="round"
        transform="rotate(-90 9 9)"
      />
    </svg>
  );
}

function WeekStrip({ today }: { today: string }) {
  const goals = useApp((s) => s.goals);
  const tasks = useApp((s) => s.tasks);
  const weekStartsOn = useApp((s) => s.settings.weekStartsOn);
  const go = useApp((s) => s.go);
  const week = startOfWeek(today, weekStartsOn);
  const list = goals.filter((g) => g.weekStart === week);
  return (
    <div className="week-strip" aria-label="This week's goals">
      <span className="section-label">This week</span>
      {list.slice(0, 4).map((g) => {
        const p = goalProgress(g, tasks);
        return (
          <button key={g.id} className="goal-pill" onClick={() => go('goals')} title={g.title}>
            <MiniRing ratio={p.ratio} />
            <span className="gp-title">{g.title}</span>
            <span className="gp-count">{p.total ? `${p.done}/${p.total}` : p.complete ? 'Done' : '—'}</span>
          </button>
        );
      })}
      {list.length > 4 && (
        <button className="link" onClick={() => go('goals')}>
          +{list.length - 4} more
        </button>
      )}
      {!list.length && (
        <button className="link" onClick={() => go('goals')}>
          Set this week's goals <ArrowRight size={14} />
        </button>
      )}
    </div>
  );
}

export function TodayView() {
  const now = useNow('minute');
  const h24 = useApp((s) => s.settings.clock24h);
  const updateSettings = useApp((s) => s.updateSettings);
  const today = todayISO(now);
  const quote = useMemo(() => quoteFor(now), [today]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="today-page" data-testid="today">
      <div className="today-date">{formatDateLong(today)}</div>
      <TileClock now={now} h24={h24} onToggle={() => void updateSettings({ clock24h: !h24 })} />
      <p className="quote" data-testid="quote">
        “{quote.text}”{quote.by && <span className="quote-by">{quote.by}</span>}
      </p>
      <FocusCta />
      <div className="today-grid">
        <Priorities today={today} />
        <Upcoming now={now} />
      </div>
      <WeekStrip today={today} />
    </div>
  );
}
