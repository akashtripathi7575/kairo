# Kairo

A calm, minimal productivity app for Windows. Open it and you see what matters today: a desk clock, one quote, your priorities, and a **Start focus** button.

*Kairo* comes from *kairos*, the Greek word for "the right moment".

- Works fully offline. No account, no login, no network calls.
- Data lives in a local SQLite database on your PC.
- Timers, alarms and reminders keep working when the window is minimized or closed to the tray.

---

## Install

1. Run **`release\Kairo-Setup-1.1.0.exe`**. It also updates an existing install and keeps your data.
2. The installer is not code-signed, so Windows SmartScreen may warn you. Click **More info → Run anyway**.
3. Kairo installs for your user only (no admin needed). It adds a **Desktop** shortcut and a **Start menu** entry.

To uninstall, go to **Settings → Apps → Installed apps → Kairo**. Uninstalling keeps your data.

## Where your data is

| What | Where |
| --- | --- |
| Database | `%APPDATA%\Kairo\kairo.db` |
| Automatic daily backups (last 7) | `%APPDATA%\Kairo\backups\` |
| Manual backup | **Settings → Your data → Export** (saves a JSON file) |

**Settings → Your data → Open folder** takes you straight there.

## What's inside

| Section | What it does |
| --- | --- |
| **Today** | Square-tile digital clock (click it to switch between 12h and 24h). A new quote each day, the same all day. Today's priorities show the weekly goal each one supports. Upcoming reminders and alarms, the week's goal progress, and **Start focus**. |
| **Tasks** | Add tasks with due dates, urgency and importance. The **List** and **Matrix** views show the same tasks, so a change in one appears in the other immediately. In the matrix, drag a task between quadrants or focus it and press **1–4**. |
| **Focus** | Pomodoro with adjustable focus and break lengths, a separate countdown timer, and alarms (one-off or repeating on chosen days). Snooze is 5 minutes. |
| **Calendar** | Click a date and add a note, or a reminder with a time. Dates with entries get a small marker. Arrow keys move between days. |
| **Weekly goals** | Set goals for the week and link tasks to them. Progress shows as "3 of 5 tasks complete". Unfinished goals can carry over to the next week. |
| **Journal** | One entry per date. Opens on today and autosaves as you type. Search past entries. |
| **Notes** | Searchable notes with pinning and autosave. |
| **World clock** | Add, remove and reorder cities. Shows yesterday/tomorrow and the time difference. Daylight-saving changes are handled automatically. |
| **Settings** | Themes: Light (white), Dark (black), Sage, Slate, Sand, or follow the system. Also sidebar style, clock format, week start, sound, tray behaviour, start with Windows, and backups. |

### Sidebar

The button at the top-left (or **Ctrl+B**) switches between the full sidebar (icons and labels) and a slim icon-only rail. Kairo remembers your choice. You can also set it in **Settings → Appearance → Sidebar**.

- Icons stay in the same order and position in both modes.
- The current section is highlighted, with an accent bar.
- In the rail, hovering or tabbing to an icon shows its name and shortcut.
- In windows narrower than 900 px, Kairo always uses the rail, and the toggle opens the full sidebar over the content. It closes when you pick a section, press Esc, or click outside it.

### Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl+N` | New task (from anywhere) |
| `Ctrl+Shift+F` | Start / pause focus |
| `Ctrl+J` | Today's journal |
| `Ctrl+Shift+N` | New note |
| `Ctrl+1` … `Ctrl+8` | Go to Today, Tasks, Focus, Calendar, Goals, Journal, Notes, World clock |
| `Ctrl+,` | Settings |
| `Ctrl+B` | Collapse or expand the sidebar |
| `Ctrl+/` or `?` | Show all shortcuts |

---

## Tech choices

| Layer | Choice | Why |
| --- | --- | --- |
| Shell | **Electron 45** | Reliable on Windows: native notifications, tray, taskbar flash. Timers run in the main process, so throttling in a minimized window can't delay them. |
| Database | **SQLite** via Node's built-in `node:sqlite` (Node 24 inside Electron) | Durable local storage with WAL and migrations. No native modules to compile. |
| UI | **React 19 + TypeScript**, **Vite 8**, **Zustand** | One store feeds every view, which keeps the list, matrix, Today and goals in sync. |
| Type & icons | Inter (bundled, so it works offline) and Lucide icons | Clean and legible at every size. |
| Packaging | **electron-builder** (NSIS, per-user install) | Standard Windows installer with Desktop and Start menu shortcuts. |

Security: the renderer is sandboxed with context isolation, IPC goes through a whitelist, and the production build has a strict Content-Security-Policy.

## Develop

Requirements: **Node.js 22+** on Windows.

```powershell
npm install
```

```powershell
npm run dev
```

`npm run dev` starts hot-reload development using a separate data folder (`.e2e-data/dev`), so your real data is never touched.

