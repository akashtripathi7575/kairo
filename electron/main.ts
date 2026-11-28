// Kairo — Electron main process.
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  powerMonitor,
  screen,
  shell,
  Tray,
  type Rectangle,
} from 'electron';
import path from 'node:path';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { Store } from './db';
import { Scheduler } from './scheduler';
import type { AlertEvent, Bootstrap, PomodoroPhase, Settings, ThemeChrome, TimerState } from '../shared/types';
import { todayISO } from '../shared/dates';

// ---------- command line ----------
const argv = process.argv;
const argValue = (name: string) => argv.find((a) => a.startsWith(`--${name}=`))?.split('=').slice(1).join('=');
const dataDirArg = argValue('data-dir');
const isE2E = argv.includes('--e2e');
const startHidden = argv.includes('--hidden');
const devUrl = process.env.KAIRO_DEV_URL;

if (dataDirArg) app.setPath('userData', path.resolve(dataDirArg));
// Windows ties the taskbar icon to this ID. Unpackaged runs (npm run dev, tests on dist/) execute
// electron.exe, so they get their own ID; otherwise the taskbar caches Electron's icon for Kairo.
const APP_ID = 'com.akashtripathi.kairo';
app.setAppUserModelId(app.isPackaged ? APP_ID : `${APP_ID}.dev`);
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

let win: BrowserWindow | null = null;
let tray: Tray | null = null;
let store: Store;
let scheduler: Scheduler;
let isQuitting = false;
let hintedTray = false;
const activeAlerts = new Map<string, AlertEvent>();
const notifications = new Set<Notification>();

interface AlertLogEntry extends AlertEvent {
  windowMinimized: boolean;
  windowVisible: boolean;
  notificationShown?: boolean;
  notificationFailed?: string;
  sound?: { ok: boolean; detail?: string };
}
const alertLog: AlertLogEntry[] = [];

const assetPath = (name: string) => path.join(app.getAppPath(), 'assets', name);

function send(channel: string, payload: unknown) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

// ---------- alerts ----------
function fireAlert(a: Omit<AlertEvent, 'id' | 'at'>): AlertEvent {
  const alert: AlertEvent = { ...a, id: randomUUID(), at: Date.now() };
  const entry: AlertLogEntry = {
    ...alert,
    windowMinimized: !!win?.isMinimized(),
    windowVisible: !!win?.isVisible(),
  };
  alertLog.push(entry);
  if (alertLog.length > 200) alertLog.shift();
  if (alert.ringing) activeAlerts.set(alert.id, alert);

  const settings = store.getSettings();
  if (Notification.isSupported()) {
    const n = new Notification({
      title: alert.title,
      body: alert.body,
      // Kairo plays its own chime when sound is on.
      silent: settings.sound,
      icon: assetPath('icon.png'),
      timeoutType: alert.ringing ? 'never' : 'default',
    });
    notifications.add(n);
    n.on('show', () => (entry.notificationShown = true));
    n.on('failed', (_e, err) => (entry.notificationFailed = String(err)));
    n.on('click', () => {
      showWindow();
      if (alert.kind === 'reminder') send('nav:go', 'calendar');
      else if (alert.kind !== 'info') send('nav:go', 'focus');
    });
    n.on('close', () => notifications.delete(n));
    n.show();
    setTimeout(() => notifications.delete(n), 10 * 60_000);
  }
  if (win && !win.isFocused()) win.flashFrame(true);
  send('alert:new', alert);
  updateTray();
  return alert;
}

function closeAlert(id: string) {
  activeAlerts.delete(id);
  send('alert:closed', id);
  if (!activeAlerts.size && win) win.flashFrame(false);
}

// ---------- window ----------
interface WindowState {
  bounds?: Rectangle;
  maximized?: boolean;
}

function visibleBounds(b?: Rectangle): Rectangle | undefined {
  if (!b) return undefined;
  const area = screen.getDisplayMatching(b).workArea;
  const overlapX = Math.min(b.x + b.width, area.x + area.width) - Math.max(b.x, area.x);
  const overlapY = Math.min(b.y + b.height, area.y + area.height) - Math.max(b.y, area.y);
  if (overlapX < 120 || overlapY < 80) return undefined;
  return {
    ...b,
    width: Math.min(b.width, area.width),
    height: Math.min(b.height, area.height),
  };
}

