import {
  BookOpen,
  CalendarDays,
  Globe,
  ListChecks,
  NotebookPen,
  Plus,
  Settings as SettingsIcon,
  Sun,
  Target,
  Timer,
  type LucideIcon,
} from 'lucide-react';
import { useApp, type View } from '../store';
import { useRemaining } from '../hooks';
import { formatMs } from '../lib/format';

export const NAV: Array<{ id: View; label: string; icon: LucideIcon; key: string }> = [
  { id: 'today', label: 'Today', icon: Sun, key: '1' },
  { id: 'tasks', label: 'Tasks', icon: ListChecks, key: '2' },
  { id: 'focus', label: 'Focus', icon: Timer, key: '3' },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays, key: '4' },
  { id: 'goals', label: 'Weekly goals', icon: Target, key: '5' },
  { id: 'journal', label: 'Journal', icon: BookOpen, key: '6' },
  { id: 'notes', label: 'Notes', icon: NotebookPen, key: '7' },
  { id: 'clock', label: 'World clock', icon: Globe, key: '8' },
];

function MiniTimer() {
  const timers = useApp((s) => s.timers);
  const go = useApp((s) => s.go);
  const set = useApp((s) => s.set);
  const p = timers?.pomodoro;
  const c = timers?.countdown;
  const pRem = useRemaining(p?.status ?? 'idle', p?.endsAt ?? null, p?.remainingMs ?? 0);
  const cRem = useRemaining(c?.status ?? 'idle', c?.endsAt ?? null, c?.remainingMs ?? 0);
  if (!p || !c) return null;

  const items: Array<{ key: string; label: string; time: string; paused: boolean; tab: 'pomodoro' | 'timer' }> = [];
  if (p.status !== 'idle') {
    items.push({
      key: 'p',
      label: p.phase === 'focus' ? 'Focus' : p.phase === 'short' ? 'Short break' : 'Long break',
      time: formatMs(pRem),
      paused: p.status === 'paused',
      tab: 'pomodoro',
    });
  }
  if (c.status === 'running' || c.status === 'paused') {
    items.push({ key: 'c', label: c.label || 'Timer', time: formatMs(cRem), paused: c.status === 'paused', tab: 'timer' });
  }
  return (
    <>
      {items.map((it) => (
        <button
          key={it.key}
          className={`mini-timer${it.paused ? ' paused' : ''}`}
          onClick={() => {
            set({ focusTab: it.tab });
            go('focus');
          }}
          aria-label={`${it.label} ${it.time}${it.paused ? ', paused' : ''}. Open focus.`}
          title={`${it.label} · ${it.time}`}
        >
          <span className="mt-dot" aria-hidden />
          <span className="mt-text" style={{ minWidth: 0 }}>
            <div className="mt-label truncate">
              {it.label}
              {it.paused ? ' · paused' : ''}
            </div>
            <div className="mt-time">{it.time}</div>
          </span>
        </button>
      ))}
    </>
  );
}

export function Sidebar() {
  const view = useApp((s) => s.view);
  const go = useApp((s) => s.go);
  const set = useApp((s) => s.set);

  return (
    <aside className="sidebar" aria-label="Main navigation">
      <div className="brand">
        <span className="brand-mark" aria-hidden />
        <span className="brand-name">Kairo</span>
      </div>
      <nav className="nav">
        <button
          className="nav-item"
          onClick={() => set({ quickAdd: { defaults: {} } })}
          title="New task (Ctrl+N)"
          aria-label="New task"
        >
          <Plus size={18} />
          <span className="nav-label">New task</span>
        </button>
        <div className="nav-sep" />
        {NAV.map((n) => (
          <button
            key={n.id}
            className={`nav-item${view === n.id ? ' active' : ''}`}
            aria-current={view === n.id ? 'page' : undefined}
            onClick={() => go(n.id)}
            title={`${n.label} (Ctrl+${n.key})`}
            aria-label={n.label}
          >
            <n.icon size={18} />
            <span className="nav-label">{n.label}</span>
          </button>
        ))}
      </nav>
      <div className="sidebar-foot">
        <MiniTimer />
        <button
          className={`nav-item${view === 'settings' ? ' active' : ''}`}
          aria-current={view === 'settings' ? 'page' : undefined}
          onClick={() => go('settings')}
          title="Settings (Ctrl+,)"
          aria-label="Settings"
        >
          <SettingsIcon size={18} />
          <span className="nav-label">Settings</span>
        </button>
      </div>
    </aside>
  );
}
