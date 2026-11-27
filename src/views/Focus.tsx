import { useMemo, useState } from 'react';
import { AlarmClock, ChevronDown, ChevronRight, Pause, Play, Plus, RotateCcw, SkipForward, Trash2 } from 'lucide-react';
import { useApp, type FocusTab } from '../store';
import { useNow, useRemaining, useToday } from '../hooks';
import { api } from '../api';
import { formatHHMM, formatMs, plural, repeatLabel } from '../lib/format';
import { compareTasks, isTodayTask } from '../lib/tasks';
import { nextRing, untilLabel } from '../lib/alarms';
import type { PomodoroPhase, Settings } from '@shared/types';

function Ring({ fraction, children }: { fraction: number; children: React.ReactNode }) {
  const r = 46;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring-wrap">
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle className="ring-track" cx="50" cy="50" r={r} fill="none" strokeWidth="2.5" />
        <circle
          className="ring-bar"
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - Math.max(0, Math.min(1, fraction)))}
        />
      </svg>
      <div className="ring-center">{children}</div>
    </div>
  );
}

function NumberField({
  label,
  value,
  min,
  max,
  onChange,
  suffix = 'min',
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  suffix?: string;
}) {
  const [text, setText] = useState(String(value));
  const commit = () => {
    const n = Math.round(Number(text));
    if (!Number.isFinite(n)) return setText(String(value));
    const v = Math.min(max, Math.max(min, n));
    setText(String(v));
    if (v !== value) onChange(v);
  };
  const id = `nf-${label.replace(/\W+/g, '-').toLowerCase()}`;
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <div className="num-input">
        <input
          id={id}
          className="input"
          type="number"
          min={min}
          max={max}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === 'Enter' && commit()}
        />
        <span className="muted small">{suffix}</span>
      </div>
    </div>
  );
}

const PHASES: Array<{ id: PomodoroPhase; label: string }> = [
  { id: 'focus', label: 'Focus' },
  { id: 'short', label: 'Short break' },
  { id: 'long', label: 'Long break' },
];