function createWindow() {
  const saved = store.getKV<WindowState>('window', {});
  const chrome = store.getKV<ThemeChrome>('chrome', { bg: '#ffffff', fg: '#18181b' });
  const bounds = visibleBounds(saved.bounds);
  const area = screen.getPrimaryDisplay().workAreaSize;

  win = new BrowserWindow({
    width: Math.min(1280, Math.max(900, Math.round(area.width * 0.72))),
    height: Math.min(840, Math.max(620, Math.round(area.height * 0.82))),
    minWidth: 720,
    minHeight: 520,
    show: false,
    title: 'Kairo',
    backgroundColor: chrome.bg,
    icon: assetPath('icon.png'),
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: chrome.bg, symbolColor: chrome.fg, height: 40 },
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: true,
    },
  });

  // Re-apply saved outer bounds after creation; constructor sizes drift with a hidden title bar.
  if (bounds) win.setBounds(bounds);

  // Point the taskbar button (and "pin to taskbar") at Kairo.exe's own icon, so Windows never
  // falls back to a cached Electron icon for this app ID.
  if (app.isPackaged && process.platform === 'win32') {
    win.setAppDetails({
      appId: APP_ID,
      appIconPath: process.execPath,
      appIconIndex: 0,
      relaunchCommand: `"${process.execPath}"`,
      relaunchDisplayName: 'Kairo',
    });
  }

  win.once('ready-to-show', () => {
    if (saved.maximized) win?.maximize();
    if (!startHidden) win?.show();
  });

  // Persist bounds only when they really changed. Changes within a few pixels of what was saved are
  // DPI rounding noise; re-saving them would creep the window size on every launch.
  let lastSaved: WindowState = { bounds, maximized: !!saved.maximized };
  const near = (a?: Rectangle, b?: Rectangle) =>
    !!a && !!b && (['x', 'y', 'width', 'height'] as const).every((k) => Math.abs(a[k] - b[k]) <= 3);
  const saveState = () => {
    if (!win || win.isDestroyed() || win.isMinimized()) return;
    const next: WindowState = { bounds: win.getNormalBounds(), maximized: win.isMaximized() };
    if (near(next.bounds, lastSaved.bounds) && next.maximized === lastSaved.maximized) return;
    store.setKV('window', next);
    lastSaved = next;
  };
  let saveTimer: NodeJS.Timeout | undefined;
  const queueSave = () => {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveState, 400);
  };
  win.on('resize', queueSave);
  win.on('move', queueSave);
  win.on('maximize', queueSave);
  win.on('unmaximize', queueSave);
  win.on('focus', () => win?.flashFrame(false));

  win.on('close', (e) => {
    saveState();
    if (!isQuitting && store.getSettings().closeToTray) {
      e.preventDefault();
      win?.hide();
      if (!hintedTray && !store.getKV('trayHintShown', false)) {
        hintedTray = true;
        store.setKV('trayHintShown', true);
        if (Notification.isSupported()) {
          new Notification({
            title: 'Kairo is still running',
            body: 'Timers and alarms keep working. Open Kairo from the system tray.',
            silent: true,
            icon: assetPath('icon.png'),
          }).show();
        }
      }
    }
  });
  win.on('closed', () => (win = null));

  // Security: no navigation away from the app, external links open in the browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (devUrl && url.startsWith(devUrl)) return;
    e.preventDefault();
  });

  // Minimal context menu with spelling suggestions for notes and the journal.
  win.webContents.on('context-menu', (_e, params) => {
    const items: Electron.MenuItemConstructorOptions[] = [];
    if (params.misspelledWord) {
      for (const s of params.dictionarySuggestions.slice(0, 5)) {
        items.push({ label: s, click: () => win?.webContents.replaceMisspelling(s) });
      }
      items.push({
        label: 'Add to dictionary',
        click: () => win?.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
      });
      items.push({ type: 'separator' });
    }
    if (params.isEditable) {
      items.push({ role: 'undo' }, { role: 'redo' }, { type: 'separator' });
      items.push({ role: 'cut' }, { role: 'copy' }, { role: 'paste' }, { role: 'selectAll' });
    } else if (params.selectionText) {
      items.push({ role: 'copy' });
    }
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win! });
  });

  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  if (devUrl) {
    win.webContents.on('before-input-event', (_e, input) => {
      if (input.key === 'F12' && input.type === 'keyDown') win?.webContents.toggleDevTools();
    });
  }
}

