import { useEffect, useLayoutEffect, useRef } from 'react';
import { useApp, type View } from './store';
import { api } from './api';
import { resolveTheme } from './lib/themes';
import { todayISO } from '@shared/dates';
import { Sidebar, NAV, useNarrow } from './components/Sidebar';
import { AlertCenter, Toast } from './components/AlertCenter';
import { TaskDialog } from './components/TaskDialog';
import { Dialog } from './components/Dialog';
import { TodayView } from './views/Today';
import { TasksView } from './views/Tasks';
import { FocusView } from './views/Focus';
import { CalendarView } from './views/Calendar';
import { GoalsView } from './views/Goals';
import { JournalView } from './views/Journal';
import { NotesView } from './views/Notes';
import { ClockView } from './views/Clock';
import { SettingsView } from './views/Settings';

const VIEWS: Record<View, () => React.JSX.Element | null> = {
  today: TodayView,
  tasks: TasksView,
  focus: FocusView,
  calendar: CalendarView,
  goals: GoalsView,
  journal: JournalView,
  notes: NotesView,
  clock: ClockView,
  settings: SettingsView,
};

function useTheme() {
  const theme = useApp((s) => s.settings.theme);
  const ready = useApp((s) => s.ready);
  useLayoutEffect(() => {
    const apply = () => {
      const resolved = resolveTheme(theme);
      document.documentElement.dataset.theme = resolved;
      const cs = getComputedStyle(document.documentElement);
      const bg = cs.getPropertyValue('--bg').trim() || '#ffffff';
      const fg = cs.getPropertyValue('--text').trim() || '#17171a';
      if (ready) void api.setChrome({ bg, fg });
    };
    apply();
    if (theme !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme, ready]);
}

const isTyping = (el: EventTarget | null) => {
  const t = el as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
};

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useApp.getState();
      const mod = e.ctrlKey || e.metaKey;
      if (mod && !e.shiftKey && !e.altKey) {
        const nav = NAV.find((n) => n.key === e.key);
        if (nav) {
          e.preventDefault();
          s.go(nav.id);
          return;
        }
        if (e.key === ',') {
          e.preventDefault();
          s.go('settings');
          return;
        }
        if (e.key.toLowerCase() === 'n') {
          e.preventDefault();
          s.set({ quickAdd: { defaults: {} }, editingTaskId: null });
          return;
        }
        if (e.key.toLowerCase() === 'j') {
          e.preventDefault();
          s.set({ journalDate: todayISO(), view: 'journal' });
          return;
        }
        if (e.key === '/') {
          e.preventDefault();
          s.set({ shortcutsOpen: true });
          return;
        }
        if (e.key.toLowerCase() === 'b') {
          e.preventDefault();
          s.toggleSidebar();
          return;
        }
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        const p = s.timers?.pomodoro;
        if (p?.status === 'running') void s.timer(api.pomodoro.pause);
        else if (p?.status === 'paused') void s.timer(api.pomodoro.resume);
        else void s.startFocus();
        return;
      }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        s.go('notes');
        void s.addNote();
        return;
      }
      if (!mod && !e.altKey && e.key === '?' && !isTyping(e.target)) {
        e.preventDefault();
        s.set({ shortcutsOpen: true });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

const SHORTCUTS: Array<[string[], string]> = [
  [['Ctrl', 'N'], 'New task'],
  [['Ctrl', 'Shift', 'F'], 'Start or pause focus'],
  [['Ctrl', 'J'], "Today's journal"],
  [['Ctrl', 'Shift', 'N'], 'New note'],
  [['Ctrl', '1 – 8'], 'Go to a section'],
  [['Ctrl', 'B'], 'Collapse or expand the sidebar'],
  [['Ctrl', ','], 'Settings'],
  [['Ctrl', '/'], 'Keyboard shortcuts'],
  [['1 – 4'], 'Move a focused matrix task to a quadrant'],
  [['Esc'], 'Close a dialog'],
];

function ShortcutsDialog() {
  const open = useApp((s) => s.shortcutsOpen);
  const set = useApp((s) => s.set);
  return (
    <Dialog open={open} onClose={() => set({ shortcutsOpen: false })} title="Keyboard shortcuts" width={440}>
      <div className="shortcut-list">
        {SHORTCUTS.map(([keys, label]) => (
          <div key={label} style={{ display: 'contents' }}>
            <span className="keys">
              {keys.map((k) => (
                <kbd key={k} className="kbd">
                  {k}
                </kbd>
              ))}
            </span>
            <span>{label}</span>
          </div>
        ))}
      </div>
    </Dialog>
  );
}

export function App() {
  const ready = useApp((s) => s.ready);
  const view = useApp((s) => s.view);
  const collapsedPref = useApp((s) => s.settings.sidebarCollapsed);
  const overlay = useApp((s) => s.navOverlay);
  const scrollRef = useRef<HTMLDivElement>(null);
  const narrow = useNarrow();
  const rail = narrow || collapsedPref;
  useTheme();
  useShortcuts();

  useEffect(() => {
    if (!narrow && overlay) useApp.getState().set({ navOverlay: false });
  }, [narrow, overlay]);

  useEffect(() => {
    void useApp.getState().init();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [view]);

  // A separate element while loading, so the saved sidebar width applies without animating in.
  if (!ready) return <div key="boot" className="boot" aria-busy="true" />;

  const Current = VIEWS[view];
  const showOverlay = narrow && overlay;
  return (
    <div
      key="app"
      className={`app${rail ? ' rail' : ''}`}
      data-sidebar={rail ? (showOverlay ? 'overlay' : 'rail') : 'expanded'}
    >
      <Sidebar collapsed={rail && !showOverlay} narrow={narrow} />
      {showOverlay && <div className="nav-scrim" onMouseDown={() => useApp.getState().set({ navOverlay: false })} />}
      <main className="main" aria-label={NAV.find((n) => n.id === view)?.label ?? 'Settings'}>
        <div className="topbar" />
        <div className="scroll" ref={scrollRef} data-view={view}>
          <Current />
        </div>
      </main>
      <AlertCenter />
      <Toast />
      <TaskDialog />
      <ShortcutsDialog />
    </div>
  );
}
