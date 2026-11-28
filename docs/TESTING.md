# Testing Kairo

Kairo's end-to-end tests use [Playwright](https://playwright.dev) to drive the **real desktop app**, not a browser mock. Every run uses a fresh temporary data folder, so your own data is never touched.

## Running the tests

Build the unpacked app first:

```powershell
npm run dist:dir
```

```powershell
npm run test:e2e
```

That tests `release\win-unpacked\Kairo.exe`. To test a different build, set `KAIRO_EXE` first:

```powershell
$env:KAIRO_EXE = "$env:LOCALAPPDATA\Programs\Kairo\Kairo.exe"; npm run test:e2e
```

```powershell
$env:KAIRO_EXE = 'dev'; npm run build; npm run test:e2e
```

| Variable | Effect |
| --- | --- |
| `KAIRO_EXE` | Which build to test: a path to `Kairo.exe`, or `dev` for the unpackaged build in `dist/` |
| `KAIRO_SCALES` | Display-scale factors for the visual sweep (default `1,1.25,1.5`) |
| `KAIRO_THEMES` | Limit the visual sweep to some themes, e.g. `light,dark` |
| `KAIRO_EXPECT_TOAST` | Also require that the Windows toast is shown (needs the installed app's Start menu shortcut) |
| `KAIRO_SHOTS` | Regenerate the README screenshots in `docs/screenshots/` from demo data |

The visual sweep writes screenshots and `report.json` to `test-results/visual/`.

## What the suites cover

| Suite | What it proves |
| --- | --- |
| `smoke` | The app starts on Today with no console errors, and every section renders. |
| `alerts` | A countdown, an alarm and a calendar reminder fire while the window is **minimized**, on their exact minute (under 5 s late), with the chime and the in-app card (Stop / Snooze). With the window **closed to the tray**, timers still fire. A Pomodoro keeps running across sections and an app restart, finishes in the background, logs the session and moves on to the break. |
| `sync` | Adding, dragging, using the 1–4 keys, completing and editing tasks stays in sync across the list, the matrix, Today and weekly goals. Goal chips appear on Today, and progress reads 0/2 → 1/2 → 2/2. |
| `persistence` | Across three launches, these all survive: notes, journal, a calendar note on 10 December and an edit to it, alarms, world clock cities, goals, tasks, theme, 12/24h, Pomodoro length and window size (with no drift between launches). |
| `clock` | The tile clock matches system time, the digits are fixed-width square tiles, and 12/24h is remembered. The quote is stable all day and changes daily (every quote appears before any repeats). Time-zone offsets are checked across DST switches, and day roll-over shows yesterday/tomorrow. |
| `keyboard` | All shortcuts work, including quick add with focus in the title field. Esc closes dialogs. The calendar works with arrow, Page and Home/End keys. Every Tab stop on every screen has a visible focus indicator. |
| `sidebar` | The toggle and Ctrl+B switch between the full sidebar and the icon rail, and the choice survives restarts. Icons keep the same order and position in both modes, and one section is highlighted. Rail labels appear on hover and on keyboard focus. Narrow windows open the full sidebar as an overlay. On Today, the clock, quote and cards stay centred and move together. |
| `visual` | Every screen and state in both sidebar modes, at 720×520 to 1600×900, in all 5 themes at 100%, and in Light and Dark at 125% and 150% (1,156 screenshots). Each one is checked for horizontal overflow, clipped or spilling text and labels, overlapping controls, controls under the window buttons, the sidebar scrolling when it shouldn't, tooltip placement, Today centring, and page titles lining up across screens. axe-core checks colour contrast and accessible names. |

## Latest results (v1.1.0)

- **Packaged app** (`release\win-unpacked\Kairo.exe`): all 18 tests pass, with 0 visual issues across 1,156 screenshots.
- **Installed app:** smoke, sidebar, sync, persistence and alerts pass. The Windows toast notification was confirmed shown.

## Not covered

- **Display scaling:** tested on Windows 11. 125% is the test machine's real scaling; 100% and 150% are emulated with Chromium's `--force-device-scale-factor`.
- **Sound:** the tests confirm the audio engine starts the chime, not that you can hear it.
- **Sleep:** alarms missed during sleep are caught up if the PC wakes within 10 minutes. Longer sleep and hibernate aren't tested.
- **Not exercised automatically:**
  - the native tray menu
  - "Start with Windows"
  - Windows high-contrast themes
  - multi-monitor window restore