function Pomodoro() {
  const timers = useApp((s) => s.timers)!;
  const settings = useApp((s) => s.settings);
  const tasks = useApp((s) => s.tasks);
  const focusToday = useApp((s) => s.focusToday);
  const { timer, updateSettings } = useApp.getState();
  const today = useToday();
  const [showSettings, setShowSettings] = useState(false);
  const p = timers.pomodoro;
  const remaining = useRemaining(p.status, p.endsAt, p.remainingMs);
  const openTasks = useMemo(
    () =>
      tasks
        .filter((t) => !t.done)
        .sort((a, b) => Number(isTodayTask(b, today)) - Number(isTodayTask(a, today)) || compareTasks(a, b)),
    [tasks, today],
  );
  const set = (patch: Partial<Settings>) => void updateSettings(patch);
  const label = PHASES.find((x) => x.id === p.phase)!.label;

  return (
    <div className="focus-panel" data-testid="pomodoro">
      <div className="seg" role="group" aria-label="Phase">
        {PHASES.map((ph) => (
          <button
            key={ph.id}
            aria-pressed={p.phase === ph.id}
            onClick={() => p.phase !== ph.id && void timer(() => api.pomodoro.setPhase(ph.id))}
          >
            {ph.label}
          </button>
        ))}
      </div>

      <Ring fraction={p.durationMs ? remaining / p.durationMs : 0}>
        <div className="ring-time" data-testid="pomodoro-time" aria-live="off">
          {formatMs(remaining)}
        </div>
        <div className="ring-label">
          {label}
          {p.status === 'paused' ? ' · paused' : ''}
        </div>
        <div className="dots" aria-label={`${p.round} of ${settings.longBreakEvery} focus sessions this cycle`}>
          {Array.from({ length: settings.longBreakEvery }, (_, i) => (
            <i key={i} className={i < p.round ? 'on' : ''} />
          ))}
        </div>
      </Ring>

      <div className="timer-controls">
        <button
          className="icon-btn"
          aria-label="Reset"
          title="Reset"
          onClick={() => void timer(api.pomodoro.reset)}
          disabled={p.status === 'idle' && p.remainingMs === p.durationMs}
        >
          <RotateCcw size={18} />
        </button>
        {p.status === 'running' ? (
          <button className="btn primary lg" onClick={() => void timer(api.pomodoro.pause)} data-testid="pomodoro-toggle">
            <Pause size={18} /> Pause
          </button>
        ) : (
          <button
            className="btn primary lg"
            onClick={() => void timer(p.status === 'paused' ? api.pomodoro.resume : () => api.pomodoro.start({}))}
            data-testid="pomodoro-toggle"
          >
            <Play size={18} fill="currentColor" /> {p.status === 'paused' ? 'Resume' : `Start ${p.phase === 'focus' ? 'focus' : 'break'}`}
          </button>
        )}
        <button className="icon-btn" aria-label="Skip to next phase" title="Skip" onClick={() => void timer(api.pomodoro.skip)}>
          <SkipForward size={18} />
        </button>
      </div>

      <div className="task-pick">
        <label className="field-label" htmlFor="focus-task" style={{ whiteSpace: 'nowrap' }}>
          Working on
        </label>
        <select
          id="focus-task"
          className="select"
          value={p.taskId ?? ''}
          onChange={(e) => void timer(() => api.pomodoro.setTask(e.target.value || null))}
        >
          <option value="">Nothing specific</option>
          {openTasks.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
      </div>

      <div className="focus-meta">
        <span>
          Today <b>{plural(focusToday.sessions, 'session')}</b>
        </span>
        <span>
          Focused <b>{focusToday.minutes} min</b>
        </span>
      </div>

      <div className="card" style={{ width: '100%' }}>
        <button
          className="card-head"
          style={{ width: '100%', textAlign: 'left' }}
          onClick={() => setShowSettings(!showSettings)}
          aria-expanded={showSettings}
        >
          {showSettings ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          <span className="card-title">Timer settings</span>
          <span className="spacer" />
          <span className="muted small">
            {settings.focusMin} / {settings.shortBreakMin} / {settings.longBreakMin} min
          </span>
        </button>
        {showSettings && (
          <div style={{ padding: '8px 18px 18px', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="settings-grid">
              <NumberField label="Focus" value={settings.focusMin} min={1} max={180} onChange={(v) => set({ focusMin: v })} />
              <NumberField
                label="Short break"
                value={settings.shortBreakMin}
                min={1}
                max={60}
                onChange={(v) => set({ shortBreakMin: v })}
              />
              <NumberField
                label="Long break"
                value={settings.longBreakMin}
                min={1}
                max={90}
                onChange={(v) => set({ longBreakMin: v })}
              />
              <NumberField
                label="Long break every"
                value={settings.longBreakEvery}
                min={2}
                max={10}
                suffix="sessions"
                onChange={(v) => set({ longBreakEvery: v })}
              />
            </div>
            <label className="row" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                className="switch"
                checked={settings.autoStartBreaks}
                onChange={(e) => set({ autoStartBreaks: e.target.checked })}
              />
              Start breaks automatically
            </label>
            <label className="row" style={{ cursor: 'pointer' }}>
              <input
                type="checkbox"
                className="switch"
                checked={settings.autoStartFocus}
                onChange={(e) => set({ autoStartFocus: e.target.checked })}
              />
              Start the next focus session automatically
            </label>
          </div>
        )}
      </div>
    </div>
  );
}

const PRESETS = [1, 3, 5, 10, 15, 25, 45, 60];

function Countdown() {
  const timers = useApp((s) => s.timers)!;
  const timer = useApp((s) => s.timer);
  const c = timers.countdown;
  const remaining = useRemaining(c.status, c.endsAt, c.remainingMs);
  const initial = c.durationMs || 5 * 60_000;
  const [h, setH] = useState(String(Math.floor(initial / 3_600_000)));
  const [m, setM] = useState(String(Math.floor((initial % 3_600_000) / 60_000)));
  const [s, setS] = useState(String(Math.floor((initial % 60_000) / 1000)));
  const [label, setLabel] = useState(c.label);
  const active = c.status === 'running' || c.status === 'paused';
  const ms = (Number(h) || 0) * 3_600_000 + (Number(m) || 0) * 60_000 + (Number(s) || 0) * 1000;

  const start = (duration = ms) => {
    if (duration < 1000) return;
    void timer(() => api.countdown.start(duration, label.trim()));
  };

  if (active || c.status === 'finished') {
    return (
      <div className="focus-panel" data-testid="countdown">
        <Ring fraction={c.durationMs ? remaining / c.durationMs : 0}>
          <div className="ring-time" data-testid="countdown-time">
            {formatMs(remaining)}
          </div>
          <div className="ring-label">
            {c.status === 'finished' ? "Time's up" : c.label || 'Timer'}
            {c.status === 'paused' ? ' · paused' : ''}
          </div>
        </Ring>
        <div className="timer-controls">
          <button className="icon-btn" aria-label="Reset" title="Reset" onClick={() => void timer(api.countdown.reset)}>
            <RotateCcw size={18} />
          </button>
          {c.status === 'running' && (
            <button className="btn primary lg" onClick={() => void timer(api.countdown.pause)}>
              <Pause size={18} /> Pause
            </button>
          )}
          {c.status === 'paused' && (
            <button className="btn primary lg" onClick={() => void timer(api.countdown.resume)}>
              <Play size={18} fill="currentColor" /> Resume
            </button>
          )}
          {c.status === 'finished' && (
            <button className="btn primary lg" onClick={() => start(c.durationMs)}>
              <RotateCcw size={18} /> Restart
            </button>
          )}
          <button className="btn sm" onClick={() => void timer(() => api.countdown.add(60_000))}>
            +1 min
          </button>
          <button className="btn sm" onClick={() => void timer(() => api.countdown.add(5 * 60_000))}>
            +5 min
          </button>
        </div>
      </div>
    );
  }

  const field = (id: string, lab: string, value: string, setter: (v: string) => void, max: number) => (
    <div className="field">
      <input
        id={id}
        className="input"
        inputMode="numeric"
        value={value}
        onChange={(e) => setter(e.target.value.replace(/\D/g, '').slice(0, 2))}
        onBlur={() => setter(String(Math.min(max, Number(value) || 0)))}
        onKeyDown={(e) => e.key === 'Enter' && start()}
        aria-label={lab}
      />
      <label className="field-label" htmlFor={id}>
        {lab}
      </label>
    </div>
  );

  return (
    <div className="focus-panel" data-testid="countdown">
      <div className="hms">
        {field('cd-h', 'Hours', h, setH, 23)}
        <span className="sep">:</span>
        {field('cd-m', 'Minutes', m, setM, 59)}
        <span className="sep">:</span>
        {field('cd-s', 'Seconds', s, setS, 59)}
      </div>
      <div className="presets" role="group" aria-label="Presets">
        {PRESETS.map((p) => (
          <button
            key={p}
            className="btn sm"
            onClick={() => {
              setH(String(Math.floor(p / 60)));
              setM(String(p % 60));
              setS('0');
              start(p * 60_000);
            }}
          >
            {p >= 60 ? `${p / 60} h` : `${p} min`}
          </button>
        ))}
      </div>
      <div className="field" style={{ width: 'min(360px, 100%)' }}>
        <label className="field-label" htmlFor="cd-label">
          Label (optional)
        </label>
        <input
          id="cd-label"
          className="input"
          value={label}
          placeholder="e.g. Tea, Laundry, Stretch"
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && start()}
        />
      </div>
      <button className="btn primary lg" onClick={() => start()} disabled={ms < 1000} data-testid="countdown-start">
        <Play size={18} fill="currentColor" /> Start timer
      </button>
    </div>
  );
}

const DAYS = [
  { d: 1, s: 'M', l: 'Monday' },
  { d: 2, s: 'T', l: 'Tuesday' },
  { d: 3, s: 'W', l: 'Wednesday' },
  { d: 4, s: 'T', l: 'Thursday' },
  { d: 5, s: 'F', l: 'Friday' },
  { d: 6, s: 'S', l: 'Saturday' },
  { d: 0, s: 'S', l: 'Sunday' },
];

function Alarms() {
  const alarms = useApp((s) => s.alarms);
  const h24 = useApp((s) => s.settings.clock24h);
  const { addAlarm, updateAlarm, removeAlarm } = useApp.getState();
  const now = useNow('minute');
  const [time, setTime] = useState(() => {
    const d = new Date(now.getTime() + 60 * 60_000);
    return `${String(d.getHours()).padStart(2, '0')}:00`;
  });
  const [label, setLabel] = useState('');
  const [days, setDays] = useState<number[]>([]);

  const add = async () => {
    if (!/^\d{2}:\d{2}$/.test(time)) return;
    await addAlarm({ time, label: label.trim(), days });
    setLabel('');
    setDays([]);
  };

  return (
    <div data-testid="alarms">
      <div className="card" style={{ padding: 18, marginBottom: 18 }}>
        <div className="alarm-form">
          <div className="field">
            <label className="field-label" htmlFor="al-time">
              Time
            </label>
            <input
              id="al-time"
              type="time"
              className="input time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              data-testid="alarm-time"
            />
          </div>
          <div className="field" style={{ flex: '1 1 200px' }}>
            <label className="field-label" htmlFor="al-label">
              Label
            </label>
            <input
              id="al-label"
              className="input"
              value={label}
              placeholder="Alarm"
              onChange={(e) => setLabel(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void add()}
              data-testid="alarm-label"
            />
          </div>
          <div className="field">
            <span className="field-label">Repeat</span>
            <div className="day-chips" role="group" aria-label="Repeat on">
              {DAYS.map((d) => (
                <button
                  key={d.d}
                  aria-pressed={days.includes(d.d)}
                  aria-label={d.l}
                  title={d.l}
                  onClick={() => setDays(days.includes(d.d) ? days.filter((x) => x !== d.d) : [...days, d.d])}
                >
                  {d.s}
                </button>
              ))}
            </div>
          </div>
          <button className="btn primary" onClick={() => void add()} data-testid="alarm-add">
            <Plus size={16} /> Add alarm
          </button>
        </div>
      </div>

      {alarms.length > 0 ? (
        <div className="card" style={{ padding: 6 }}>
          {alarms.map((a) => {
            const next = nextRing(a, now);
            return (
              <div key={a.id} className={`alarm-row${a.enabled ? '' : ' off'}`} data-alarm-id={a.id}>
                <div className="alarm-time">{formatHHMM(a.time, h24)}</div>
                <div className="alarm-info">
                  <div className="truncate" style={{ fontWeight: 600 }}>
                    {a.label || 'Alarm'}
                  </div>
                  <div className="small muted">
                    {repeatLabel(a.days)}
                    {next ? ` · rings ${untilLabel(next, now)}` : ' · off'}
                  </div>
                </div>
                <div className="row-actions">
                  <button className="icon-btn sm danger" aria-label="Delete alarm" title="Delete" onClick={() => void removeAlarm(a.id)}>
                    <Trash2 size={16} />
                  </button>
                </div>
                <input
                  type="checkbox"
                  className="switch"
                  checked={a.enabled}
                  onChange={(e) => void updateAlarm(a.id, { enabled: e.target.checked })}
                  aria-label={`${a.label || 'Alarm'} at ${formatHHMM(a.time, h24)} ${a.enabled ? 'on' : 'off'}`}
                />
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty">
          <AlarmClock size={28} />
          <div className="empty-title">No alarms</div>
          <div className="empty-text">Set a time above. Alarms ring even when Kairo is minimized or in the tray.</div>
        </div>
      )}
    </div>
  );
}

const TABS: Array<{ id: FocusTab; label: string }> = [
  { id: 'pomodoro', label: 'Pomodoro' },
  { id: 'timer', label: 'Timer' },
  { id: 'alarms', label: 'Alarms' },
];

export function FocusView() {
  const tab = useApp((s) => s.focusTab);
  const set = useApp((s) => s.set);
  const timers = useApp((s) => s.timers);
  if (!timers) return null;
  return (
    <div className="page" data-testid="focus">
      <div className="page-head">
        <div>
          <h1 className="page-title">Focus</h1>
          <p className="page-sub">Timers and alarms keep running while Kairo is minimized.</p>
        </div>
        <span className="spacer" />
        <div className="seg" role="tablist" aria-label="Focus tools">
          {TABS.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => set({ focusTab: t.id })}
              data-testid={`tab-${t.id}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div role="tabpanel" aria-label={TABS.find((t) => t.id === tab)!.label}>
        {tab === 'pomodoro' && <Pomodoro />}
        {tab === 'timer' && <Countdown />}
        {tab === 'alarms' && <Alarms />}
      </div>
    </div>
  );
}
