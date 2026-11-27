import { expect, test } from '@playwright/test';
import { launch, quit, setWindowSize, tempDataDir, type Launched } from './helpers';

let ctx: Launched;
test.beforeAll(async () => {
  ctx = await launch(tempDataDir('keyboard'));
  await setWindowSize(ctx.app, 1280, 800);
});
test.afterAll(async () => quit(ctx.app));

test('section shortcuts, quick add, journal and focus shortcuts', async () => {
  const { page } = ctx;
  const views: Array<[string, string]> = [
    ['2', 'tasks'],
    ['3', 'focus'],
    ['4', 'calendar'],
    ['5', 'goals'],
    ['6', 'journal'],
    ['7', 'notes'],
    ['8', 'clock'],
    [',', 'settings'],
    ['1', 'today'],
  ];
  for (const [key, id] of views) {
    await page.keyboard.press(`Control+${key}`);
    await expect(page.getByTestId(id)).toBeVisible();
  }

  // Ctrl+N: quick add from anywhere, focus lands in the title field
  await page.keyboard.press('Control+n');
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel('Task', { exact: true })).toBeFocused();
  await page.keyboard.type('Buy stamps');
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await page.keyboard.press('Control+2');
  await expect(page.locator('.task-row', { hasText: 'Buy stamps' })).toBeVisible();

  // Esc closes dialogs
  await page.keyboard.press('Control+n');
  await expect(page.getByRole('dialog', { name: 'New task' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'New task' })).toBeHidden();

  // Ctrl+J opens today's journal, ready to type
  await page.keyboard.press('Control+j');
  await expect(page.getByTestId('journal-body')).toBeFocused();

  // Ctrl+Shift+F starts, then pauses focus
  await page.keyboard.press('Control+1');
  await page.keyboard.press('Control+Shift+F');
  await expect(page.locator('.focus-live')).toContainText('Focus');
  await page.keyboard.press('Control+Shift+F');
  await expect(page.locator('.focus-live')).toContainText('paused');
  await page.locator('.focus-live').getByRole('button', { name: 'Stop' }).click();

  // ? opens the shortcuts list
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
  await page.keyboard.press('Shift+Slash');
  await expect(page.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeVisible();
  await page.keyboard.press('Escape');
});

test('calendar is fully keyboard operable', async () => {
  const { page } = ctx;
  await page.keyboard.press('Control+4');
  const selected = page.locator('.cal-day.selected');
  const start = (await selected.getAttribute('data-date'))!;
  await selected.focus();
  await page.keyboard.press('ArrowRight');
  const next = new Date(start + 'T12:00:00');
  next.setDate(next.getDate() + 1);
  const iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
  await expect(page.locator('.cal-day.selected')).toHaveAttribute('data-date', iso);
  await expect(page.locator(`[data-date="${iso}"]`)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await expect(page.locator('.cal-day.selected')).toHaveAttribute('data-date', iso);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('entry-input')).toBeFocused();
  await page.keyboard.type('Dentist');
  await page.keyboard.press('Enter');
  await expect(page.locator('.entry-row', { hasText: 'Dentist' })).toBeVisible();
  await expect(page.locator(`[data-date="${iso}"] .cal-dots i`)).toHaveCount(1);
});

test('every Tab stop on each screen shows a visible focus indicator', async () => {
  const { page } = ctx;
  const problems: string[] = [];
  // Row actions fade in over 100 ms on focus; measure the settled state.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; }' });
  for (const key of ['1', '2', '3', '4', '5', '6', '7', '8', ',']) {
    await page.keyboard.press(`Control+${key}`);
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const seen = new Set<string>();
    for (let i = 0; i < 45; i++) {
      await page.keyboard.press('Tab');
      const info = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el || el === document.body) return null;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) >= 1;
        const ring = cs.boxShadow && cs.boxShadow !== 'none';
        const id = `${el.tagName}.${el.className}|${el.getAttribute('aria-label') ?? el.textContent?.slice(0, 30)}`;
        const visible = r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && Number(cs.opacity) > 0;
        let parentOpacity = 1;
        for (let p: HTMLElement | null = el; p; p = p.parentElement) parentOpacity *= Number(getComputedStyle(p).opacity);
        return { id, indicator: outline || ring, visible: visible && parentOpacity > 0.5 };
      });
      if (!info) continue;
      if (seen.has(info.id)) break;
      seen.add(info.id);
      if (!info.indicator) problems.push(`Ctrl+${key}: no focus indicator on ${info.id}`);
      if (!info.visible) problems.push(`Ctrl+${key}: focus on invisible element ${info.id}`);
    }
  }
  if (problems.length) console.log(problems.join('\n'));
  expect(problems).toEqual([]);
});