// ---------- tray ----------
function fmtRemaining(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

function trayLabel(state: TimerState) {
  const p = state.pomodoro;
  const c = state.countdown;
  const parts: string[] = [];
  if (p.status !== 'idle') {
    const ms = p.status === 'running' && p.endsAt ? p.endsAt - Date.now() : p.remainingMs;
    const name = p.phase === 'focus' ? 'Focus' : 'Break';
    parts.push(`${name} ${fmtRemaining(ms)}${p.status === 'paused' ? ' (paused)' : ''}`);
  }
  if (c.status === 'running' || c.status === 'paused') {
    const ms = c.status === 'running' && c.endsAt ? c.endsAt - Date.now() : c.remainingMs;
    parts.push(`Timer ${fmtRemaining(ms)}`);
  }
  return parts.length ? `Kairo · ${parts.join(' · ')}` : 'Kairo';
}

function updateTray() {
  if (!tray || tray.isDestroyed()) return;
  const state = scheduler.state;
  const p = state.pomodoro;
  tray.setToolTip(trayLabel(state));
  const focusItem: Electron.MenuItemConstructorOptions =
    p.status === 'running'
      ? { label: 'Pause focus', click: () => broadcastState(scheduler.pomodoroPause()) }
      : p.status === 'paused'
        ? { label: 'Resume focus', click: () => broadcastState(scheduler.pomodoroResume()) }
        : { label: 'Start focus', click: () => broadcastState(scheduler.pomodoroStart({ phase: 'focus' })) };
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'Open Kairo', click: showWindow },
      { type: 'separator' },
      focusItem,
      { type: 'separator' },
      {
        label: 'Quit Kairo',
        click: () => {
          isQuitting = true;
          app.quit();
        },
      },
    ]),
  );
}

function createTray() {
  const img = nativeImage.createFromPath(assetPath('tray.png'));
  tray = new Tray(img.isEmpty() ? nativeImage.createEmpty() : img);
  tray.on('click', showWindow);
  updateTray();
  // Keep the tooltip countdown roughly current without rebuilding the menu every tick.
  setInterval(() => tray && !tray.isDestroyed() && tray.setToolTip(trayLabel(scheduler.state)), 5000);
}

function broadcastState(state: TimerState) {
  send('timer:state', state);
  updateTray();
  return state;
}

function applyLoginItem(settings: Settings) {
  if (!app.isPackaged || isE2E) return;
  app.setLoginItemSettings({ openAtLogin: settings.launchAtLogin, args: ['--hidden'] });
}

