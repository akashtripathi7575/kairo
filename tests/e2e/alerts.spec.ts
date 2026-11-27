import { expect, test, type ElectronApplication } from '@playwright/test';
import { launch, nav, quit, setWindowSize, tempDataDir } from './helpers';

type LogEntry = {
  id: string;
  kind: string;
  title: string;
  body: string;
  windowMinimized: boolean;
  windowVisible: boolean;
  notificationShown?: boolean;
  notificationFailed?: string;
  sound?: { ok: boolean; detail?: string };
};

const alertLog = (app: ElectronApplication) =>
  app.evaluate(() => (globalThis as any).__kairo.alertLog as LogEntry[]) as Promise<LogEntry[]>;

const byKind = async (app: ElectronApplication, kind: string) => (await alertLog(app)).filter((a) => a.kind === kind);

const minimize = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.minimize();
    return w.isMinimized();
  });

const restore = (app: ElectronApplication) =>
  app.evaluate(({ BrowserWindow }) => {
    const w = BrowserWindow.getAllWindows()[0];
    w.restore();
    w.show();
  });

const pad = (n: number) => String(n).padStart(2, '0');

/** A wall-clock minute far enough ahead that the UI can be filled in before it starts. */
function upcomingMinute() {
  const d = new Date();
  d.setSeconds(0, 0);
  d.setMinutes(d.getMinutes() + (new Date().getSeconds() > 40 ? 2 : 1));
  return { date: d, hhmm: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}

test.describe.configure({ mode: 'serial' });

test('countdown fires while the window is minimized (notification + sound + in-app card)', async () => {
  const { app, page } = await launch(tempDataDir('alert-countdown'));
  await setWindowSize(app, 1100, 760);
  await nav(page, 'Focus');
  await page.getByTestId('tab-timer').click();
  await page.getByLabel('Hours').fill('0');
  await page.getByLabel('Minutes').fill('0');
  await page.getByLabel('Seconds').fill('3');
  await page.getByLabel('Label (optional)').fill('Tea');
  await page.getByTestId('countdown-start').click();
  expect(await minimize(app)).toBe(true);

  await expect.poll(async () => (await byKind(app, 'countdown')).length, { timeout: 15_000 }).toBe(1);
  const [entry] = await byKind(app, 'countdown');
  expect(entry.title).toBe('Tea');
  expect(entry.windowMinimized).toBe(true);
  await expect.poll(async () => (await byKind(app, 'countdown'))[0].sound?.ok, { timeout: 5_000 }).toBe(true);
  // The window stays minimized: Kairo flashes the taskbar instead of stealing focus.
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isMinimized())).toBe(true);
  // Windows only shows toasts for apps with a Start-menu shortcut, i.e. the installed app.
  if (process.env.KAIRO_EXPECT_TOAST) {
    await expect.poll(async () => (await byKind(app, 'countdown'))[0].notificationShown, { timeout: 5_000 }).toBe(true);
  }
  const after = (await byKind(app, 'countdown'))[0];
  console.log(`Windows toast: ${after.notificationShown ? 'shown' : `not confirmed (${after.notificationFailed ?? 'no show event'})`}`);

  await restore(app);
  const card = page.getByRole('alertdialog', { name: 'Tea' });
  await expect(card).toBeVisible();
  await card.getByRole('button', { name: 'Stop' }).click();
  await expect(card).toBeHidden();
  await quit(app);
});