| Command | What it does |
| --- | --- |
| `npm run build` | Build the UI and the main process into `dist/` |
| `npm start` | Build, then run with Electron |
| `npm run dist` | Build the installer: `release/Kairo-Setup-<version>.exe` |
| `npm run dist:dir` | Build an unpacked app only: `release/win-unpacked/Kairo.exe` |
| `npm run icons` | Re-render the app and tray icons from the SVG in `scripts/make-icons.cjs` |
| `npm run typecheck` | Run the TypeScript checks |

```
electron/   main process: database, timer/alarm engine, tray, IPC, preload
shared/     types, IPC channel list and date helpers used by both sides
src/        React UI: views/, components/, lib/, styles/app.css (themes)
tests/e2e/  Playwright end-to-end tests that drive the real app
scripts/    dev runner, main-process build, icon generator
```

## Tests

The end-to-end tests drive the **real app** with Playwright. Each run uses a fresh temporary data folder.

```powershell
npm run dist:dir
```

```powershell
npm run test:e2e
```

That tests `release\win-unpacked\Kairo.exe`. To test another build, set `KAIRO_EXE` first:

```powershell
$env:KAIRO_EXE = "$env:LOCALAPPDATA\Programs\Kairo\Kairo.exe"; npm run test:e2e
```

```powershell
$env:KAIRO_EXE = 'dev'; npm run build; npm run test:e2e
```

`KAIRO_SCALES=1,1.25,1.5` picks the display-scale factors for the visual sweep. Screenshots and an audit report go to `test-results/visual/`.

### What was verified (packaged and installed app)

All 18 tests passed against `release\win-unpacked\Kairo.exe`. The core suites (smoke, sync, persistence, alerts) also passed against the installed 1.0.0 copy.

- **Minimized alerts.** A countdown, an alarm and a calendar reminder each fired while the window was minimized, on their exact minute (under 5 s late). The chime started, and the in-app card offered Stop or Snooze. On the installed app the **Windows toast notification was confirmed shown**.
- **Closed to tray.** With the window closed, the app stayed alive and a timer still fired.
- **Timer continuity.** Pomodoro kept running across sections and an app restart. It finished in the background, logged the session, and moved on to the break.
- **Task sync.** Adding, dragging, using the 1–4 keys, completing and editing tasks stayed in sync across the list, matrix, Today and weekly goals. Goal chips appear on Today. Progress read 0/2 → 1/2 → 2/2.
- **Persistence over three launches.** Notes, journal, the Dec 10 "Go to the library" calendar note (and an edit to it), alarms, world clock cities, goals, tasks, theme, 12/24h, Pomodoro length and window size all survived restarts. Window size stays put across launches.
- **Clock.** Matches system time. The digits are equal-width square tiles, so nothing shifts as the time changes. 12h/24h is remembered. The quote stays the same all day and changes daily (every quote appears before any repeats). Time-zone offsets were checked across DST switches, as were the world clock's yesterday/tomorrow labels.
- **Keyboard.** All section shortcuts, quick add with focus in the title field, Esc closes dialogs, and the calendar works with arrow, Page and Home/End keys. Every Tab stop on every screen has a visible focus indicator.
- **Sidebar.**
  - The toggle and Ctrl+B switch between the full sidebar and the 64 px rail.
  - The choice survives two restarts.
  - Icons keep the same order and x position in both modes, and exactly one section is highlighted.
  - Rail labels appear on hover and on keyboard focus; Esc dismisses them.
  - Narrow windows open the full sidebar over the content, and it closes on navigation, Esc or the backdrop.
  - On Today, the clock, quote, Start focus and cards stay centred in the content area (within 1.5 px) and move together when the sidebar changes width.
- **Visual sweep.** 1,156 screenshots:
  - Coverage: 17 screens and states in both sidebar modes, at 720×520, 1024×700, 1280×720 and 1600×900 (clamped to the screen at higher scaling). All 5 themes at 100%; Light and Dark at 125% and 150%.
  - Checks on each screenshot: horizontal overflow, clipped or spilling text, clipped sidebar labels, overlapping controls, controls under the window buttons, the sidebar scrolling when it shouldn't, tooltip placement, Today centring, and page titles and content starting at the same x on every screen.
  - axe-core checked colour contrast and accessible names.
  - Result: **0 issues**.

### Not verified

- **Display scaling.** 125% is this PC's real scaling. 100% and 150% were emulated with Chromium's `--force-device-scale-factor`, not real monitors.
- **Audible sound.** The tests confirm the audio engine starts and plays, but nobody listened to the speakers.
- **Sleep.** Alarms missed during sleep are caught up only if the PC wakes within 10 minutes. Longer sleep and hibernate were not tested.
- **Not exercised automatically:**
  - the native tray menu
  - "Start with Windows" (it would change your startup items)
  - Windows high-contrast themes
  - multi-monitor window restore
- **Unsigned installer.** It is not code-signed, so SmartScreen will warn on first install.
