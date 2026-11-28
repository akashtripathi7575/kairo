// Captures the README screenshots with demo data (never your own data).
// Run: $env:KAIRO_SHOTS='1'; npx playwright test readme-shots
import { test, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, quit, setWindowSize, tempDataDir } from './helpers';

test.skip(!process.env.KAIRO_SHOTS, 'set KAIRO_SHOTS=1 to regenerate README screenshots');

const OUT = path.resolve('docs/screenshots');
// A calm mid-morning moment for the clock in the screenshots (renderer only).
const NOW = new Date(2026, 10, 28, 9, 41, 0);

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = (n: number) => {
  const d = new Date(NOW);
  d.setDate(d.getDate() + n);
  return iso(d);
};

async function seed(app: ElectronApplication, page: Page) {
  const today = iso(NOW);
  const weekday = NOW.getDay();
  const weekStart = day(-((weekday - 1 + 7) % 7));
  const ids = await page.evaluate(
    async ({ today, weekStart, d }) => {
      const k = (window as any).kairo;
      const g1 = await k.invoke('goals:create', { weekStart, title: 'Launch my portfolio site' });
      const g2 = await k.invoke('goals:create', { weekStart, title: 'Run 20 km this week' });
      const g3 = await k.invoke('goals:create', { weekStart, title: 'Read two chapters of Deep Work' });
      const tasks: any[] = [
        { title: 'Finish the landing page hero section', urgent: true, important: true, plannedFor: today, goalId: g1.id },
        { title: 'Pay the electricity bill', urgent: true, important: true, due: today },
        { title: 'Morning run, 5 km easy pace', important: true, plannedFor: today, goalId: g2.id },
        { title: 'Reply to Sam about the design review', urgent: true, plannedFor: today, done: true },
        { title: 'Read 20 pages of Deep Work', important: true, plannedFor: today, goalId: g3.id },
        { title: 'Outline chapter notes', important: true, goalId: g3.id },
        { title: 'Write the About page', important: true, due: d.p2, goalId: g1.id },
        { title: 'Prepare slides for the Monday sync', urgent: true, important: true, due: d.p2 },
        { title: 'Book a dentist appointment', urgent: true, due: d.p1 },
        { title: 'Plan next week’s meals', due: d.p3 },
        { title: 'Clean up the downloads folder' },
        { title: 'Stretch for 10 minutes', important: true, goalId: g2.id, done: true },
        { title: 'Long run on Sunday, 10 km', important: true, due: d.p1, goalId: g2.id },
        { title: 'Deploy to the custom domain', important: true, goalId: g1.id, done: true },
      ];
      const created: Record<string, string> = {};
      for (const t of tasks) {
        const c = await k.invoke('tasks:create', t);
        if (t.done) await k.invoke('tasks:update', c.id, { done: true });
        created[t.title] = c.id;
      }
      await k.invoke('entries:create', { date: today, text: 'Team retro', time: '18:30' });
      await k.invoke('entries:create', { date: d.p1, text: 'Pick up the parcel from the post office', time: null });
      await k.invoke('entries:create', { date: d.p4, text: 'Mum’s birthday, call in the morning', time: '09:00' });
      await k.invoke('entries:create', { date: d.dec10, text: 'Go to the library', time: null });
      await k.invoke('entries:create', { date: d.dec10, text: 'Return the two overdue books', time: '17:00' });
      await k.invoke('entries:create', { date: d.dec3, text: 'Dentist', time: '16:30' });
      await k.invoke('entries:create', { date: d.dec18, text: 'Holiday dinner with friends', time: '19:30' });
      await k.invoke('alarms:create', { time: '07:00', label: 'Wake up', days: [1, 2, 3, 4, 5] });
      await k.invoke('alarms:create', { time: '13:00', label: 'Lunch, step away from the desk', days: [1, 2, 3, 4, 5] });
      await k.invoke('alarms:create', { time: '22:30', label: 'Wind down, screens off', days: [] });
      await k.invoke('cities:set', [
        { tz: 'Europe/London', label: 'London' },
        { tz: 'America/New_York', label: 'New York' },
        { tz: 'America/Los_Angeles', label: 'San Francisco' },
        { tz: 'Asia/Tokyo', label: 'Tokyo' },
        { tz: 'Australia/Sydney', label: 'Sydney' },
      ]);
      const n1 = await k.invoke('notes:create', {
        title: 'Reading list',
        body: 'Deep Work — Cal Newport\nFour Thousand Weeks — Oliver Burkeman\nThe Creative Act — Rick Rubin\nAtomic Habits — James Clear',
      });
      await k.invoke('notes:update', n1.id, { pinned: true });
      await k.invoke('notes:create', {
        title: 'Portfolio copy',
        body: 'Hi, I design and build calm, useful software.\n\nSelected work:\n- Kairo, a local-first productivity app\n- A typeface specimen site\n- Brand refresh for a neighbourhood bakery',
      });
      await k.invoke('notes:create', { title: 'Weekend ideas', body: 'Farmers market on Saturday\nTry the new ramen place\nFinish the jigsaw puzzle' });
      await k.invoke('notes:create', { title: 'Meeting notes: design review', body: 'Hero needs more breathing room.\nTry a softer accent.\nShip the dark theme first.' });
      await k.invoke('journal:save', today, 'Slow, focused morning. Two Pomodoros on the hero section before lunch and it finally feels right. Went for an easy run after.\n\nTomorrow: write the About page and plan meals.');
      await k.invoke('journal:save', d.m1, 'Good design review. Simplify, then add lightness.');
      await k.invoke('journal:save', d.m2, 'Tired today, but kept the streak going with one short session.');
      await k.invoke('journal:save', d.m5, 'Planned the week. Three goals feel right.');
      return created;
    },
    {
      today,
      weekStart,
      d: {
        p1: day(1),
        p2: day(2),
        p3: day(3),
        p4: day(4),
        m1: day(-1),
        m2: day(-2),
        m5: day(-5),
        dec3: `${NOW.getFullYear()}-12-03`,
        dec10: `${NOW.getFullYear()}-12-10`,
        dec18: `${NOW.getFullYear()}-12-18`,
      },
    },
  );
  // Two focus sessions logged earlier today.
  await app.evaluate(
    (_e, [hero, now]) => {
      const s = (globalThis as any).__kairo.store;
      s.logFocus(now - 3 * 3600_000, now - 3 * 3600_000 + 25 * 60_000, hero);
      s.logFocus(now - 2 * 3600_000, now - 2 * 3600_000 + 25 * 60_000, hero);
    },
    [ids['Finish the landing page hero section'], NOW.getTime()] as const,
  );
  return ids;
}