test('alarm and calendar reminder ring at their minute while minimized', async () => {
  test.setTimeout(200_000);
  const { app, page } = await launch(tempDataDir('alert-alarm'));
  await setWindowSize(app, 1100, 760);
  const target = upcomingMinute();

  // One-time alarm
  await nav(page, 'Focus');
  await page.getByTestId('tab-alarms').click();
  await page.getByTestId('alarm-time').fill(target.hhmm);
  await page.getByTestId('alarm-label').fill('Stand up');
  await page.getByTestId('alarm-add').click();
  await expect(page.locator('.alarm-row', { hasText: 'Stand up' })).toContainText('Once');

  // Timed calendar reminder for today
  await nav(page, 'Calendar');
  await page.getByTestId('entry-input').fill('Call mum');
  await page.locator('label', { hasText: 'Remind me at' }).click();
  await page.getByTestId('entry-time').fill(target.hhmm);
  await page.getByTestId('entry-add').click();
  await expect(page.locator('.entry-row', { hasText: 'Call mum' })).toBeVisible();

  expect(await minimize(app)).toBe(true);
  const waitMs = target.date.getTime() - Date.now() + 15_000;
  await expect.poll(async () => (await byKind(app, 'alarm')).length, { timeout: waitMs, intervals: [1000] }).toBe(1);
  await expect.poll(async () => (await byKind(app, 'reminder')).length, { timeout: 15_000 }).toBe(1);

  const [alarm] = await byKind(app, 'alarm');
  const [reminder] = await byKind(app, 'reminder');
  expect(alarm.title).toBe('Stand up');
  expect(alarm.windowMinimized).toBe(true);
  expect(reminder.body).toBe('Call mum');
  expect(reminder.windowMinimized).toBe(true);
  await expect.poll(async () => (await byKind(app, 'alarm'))[0].sound?.ok, { timeout: 5_000 }).toBe(true);

  // Fired no earlier than the minute it was set for.
  const firedAt = await app.evaluate(() => (globalThis as any).__kairo.alertLog.find((a: any) => a.kind === 'alarm').at as number);
  expect(firedAt).toBeGreaterThanOrEqual(target.date.getTime());
  expect(firedAt - target.date.getTime()).toBeLessThan(5_000);

  await restore(app);
  // Both alerts are waiting in the app; snooze the alarm, dismiss the reminder.
  await page.getByRole('alertdialog', { name: 'Stand up' }).getByRole('button', { name: 'Snooze 5 min' }).click();
  await expect(page.getByRole('alertdialog', { name: 'Stand up' })).toBeHidden();
  await page.getByRole('alertdialog', { name: 'Reminder' }).getByRole('button', { name: 'Dismiss' }).click();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
  // One-time alarm switches itself off after ringing.
  await nav(page, 'Focus');
  await page.getByTestId('tab-alarms').click();
  await expect(page.locator('.alarm-row', { hasText: 'Stand up' }).locator('input.switch')).not.toBeChecked();
  // The calendar reminder is marked as done.
  await nav(page, 'Calendar');
  await expect(page.locator('.entry-row', { hasText: 'Call mum' })).toContainText('done');
  await quit(app);
});

test('timers keep running when the window is closed to the tray', async () => {
  const { app, page } = await launch(tempDataDir('alert-tray'));
  await nav(page, 'Focus');
  await page.getByTestId('tab-timer').click();
  await page.getByLabel('Minutes').fill('0');
  await page.getByLabel('Seconds').fill('3');
  await page.getByTestId('countdown-start').click();

  // Close the window: with "keep running in the tray" (default) the app stays alive.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close());
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].isVisible())).toBe(false);

  await expect.poll(async () => (await byKind(app, 'countdown')).length, { timeout: 15_000 }).toBe(1);
  const [entry] = await byKind(app, 'countdown');
  expect(entry.windowVisible).toBe(false);
  await expect.poll(async () => (await byKind(app, 'countdown'))[0].sound?.ok, { timeout: 5_000 }).toBe(true);
  await quit(app);
});

test('Pomodoro keeps running across sections and restarts, then completes in the background', async () => {
  const dir = tempDataDir('alert-pomodoro');
  {
    const { app, page } = await launch(dir);
    await setWindowSize(app, 1100, 760);
    await page.getByTestId('start-focus').click();
    await expect(page.locator('.focus-live')).toBeVisible();
    await nav(page, 'Notes');
    await nav(page, 'Calendar');
    await expect(page.locator('.mini-timer')).toContainText('Focus');
    await nav(page, 'Focus');
    await expect(page.getByTestId('pomodoro-toggle')).toHaveText(/Pause/);
    const t1 = await page.getByTestId('pomodoro-time').textContent();
    await page.waitForTimeout(2200);
    const t2 = await page.getByTestId('pomodoro-time').textContent();
    expect(t1).not.toBe(t2);
    await quit(app);
  }
  {
    // Restart mid-session: the running Pomodoro continues where it was.
    const { app, page } = await launch(dir);
    await expect(page.locator('.focus-live')).toBeVisible();
    await expect(page.locator('.focus-live .fl-time')).toHaveText(/^24:\d\d$/);

    // Fast-forward the end time, minimize, and let it complete in the background.
    await app.evaluate(() => {
      (globalThis as any).__kairo.scheduler.state.pomodoro.endsAt = Date.now() + 1500;
    });
    await minimize(app);
    await expect.poll(async () => (await byKind(app, 'pomodoro')).length, { timeout: 10_000 }).toBe(1);
    const [entry] = await byKind(app, 'pomodoro');
    expect(entry.title).toBe('Focus session complete');
    expect(entry.windowMinimized).toBe(true);

    await restore(app);
    await expect(page.getByTestId('start-focus')).toHaveText(/Start short break/);
    await expect(page.getByText(/Focus today:\s*1 session/)).toBeVisible();
    await page.getByRole('alertdialog', { name: 'Focus session complete' }).getByRole('button', { name: 'Start break' }).click();
    await expect(page.locator('.focus-live')).toContainText('Short break');
    await quit(app);
  }
});
