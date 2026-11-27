import { useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  Globe,
  ListChecks,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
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

/** Below this window width the sidebar is always a rail; expanding opens it over the content. */
export const NARROW_QUERY = '(max-width: 899px)';

export function useNarrow() {
  const [narrow, setNarrow] = useState(() => window.matchMedia(NARROW_QUERY).matches);
  useEffect(() => {
    const mq = window.matchMedia(NARROW_QUERY);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

interface Tip {
  label: string;
  hint?: string;
  x: number;
  y: number;
}

/** Hover / keyboard-focus label for icon-only rail items. */
function useRailTips(enabled: boolean) {
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    if (!enabled) setTip(null);
  }, [enabled]);
  const bind = (label: string, hint?: string) => {
    const show = (el: HTMLElement) => {
      if (!enabled) return;
      const r = el.getBoundingClientRect();
      const rail = el.closest('.sidebar')?.getBoundingClientRect().right ?? r.right;
      setTip({ label, hint, x: rail + 8, y: r.top + r.height / 2 });
    };
    return {
      onMouseEnter: (e: React.MouseEvent<HTMLElement>) => show(e.currentTarget),
      onMouseLeave: () => setTip(null),
      // Only for keyboard focus, so a mouse click doesn't leave a tooltip behind.
      onFocus: (e: React.FocusEvent<HTMLElement>) => {
        if (e.currentTarget.matches(':focus-visible')) show(e.currentTarget);
      },
      onBlur: () => setTip(null),
    };
  };
  return { tip, bind, hide: () => setTip(null) };
}

function MiniTimer({ bind }: { bind: ReturnType<typeof useRailTips>['bind'] }) {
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
      {items.map((it) => {
        const name = `${it.label}${it.paused ? ' · paused' : ''}`;
        return (
          <button
            key={it.key}
            className={`mini-timer${it.paused ? ' paused' : ''}`}
            onClick={() => {
              set({ focusTab: it.tab, navOverlay: false });
              go('focus');
            }}
            aria-label={`${name}, ${it.time}. Open focus.`}
            {...bind(`${name} · ${it.time}`)}
          >
            <span className="mt-dot" aria-hidden />
            <span className="mt-text">
              <span className="mt-label">{name}</span>
              <span className="mt-time">{it.time}</span>
            </span>
          </button>
        );
      })}
    </>
  );
}

export function Sidebar({ collapsed, narrow }: { collapsed: boolean; narrow: boolean }) {
  const view = useApp((s) => s.view);
  const overlay = useApp((s) => s.navOverlay);
  const { go, set, toggleSidebar } = useApp.getState();
  const { tip, bind, hide } = useRailTips(collapsed);
  const ref = useRef<HTMLElement>(null);

  const open = (v: View) => {
    hide();
    set({ navOverlay: false });
    go(v);
  };

  const expanded = !collapsed;
  const toggleLabel = narrow ? (overlay ? 'Close sidebar' : 'Open sidebar') : expanded ? 'Collapse sidebar' : 'Expand sidebar';

  return (
    <aside
      ref={ref}
      id="sidebar"
      className={`sidebar ${collapsed ? 'collapsed' : 'expanded'}${overlay && narrow ? ' overlay' : ''}`}
      aria-label="Main navigation"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          hide();
          if (overlay) set({ navOverlay: false });
        }
      }}
      onBlur={(e) => {
        // Close the overlay when keyboard focus leaves the sidebar.
        if (overlay && !ref.current?.contains(e.relatedTarget as Node | null)) set({ navOverlay: false });
      }}
    >
      <div className="brand">
        <button
          className="sb-toggle"
          onClick={() => {
            hide();
            toggleSidebar();
          }}
          aria-label={toggleLabel}
          aria-expanded={narrow ? overlay : expanded}
          aria-controls="sidebar"
          data-testid="sidebar-toggle"
          {...bind(toggleLabel, 'Ctrl+B')}
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
        <span className="brand-id" aria-hidden={collapsed}>
          <span className="brand-mark" aria-hidden />
          <span className="brand-name">Kairo</span>
        </span>
      </div>

      <nav className="nav">
        <button
          className="nav-item"
          onClick={() => {
            hide();
            set({ quickAdd: { defaults: {} }, navOverlay: false });
          }}
          aria-label="New task"
          {...bind('New task', 'Ctrl+N')}
        >
          <Plus size={18} aria-hidden />
          <span className="nav-label">New task</span>
        </button>
        <div className="nav-sep" />
        {NAV.map((n) => (
          <button
            key={n.id}
            className={`nav-item${view === n.id ? ' active' : ''}`}
            aria-current={view === n.id ? 'page' : undefined}
            onClick={() => open(n.id)}
            aria-label={n.label}
            data-nav={n.id}
            {...bind(n.label, `Ctrl+${n.key}`)}
          >
            <n.icon size={18} aria-hidden />
            <span className="nav-label">{n.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-foot">
        <MiniTimer bind={bind} />
        <button
          className={`nav-item${view === 'settings' ? ' active' : ''}`}
          aria-current={view === 'settings' ? 'page' : undefined}
          onClick={() => open('settings')}
          aria-label="Settings"
          data-nav="settings"
          {...bind('Settings', 'Ctrl+,')}
        >
          <SettingsIcon size={18} aria-hidden />
          <span className="nav-label">Settings</span>
        </button>
      </div>

      {tip && (
        <div className="nav-tip" role="tooltip" style={{ left: tip.x, top: tip.y }} data-testid="nav-tip">
          <span>{tip.label}</span>
          {tip.hint && <kbd className="kbd">{tip.hint}</kbd>}
        </div>
      )}
    </aside>
  );
}