async function prep(page: Page, theme: string, collapsed: boolean) {
  await page.evaluate(([t, c]) => (window as any).kairo.invoke('settings:update', { theme: t, sidebarCollapsed: c }), [theme, collapsed] as const);
  await page.reload();
  await page.waitForSelector('[data-testid="today"]');
  await page.mouse.move(600, 18);
}

async function shot(page: Page, name: string) {
  await page.mouse.move(600, 18);
  await page.waitForTimeout(450);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
}

/** Pomodoro mid-session, relative to the renderer's fixed clock. */
async function runningPomodoro(app: ElectronApplication, taskId: string) {
  await app.evaluate(
    (_e, [taskId, fake]) => {
      const sch = (globalThis as any).__kairo.scheduler;
      sch.pomodoroStart({ phase: 'focus', taskId });
      const p = sch.state.pomodoro;
      p.round = 2;
      p.durationMs = 25 * 60_000;
      p.endsAt = fake + (17 * 60 + 24) * 1000;
      p.startedAt = p.endsAt - p.durationMs;
      sch.settingsChanged();
      (globalThis as any).__kairo.getWindow().webContents.send('timer:state', sch.snapshot());
    },
    [taskId, NOW.getTime()] as const,
  );
}

test('README screenshots', async () => {
  test.setTimeout(10 * 60_000);
  fs.mkdirSync(OUT, { recursive: true });
  const { app, page } = await launch(tempDataDir('readme'), ['--force-device-scale-factor=1']);
  await page.clock.setFixedTime(NOW);
  const ids = await seed(app, page);
  await setWindowSize(app, 1440, 940);

  // Hero: Today, light, full sidebar.
  await prep(page, 'light', false);
  await shot(page, 'today');

  // Tasks: list and Eisenhower matrix.
  await page.keyboard.press('Control+2');
  await page.getByTestId('mode-list').click();
  await shot(page, 'tasks-list');
  await page.getByTestId('mode-matrix').click();
  await shot(page, 'tasks-matrix');

  // Weekly goals.
  await page.keyboard.press('Control+5');
  await shot(page, 'goals');

  // Calendar on 10 December with notes and a reminder.
  await prep(page, 'sand', false);
  await page.keyboard.press('Control+4');
  await page.getByRole('button', { name: 'Next month' }).click();
  await page.locator(`[data-date="${NOW.getFullYear()}-12-10"]`).click();
  await shot(page, 'calendar');

  // Focus: Pomodoro running on a task (slate, icon rail).
  await prep(page, 'slate', true);
  await runningPomodoro(app, ids['Finish the landing page hero section']);
  await page.keyboard.press('Control+3');
  await page.getByTestId('tab-pomodoro').click();
  await shot(page, 'focus');

  // Today in dark with the rail and the live focus pill.
  await prep(page, 'dark', true);
  await shot(page, 'today-dark-rail');
  await page.locator('#sidebar [data-nav="goals"]').hover();
  await page.getByTestId('nav-tip').waitFor();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'rail-tooltip.png') });
  await app.evaluate(() => (globalThis as any).__kairo.scheduler.pomodoroReset());

  // Notes (dark) and journal (sage).
  await page.keyboard.press('Control+7');
  await page.locator('.list-item', { hasText: 'Portfolio copy' }).click();
  await shot(page, 'notes');
  await prep(page, 'sage', false);
  await page.keyboard.press('Control+6');
  await page.locator('.save-state').waitFor();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await shot(page, 'journal');

  // Alarms and world clock (light).
  await prep(page, 'light', false);
  await page.keyboard.press('Control+3');
  await page.getByTestId('tab-alarms').click();
  await shot(page, 'alarms');
  await page.keyboard.press('Control+8');
  await shot(page, 'world-clock');

  // Theme strip: Today in each theme.
  await setWindowSize(app, 1100, 720);
  for (const theme of ['light', 'dark', 'sage', 'slate', 'sand']) {
    await prep(page, theme, false);
    await shot(page, `theme-${theme}`);
  }

  // Leave the demo data folder in its default state.
  await prep(page, 'light', false);
  await quit(app);
});