// ---------- IPC ----------
function registerIpc() {
  const h = (channel: string, fn: (...args: any[]) => unknown) =>
    ipcMain.handle(channel, (_e, ...args) => fn(...args));

  h('app:bootstrap', (): Bootstrap => ({
    tasks: store.listTasks(),
    goals: store.listGoals(),
    entries: store.listEntries(),
    notes: store.listNotes(),
    journal: store.listJournal(),
    alarms: store.listAlarms(),
    cities: store.listCities(),
    settings: store.getSettings(),
    timers: scheduler.snapshot(),
    focusToday: store.focusStats(),
    dataDir: app.getPath('userData'),
    version: app.getVersion(),
    pendingAlerts: [...activeAlerts.values()],
  }));
  h('app:openDataFolder', () => shell.openPath(app.getPath('userData')));
  h('app:exportBackup', async () => {
    const res = await dialog.showSaveDialog(win!, {
      title: 'Export Kairo backup',
      defaultPath: path.join(app.getPath('documents'), `kairo-backup-${todayISO()}.json`),
      filters: [{ name: 'JSON', extensions: ['json'] }],
    });
    if (res.canceled || !res.filePath) return null;
    fs.writeFileSync(res.filePath, JSON.stringify(store.exportAll(), null, 2), 'utf8');
    return res.filePath;
  });
  h('app:setChrome', (chrome: ThemeChrome) => {
    store.setKV('chrome', chrome);
    if (win && !win.isDestroyed()) {
      win.setBackgroundColor(chrome.bg);
      try {
        win.setTitleBarOverlay({ color: chrome.bg, symbolColor: chrome.fg, height: 40 });
      } catch {
        /* overlay not supported */
      }
    }
  });
  h('app:testAlert', () =>
    fireAlert({ kind: 'info', title: 'Notifications are on', body: 'This is how Kairo alerts will look.', ringing: false }),
  );

  h('tasks:create', (input) => store.createTask(input));
  h('tasks:update', (id, patch) => store.updateTask(id, patch));
  h('tasks:remove', (id) => store.removeTask(id));

  h('goals:create', (input) => store.createGoal(input));
  h('goals:update', (id, patch) => store.updateGoal(id, patch));
  h('goals:remove', (id) => {
    store.removeGoal(id);
    return store.listTasks();
  });

  h('entries:create', (input) => store.createEntry(input));
  h('entries:update', (id, patch) => store.updateEntry(id, patch));
  h('entries:remove', (id) => store.removeEntry(id));

  h('notes:create', (patch) => store.createNote(patch));
  h('notes:update', (id, patch) => store.updateNote(id, patch));
  h('notes:remove', (id) => store.removeNote(id));

  h('journal:get', (date) => store.getJournal(date));
  h('journal:save', (date, body) => store.saveJournal(date, body));
  h('journal:list', (query) => store.listJournal(query));

  h('alarms:create', (input) => store.createAlarm(input));
  h('alarms:update', (id, patch) => store.updateAlarm(id, patch));
  h('alarms:remove', (id) => store.removeAlarm(id));

  h('cities:set', (cities) => store.setCities(cities));

  h('settings:update', (patch: Partial<Settings>) => {
    const before = store.getSettings();
    const next = store.updateSettings(patch);
    if (before.launchAtLogin !== next.launchAtLogin) applyLoginItem(next);
    scheduler.settingsChanged();
    return next;
  });

  h('focus:today', () => store.focusStats());

  h('pomodoro:start', (opts?: { phase?: PomodoroPhase; taskId?: string | null }) =>
    broadcastState(scheduler.pomodoroStart(opts ?? {})),
  );
  h('pomodoro:pause', () => broadcastState(scheduler.pomodoroPause()));
  h('pomodoro:resume', () => broadcastState(scheduler.pomodoroResume()));
  h('pomodoro:reset', () => broadcastState(scheduler.pomodoroReset()));
  h('pomodoro:skip', () => broadcastState(scheduler.pomodoroSkip()));
  h('pomodoro:setPhase', (phase: PomodoroPhase) => broadcastState(scheduler.pomodoroSetPhase(phase)));
  h('pomodoro:setTask', (taskId: string | null) => broadcastState(scheduler.pomodoroSetTask(taskId)));

  h('countdown:start', (ms: number, label?: string) => broadcastState(scheduler.countdownStart(ms, label)));
  h('countdown:pause', () => broadcastState(scheduler.countdownPause()));
  h('countdown:resume', () => broadcastState(scheduler.countdownResume()));
  h('countdown:reset', () => broadcastState(scheduler.countdownReset()));
  h('countdown:add', (ms: number) => broadcastState(scheduler.countdownAdd(ms)));

  h('alerts:dismiss', (id: string) => closeAlert(id));
  h('alerts:snooze', (id: string, minutes: number, alert?: AlertEvent) => {
    const a = activeAlerts.get(id) ?? alert;
    if (a) scheduler.snooze(a, minutes);
    closeAlert(id);
  });
  h('alerts:played', (id: string, info: { ok: boolean; detail?: string }) => {
    const entry = alertLog.find((a) => a.id === id);
    if (entry) entry.sound = info;
  });
}

// ---------- lifecycle ----------
app.on('second-instance', () => showWindow());

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  store = new Store(app.getPath('userData'));
  try {
    store.dailyBackup(app.getPath('userData'));
  } catch (e) {
    console.error('Backup failed', e);
  }

  scheduler = new Scheduler(store, {
    emitState: (state) => broadcastState(state),
    alert: fireAlert,
    focusLogged: () => send('focus:stats', store.focusStats()),
    entriesChanged: () => send('entries:changed', store.listEntries()),
    alarmsChanged: () => send('alarms:changed', store.listAlarms()),
  });

  registerIpc();
  createWindow();
  createTray();
  applyLoginItem(store.getSettings());

  powerMonitor.on('resume', () => scheduler.tick());

  if (isE2E) {
    (globalThis as any).__kairo = {
      alertLog,
      activeAlerts,
      store,
      scheduler,
      getWindow: () => win,
      quit: () => {
        isQuitting = true;
        app.quit();
      },
    };
  }
});

app.on('before-quit', () => {
  isQuitting = true;
});

app.on('will-quit', () => {
  scheduler?.dispose();
  store?.close();
});

app.on('window-all-closed', () => {
  // Stay alive in the tray when close-to-tray is on; the close handler decides.
  if (!store.getSettings().closeToTray || isQuitting) app.quit();
});

app.on('activate', () => {
  if (!win) createWindow();
  else showWindow();
});
