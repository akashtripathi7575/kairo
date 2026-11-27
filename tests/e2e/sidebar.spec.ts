import { expect, test, type Page } from '@playwright/test';
import { launch, quit, setWindowSize, tempDataDir } from './helpers';

const sidebarWidth = (page: Page) => page.locator('#sidebar').evaluate((el) => el.getBoundingClientRect().width);
const navOrder = (page: Page) =>
  page.locator('#sidebar [data-nav]').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.nav));
const iconXs = (page: Page) =>
  page.locator('#sidebar .nav-item svg').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)));
const centerX = (page: Page, sel: string) =>
  page.locator(sel).first().evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.left + r.width / 2;
  });
const settle = (page: Page) => page.waitForTimeout(350); // width transition is 220 ms

test('sidebar collapses to an icon rail, remembers the choice, and labels rail icons', async () => {
  const dir = tempDataDir('sidebar');
  {
    const { app, page } = await launch(dir);
    await setWindowSize(app, 1280, 800);
    const toggle = page.getByTestId('sidebar-toggle');

    // Expanded by default: icon + label for each section.
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(toggle).toHaveAccessibleName('Collapse sidebar');
    expect(await sidebarWidth(page)).toBeGreaterThan(200);
    await expect(page.locator('#sidebar .nav-label', { hasText: 'Weekly goals' })).toBeVisible();
    const orderExpanded = await navOrder(page);
    const xsExpanded = await iconXs(page);
    const clockExpanded = await centerX(page, '[data-testid="tile-clock"]');
    const quoteExpanded = await centerX(page, '[data-testid="quote"]');
    const cardsExpanded = await centerX(page, '.today-grid');

    // Collapse.
    await toggle.click();
    await settle(page);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toHaveAccessibleName('Expand sidebar');
    expect(Math.round(await sidebarWidth(page))).toBe(64);
    await expect(page.locator('#sidebar .nav-label', { hasText: 'Weekly goals' })).toBeHidden();
    // Same icons, same order, same horizontal position.
    expect(await navOrder(page)).toEqual(orderExpanded);
    expect(await iconXs(page)).toEqual(xsExpanded);

    // Today hero stays centred in the content area and moves as one block.
    const area = await page.locator('.scroll').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.left + r.width / 2;
    });
    const clock = await centerX(page, '[data-testid="tile-clock"]');
    const quote = await centerX(page, '[data-testid="quote"]');
    const cards = await centerX(page, '.today-grid');
    expect(Math.abs(clock - area)).toBeLessThan(1.5);
    expect(Math.abs(quote - clock)).toBeLessThan(1.5);
    const shift = clock - clockExpanded;
    expect(shift).toBeLessThan(-70); // sidebar shrank by 156 px -> centre moves ~78 px left
    expect(Math.abs(quote - quoteExpanded - shift)).toBeLessThan(1.5);
    expect(Math.abs(cards - cardsExpanded - shift)).toBeLessThan(1.5);

    // Active section is highlighted in the rail.
    await page.locator('#sidebar [data-nav="tasks"]').click();
    await expect(page.locator('#sidebar [data-nav="tasks"]')).toHaveClass(/active/);
    await expect(page.locator('#sidebar [data-nav="tasks"]')).toHaveAttribute('aria-current', 'page');
    await expect(page.locator('#sidebar .nav-item.active')).toHaveCount(1);

    // Hover shows the section name and shortcut.
    await page.locator('#sidebar [data-nav="goals"]').hover();
    const tip = page.getByTestId('nav-tip');
    await expect(tip).toBeVisible();
    await expect(tip).toContainText('Weekly goals');
    await expect(tip).toContainText('Ctrl+5');
    const tipBox = await tip.boundingBox();
    expect(tipBox!.x).toBeGreaterThanOrEqual(64);
    await page.mouse.move(700, 400);
    await expect(tip).toBeHidden();

    // Keyboard focus shows it too; Escape dismisses it.
    await page.locator('#sidebar [data-nav="calendar"]').focus();
    await page.keyboard.press('ArrowDown'); // no-op key, keeps focus-visible on
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(tip).toContainText('Calendar');
    await page.keyboard.press('Escape');
    await expect(tip).toBeHidden();
    await quit(app);
  }
  {
    // Preference survives a restart.
    const { app, page } = await launch(dir);
    await setWindowSize(app, 1280, 800);
    expect(Math.round(await sidebarWidth(page))).toBe(64);
    await expect(page.getByTestId('sidebar-toggle')).toHaveAttribute('aria-expanded', 'false');
    // Ctrl+B expands again, and that is remembered too.
    await page.keyboard.press('Control+b');
    await settle(page);
    expect(await sidebarWidth(page)).toBeGreaterThan(200);
    await quit(app);
  }
  {
    const { app, page } = await launch(dir);
    await setWindowSize(app, 1280, 800);
    expect(await sidebarWidth(page)).toBeGreaterThan(200);
    await quit(app);
  }
});

test('narrow windows keep the rail and open the full sidebar over the content', async () => {
  const { app, page } = await launch(tempDataDir('sidebar-narrow'));
  await setWindowSize(app, 800, 600);
  await settle(page);
  // Rail even though the saved preference is "expanded".
  expect(Math.round(await sidebarWidth(page))).toBe(64);
  const toggle = page.getByTestId('sidebar-toggle');
  await expect(toggle).toHaveAccessibleName('Open sidebar');
  const contentLeft = await page.locator('.main').evaluate((el) => el.getBoundingClientRect().left);

  await toggle.click();
  await expect(page.locator('#sidebar.overlay')).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#sidebar .nav-label', { hasText: 'Journal' })).toBeVisible();
  // Content does not move underneath the overlay.
  expect(await page.locator('.main').evaluate((el) => el.getBoundingClientRect().left)).toBe(contentLeft);

  // Choosing a section navigates and closes the overlay.
  await page.locator('#sidebar [data-nav="journal"]').click();
  await expect(page.getByTestId('journal')).toBeVisible();
  await expect(page.locator('#sidebar.overlay')).toHaveCount(0);

  // Escape and the backdrop close it as well.
  await toggle.click();
  await expect(page.locator('#sidebar.overlay')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#sidebar.overlay')).toHaveCount(0);
  await toggle.click();
  await page.locator('.nav-scrim').click({ position: { x: 600, y: 300 } });
  await expect(page.locator('#sidebar.overlay')).toHaveCount(0);

  // Widening the window brings back the remembered (expanded) layout.
  await setWindowSize(app, 1200, 760);
  await settle(page);
  expect(await sidebarWidth(page)).toBeGreaterThan(200);
  await quit(app);
});
