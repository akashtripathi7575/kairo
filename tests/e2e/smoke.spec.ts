import { expect, test } from '@playwright/test';
import { launch, nav, quit, setWindowSize, tempDataDir } from './helpers';

test('app starts on Today with no errors and every section renders', async () => {
  const { app, page } = await launch(tempDataDir('smoke'));
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  await setWindowSize(app, 1280, 800);

  await expect(page.getByTestId('tile-clock')).toBeVisible();
  await expect(page.getByTestId('quote')).toBeVisible();
  await expect(page.getByTestId('start-focus')).toBeVisible();
  await page.screenshot({ path: 'test-results/smoke/today.png' });

  for (const [label, id] of [
    ['Tasks', 'tasks'],
    ['Focus', 'focus'],
    ['Calendar', 'calendar'],
    ['Weekly goals', 'goals'],
    ['Journal', 'journal'],
    ['Notes', 'notes'],
    ['World clock', 'clock'],
    ['Settings', 'settings'],
  ] as const) {
    if (label === 'Settings') await page.getByRole('button', { name: 'Settings', exact: true }).click();
    else await nav(page, label);
    await expect(page.getByTestId(id)).toBeVisible();
    await page.screenshot({ path: `test-results/smoke/${id}.png` });
  }

  expect(errors).toEqual([]);
  await quit(app);
});
