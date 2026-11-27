import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, nav, quit, setWindowSize, tempDataDir } from './helpers';
import type { Page } from '@playwright/test';

/** The next December 10 (the example from the brief). */
const DATE = (() => {
  const now = new Date();
  const y = now.getMonth() === 11 && now.getDate() > 10 ? now.getFullYear() + 1 : now.getFullYear();
  return `${y}-12-10`;
})();

async function gotoDate(page: Page, iso: string) {
  for (let i = 0; i < 14; i++) {
    const cell = page.locator(`[data-date="${iso}"]`);
    if ((await cell.count()) && !(await cell.evaluate((el) => el.classList.contains('out')))) return;
    await page.getByRole('button', { name: 'Next month' }).click();
  }
  throw new Error(`Could not reach ${iso}`);
}

test('notes, journal, calendar, alarms, cities, goals and settings survive a restart', async () => {
  const dir = tempDataDir('persist');
  let secondRunSize: number[] = [];

  // ---------- first run: create data ----------
  {
    const { app, page } = await launch(dir);
    await setWindowSize(app, 1100, 720);

    // Note
    await nav(page, 'Notes');
    await page.getByTestId('note-new').click();
    await page.getByTestId('note-title').fill('Groceries');
    await page.getByTestId('note-body').fill('Milk, eggs, coffee beans');
    await expect(page.locator('.save-state')).toHaveText('Saved');

    // Journal (opens on today)
    await nav(page, 'Journal');
    await expect(page.getByTestId('journal-body')).toBeEnabled();
    await page.getByTestId('journal-body').fill('Today I set up Kairo. Calm and focused.');
    await expect(page.locator('.save-state')).toHaveText('Saved');

    // Calendar: December 10 -> "Go to the library"
    await nav(page, 'Calendar');
    await gotoDate(page, DATE);
    await page.locator(`[data-date="${DATE}"]`).click();
    await page.getByTestId('entry-input').fill('Go to the library');
    await page.getByTestId('entry-input').press('Enter');
    await expect(page.locator('.entry-row', { hasText: 'Go to the library' })).toBeVisible();
    await expect(page.locator(`[data-date="${DATE}"] .cal-dots i`)).toHaveCount(1);

    // Alarm
    await nav(page, 'Focus');
    await page.getByTestId('tab-alarms').click();
    await page.getByTestId('alarm-time').fill('07:30');
    await page.getByTestId('alarm-label').fill('Wake up');
    for (const d of ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']) {
      await page.getByRole('group', { name: 'Repeat on' }).getByRole('button', { name: d }).click();
    }
    await page.getByTestId('alarm-add').click();
    await expect(page.locator('.alarm-row', { hasText: 'Wake up' })).toContainText('Weekdays');

    // Pomodoro length
    await page.getByTestId('tab-pomodoro').click();
    await page.getByRole('button', { name: 'Timer settings' }).click();
    await page.getByRole('spinbutton', { name: 'Focus' }).fill('30');
    await page.getByRole('spinbutton', { name: 'Focus' }).press('Enter');
    await expect(page.getByTestId('pomodoro-time')).toHaveText('30:00');

    // World clock
    await nav(page, 'World clock');
    await page.getByTestId('city-search').fill('Tokyo');
    await page.getByTestId('city-search').press('Enter');
    await expect(page.locator('.wc-row', { hasText: 'Tokyo' })).toBeVisible();

    // Weekly goal + task with a due date
    await nav(page, 'Weekly goals');
    await page.getByTestId('goal-add-input').fill('Read two chapters');
    await page.getByTestId('goal-add-input').press('Enter');
    await nav(page, 'Tasks');
    await page.getByTestId('task-add-input').fill('Pay electricity bill');
    await page.getByLabel('Due date').fill('2026-12-05');
    await page.getByTestId('task-add-input').press('Enter');
    await expect(page.locator('.task-row', { hasText: 'Pay electricity bill' })).toBeVisible();

    // Settings: dark theme + 24h clock
    await page.getByRole('button', { name: 'Settings', exact: true }).click();
    await page.getByTestId('theme-dark').click();
    await page.getByRole('group', { name: 'Clock format' }).getByRole('button', { name: '24-hour' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.waitForTimeout(600); // let the window-state debounce settle
    await quit(app);
  }

  expect(fs.existsSync(path.join(dir, 'kairo.db'))).toBe(true);
  expect(fs.readdirSync(path.join(dir, 'backups')).some((f) => f.startsWith('kairo-'))).toBe(true);

  // ---------- second run: everything is still there ----------
  {
    const { app, page } = await launch(dir);
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.locator('.ampm')).toHaveCount(0); // 24-hour clock
    await expect(page.getByTestId('start-focus')).toHaveText(/30 min/);

    // Window size is remembered (within DPI rounding at fractional scaling).
    const size = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentSize());
    expect(Math.abs(size[0] - 1100)).toBeLessThanOrEqual(6);
    expect(Math.abs(size[1] - 720)).toBeLessThanOrEqual(6);
    secondRunSize = size;

    await nav(page, 'Notes');
    await page.locator('.list-item', { hasText: 'Groceries' }).click();
    await expect(page.getByTestId('note-title')).toHaveValue('Groceries');
    await expect(page.getByTestId('note-body')).toHaveValue('Milk, eggs, coffee beans');
    // search finds it by body text
    await page.getByTestId('note-search').fill('coffee');
    await expect(page.locator('.list-item', { hasText: 'Groceries' })).toBeVisible();
    await page.getByTestId('note-search').fill('nothing-matches');
    await expect(page.locator('.list-item')).toHaveCount(0);

    await nav(page, 'Journal');
    await expect(page.getByTestId('journal-body')).toHaveValue('Today I set up Kairo. Calm and focused.');
    await page.getByTestId('journal-search').fill('calm');
    await expect(page.locator('.list-item mark')).toHaveText(/calm/i);

    await nav(page, 'Calendar');
    await gotoDate(page, DATE);
    const dec10 = page.locator(`[data-date="${DATE}"]`);
    await expect(dec10.locator('.cal-dots i')).toHaveCount(1);
    await dec10.click();
    const entry = page.locator('.entry-row', { hasText: 'Go to the library' });
    await expect(entry).toBeVisible();
    // edit the note
    await entry.hover();
    await entry.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Edit note').fill('Go to the library — return 2 books');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.locator('.entry-row', { hasText: 'return 2 books' })).toBeVisible();

    await nav(page, 'Focus');
    await page.getByTestId('tab-alarms').click();
    await expect(page.locator('.alarm-row', { hasText: 'Wake up' })).toContainText('07:30');

    await nav(page, 'World clock');
    await expect(page.locator('.wc-row', { hasText: 'Tokyo' })).toBeVisible();

    await nav(page, 'Weekly goals');
    await expect(page.locator('article', { hasText: 'Read two chapters' })).toBeVisible();

    await nav(page, 'Tasks');
    await expect(page.locator('.task-row', { hasText: 'Pay electricity bill' })).toBeVisible();
    await quit(app);
  }

  // ---------- third run: the edit made in run two persisted ----------
  {
    const { app, page } = await launch(dir);
    // ...and does not creep between launches.
    const size = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentSize());
    expect(size).toEqual(secondRunSize);
    await nav(page, 'Calendar');
    await gotoDate(page, DATE);
    await page.locator(`[data-date="${DATE}"]`).click();
    await expect(page.locator('.entry-row', { hasText: 'return 2 books' })).toBeVisible();
    await quit(app);
  }
});
