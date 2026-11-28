<div align="center">

<img src="build/icon.png" width="96" height="96" alt="Kairo icon" />

# Kairo

**A calm, offline productivity app for Windows.**
See what matters today, start a focus session in one click, and keep your weekly goals in view.
No sign-up. No cloud. Your data never leaves your computer.

[![Platform](https://img.shields.io/badge/Windows-10%20%7C%2011-0078D4?logo=windows&logoColor=white)](#download)
[![Local-first](https://img.shields.io/badge/data-100%25%20local-2ea44f)](#your-data-stays-yours)
[![No account](https://img.shields.io/badge/sign--up-not%20needed-8957e5)](#your-data-stays-yours)
[![Latest release](https://img.shields.io/github/v/release/akashtripathi7575/kairo?label=download&color=111111)](https://github.com/akashtripathi7575/kairo/releases/latest)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

[Download](#download) · [Features](#features) · [Screenshots](#a-closer-look) · [Build from source](#build-from-source)

<br />

<img src="docs/screenshots/today.png" alt="Kairo Today screen: a large tile clock, the quote of the day, a Start focus button, today's priorities tagged with weekly goals, and upcoming reminders" width="880" />

</div>

---

## Why Kairo?

Most productivity apps want an account, a subscription and your data on their servers. Kairo takes the opposite approach.

- **Open it and go.** No sign-up, no login, no onboarding. It opens straight to your day.
- **Your data stays yours.** Everything is saved in a single SQLite file on your PC. There is no server, no telemetry and no network access.
- **Alarms you can trust.** Timers, alarms and reminders run in the background, so they still fire when the window is minimized or closed to the tray.
- **Calm by design.** One clock, one quote, your priorities, and a big **Start focus** button. Everything else lives one click away.
- **Fully keyboard-friendly.** Every action has a shortcut, and focus is always visible.

## Features

| | |
| --- | --- |
| 🕘 **Today** | A square-tile desk clock (12h or 24h), a new quote each day, today's priorities with the weekly goal each one supports, upcoming reminders and alarms, and your focus time. |
| ✅ **Tasks + Eisenhower Matrix** | Add tasks with due dates, urgency and importance. The list and the four-quadrant matrix share the same tasks, so a change in one shows up in the other instantly. Drag between quadrants, or focus a task and press 1–4. |
| ⏱️ **Focus** | A Pomodoro timer with your own focus and break lengths, a separate countdown timer, and alarms that ring once or on chosen weekdays, with snooze. |
| 📅 **Calendar** | Click any date to add a note or a timed reminder. Dates with entries get a small marker. Works with the mouse or the arrow keys. |
| 🎯 **Weekly goals** | Set a few goals for the week, link tasks to them and watch progress ("3 of 5 tasks complete"). Unfinished goals can carry over to the next week. |
| 📝 **Notes + Journal** | Searchable notes with pinning, plus a journal with one entry per day. Both save as you type. |
| 🌍 **World clock** | Add cities you care about. Daylight saving is handled automatically, and each city shows whether it's yesterday or tomorrow there. |
| 🎨 **Themes + sidebar** | White, black, sage, slate and sand themes, or follow Windows. The sidebar collapses to a slim icon rail (Ctrl+B), and Kairo remembers your choice. |

## A closer look

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/tasks-matrix.png" alt="Eisenhower matrix with Do first, Schedule, Delegate and Eliminate quadrants" /></td>
    <td width="50%"><img src="docs/screenshots/focus.png" alt="Pomodoro timer mid-session in the slate theme with the sidebar collapsed to an icon rail" /></td>
  </tr>
  <tr>
    <td align="center"><b>Eisenhower matrix</b>: same tasks as the list, always in sync</td>
    <td align="center"><b>Focus</b>: Pomodoro linked to a task, shown live in the rail</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/calendar.png" alt="Calendar with 10 December selected, showing the note Go to the library and a 5 PM reminder" /></td>
    <td><img src="docs/screenshots/goals.png" alt="Weekly goals with progress bars and linked tasks" /></td>
  </tr>
  <tr>
    <td align="center"><b>Calendar</b>: notes and reminders on any date</td>
    <td align="center"><b>Weekly goals</b>: progress you can see</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/notes.png" alt="Notes in the dark theme with search and a pinned reading list" /></td>
    <td><img src="docs/screenshots/journal.png" alt="Journal in the sage theme open on today's entry" /></td>
  </tr>
  <tr>
    <td align="center"><b>Notes</b>: search, pin, autosave</td>
    <td align="center"><b>Journal</b>: one page a day</td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/today-dark-rail.png" alt="Today in the black theme with a focus session running and the icon rail" /></td>
    <td><img src="docs/screenshots/world-clock.png" alt="World clock with London, New York, San Francisco, Tokyo and Sydney" /></td>
  </tr>
  <tr>
    <td align="center"><b>Dark + icon rail</b>: a live focus session on Today</td>
    <td align="center"><b>World clock</b>: DST-aware, with yesterday/tomorrow labels</td>
  </tr>
</table>

### Five calm themes

| Light | Dark | Sage | Slate | Sand |
| :---: | :---: | :---: | :---: | :---: |
| <img src="docs/screenshots/theme-light.png" alt="Light theme" width="160" /> | <img src="docs/screenshots/theme-dark.png" alt="Dark theme" width="160" /> | <img src="docs/screenshots/theme-sage.png" alt="Sage theme" width="160" /> | <img src="docs/screenshots/theme-slate.png" alt="Slate theme" width="160" /> | <img src="docs/screenshots/theme-sand.png" alt="Sand theme" width="160" /> |

## Download

1. Download **`Kairo-Setup-x.y.z.exe`** from the [latest release](https://github.com/akashtripathi7575/kairo/releases/latest).
2. Run it. Kairo installs just for your user (no admin needed) and adds Desktop and Start menu shortcuts.
3. The installer isn't code-signed yet, so Windows SmartScreen may warn you. Click **More info → Run anyway**.

Kairo runs on Windows 10 and 11 (64-bit). New versions install over the old one and keep your data.

## Your data stays yours

| | |
| --- | --- |
| **Where** | `%APPDATA%\Kairo\kairo.db`: one SQLite file you can copy, back up or delete |
| **Backups** | A snapshot is saved automatically each day (the last 7 are kept in `%APPDATA%\Kairo\backups`) |
| **Export** | **Settings → Your data → Export** saves everything as readable JSON |
| **Network** | None. No accounts, no analytics, no update pings. The app works with Wi-Fi off. |

Uninstalling Kairo leaves your data in place, in case you come back.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl` `N` | New task, from anywhere |
| `Ctrl` `Shift` `F` | Start or pause focus |
| `Ctrl` `J` | Today's journal |
| `Ctrl` `Shift` `N` | New note |
| `Ctrl` `1` … `8` | Today, Tasks, Focus, Calendar, Goals, Journal, Notes, World clock |
| `Ctrl` `B` | Collapse or expand the sidebar |
| `Ctrl` `,` | Settings |
| `1` – `4` | Move the focused matrix task to a quadrant |
| `Ctrl` `/` or `?` | Show all shortcuts |

## Build from source

You need **Node.js 22+** on Windows.

```powershell
git clone https://github.com/akashtripathi7575/kairo.git
cd kairo
npm install
npm run dev
```

`npm run dev` uses a separate data folder (`.e2e-data/dev`), so it never touches your real data.

| Command | What it does |
| --- | --- |
| `npm run dev` | Hot-reload development |
| `npm run build` | Build the UI and the main process into `dist/` |
| `npm run dist` | Build the installer: `release/Kairo-Setup-<version>.exe` |
| `npm run dist:dir` | Build an unpacked app: `release/win-unpacked/Kairo.exe` |
| `npm run typecheck` | Run the TypeScript checks |
| `npm run test:e2e` | Run the end-to-end tests against the packaged app (see [docs/TESTING.md](docs/TESTING.md)) |

### How it's built

| Layer | Choice |
| --- | --- |
| Desktop shell | **Electron**: native notifications, tray and taskbar. Timers live in the main process, so a minimized window can't throttle them. |
| Storage | **SQLite** through Node's built-in `node:sqlite`, with WAL, migrations and daily backups. No native modules to compile. |
| UI | **React + TypeScript**, built with **Vite**. **Zustand** holds one shared store, which keeps every view in sync. |
| Look and feel | The Inter typeface is bundled, so it works offline. Icons are Lucide. Five hand-tuned themes, all checked for WCAG contrast. |
| Security | Sandboxed renderer with context isolation, an IPC allow-list and a strict Content-Security-Policy. |

```
electron/   main process: database, timer and alarm engine, tray, IPC, preload
shared/     types, IPC channel names and date helpers used by both sides
src/        React UI: views/, components/, lib/, styles/app.css (themes)
tests/e2e/  Playwright tests that drive the real app
scripts/    dev runner, main-process build, icon generator
docs/       screenshots and the testing report
```

### Tested on the real app

The Playwright suite drives the packaged `Kairo.exe`. It covers:

- alarms, reminders and timers firing while minimized or closed to the tray
- tasks staying in sync across the list, matrix, Today and goals
- data surviving restarts
- daylight-saving maths for the world clock
- keyboard navigation
- a visual sweep of every screen in every theme, in both sidebar modes, at 100%, 125% and 150% display scaling

[Read the full report →](docs/TESTING.md)

## Ideas and contributions

Issues and pull requests are welcome. Ideas on the list:

- macOS and Linux builds
- importing tasks from other apps
- optional encrypted sync between your own devices
- recurring tasks

If Kairo helps you have calmer days, a ⭐ helps others find it.

## License

[MIT](LICENSE) © 2026 Akash Tripathi

*Kairo* comes from *kairos*, the Greek word for "the right moment".
