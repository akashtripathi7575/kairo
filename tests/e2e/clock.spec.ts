import { expect, test } from '@playwright/test';
import { zoneOffsetMinutes, zonedParts } from '../../src/lib/cities';
import { QUOTES, quoteFor } from '../../src/lib/quotes';
import { launch, nav, quit, setWindowSize, tempDataDir } from './helpers';

const pad = (n: number) => String(n).padStart(2, '0');
const fmt12 = (d: Date) => `${d.getHours() % 12 || 12}:${pad(d.getMinutes())} ${d.getHours() >= 12 ? 'PM' : 'AM'}`;
const fmt24 = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

test.describe('time zone maths (DST-aware)', () => {
  test('offsets follow daylight saving rules', () => {
    expect(zoneOffsetMinutes(new Date('2026-07-01T12:00:00Z'), 'America/New_York')).toBe(-240);
    expect(zoneOffsetMinutes(new Date('2026-12-01T12:00:00Z'), 'America/New_York')).toBe(-300);
    expect(zoneOffsetMinutes(new Date('2026-07-01T12:00:00Z'), 'Europe/London')).toBe(60);
    expect(zoneOffsetMinutes(new Date('2026-12-01T12:00:00Z'), 'Europe/London')).toBe(0);
    expect(zoneOffsetMinutes(new Date('2026-07-01T12:00:00Z'), 'Australia/Sydney')).toBe(600);
    expect(zoneOffsetMinutes(new Date('2026-12-01T12:00:00Z'), 'Australia/Sydney')).toBe(660);
    expect(zoneOffsetMinutes(new Date('2026-07-01T12:00:00Z'), 'Asia/Kolkata')).toBe(330);
    expect(zoneOffsetMinutes(new Date('2026-12-01T12:00:00Z'), 'Asia/Kathmandu')).toBe(345);
    // US switch-over day: 8 March 2026, 02:00 local -> 03:00
    expect(zoneOffsetMinutes(new Date('2026-03-08T06:59:00Z'), 'America/New_York')).toBe(-300);
    expect(zoneOffsetMinutes(new Date('2026-03-08T07:01:00Z'), 'America/New_York')).toBe(-240);
  });

  test('city dates roll over to yesterday / tomorrow correctly', () => {
    const t = new Date('2026-11-28T20:00:00Z');
    expect(zonedParts(t, 'Asia/Kolkata')).toMatchObject({ d: 29, h: 1, mi: 30 }); // already tomorrow
    expect(zonedParts(t, 'Pacific/Honolulu')).toMatchObject({ d: 28, h: 10, mi: 0 });
    expect(zonedParts(t, 'Pacific/Auckland')).toMatchObject({ d: 29, h: 9, mi: 0 });
    expect(zonedParts(new Date('2026-11-28T03:00:00Z'), 'America/Los_Angeles')).toMatchObject({ d: 27, h: 19 });
  });

  test('daily quote is stable for a day and changes every day', () => {
    const a = quoteFor(new Date(2026, 10, 28, 8, 0));
    const b = quoteFor(new Date(2026, 10, 28, 23, 59));
    expect(a).toBe(b);
    let prev = quoteFor(new Date(2026, 0, 1));
    const seen = new Set([prev.text]);
    for (let i = 1; i < QUOTES.length; i++) {
      const q = quoteFor(new Date(2026, 0, 1 + i));
      expect(q.text).not.toBe(prev.text);
      seen.add(q.text);
      prev = q;
    }
    expect(seen.size).toBe(QUOTES.length); // cycles through every quote before repeating
  });
});

test('Today clock shows local time, digits stay fixed, 12/24h toggles and quote is stable', async () => {
  const dir = tempDataDir('clock');
  let quote = '';
  {
    const { app, page } = await launch(dir);
    await setWindowSize(app, 1280, 800);
    const clock = page.getByTestId('tile-clock');
    const label = (await clock.getAttribute('aria-label'))!;
    const now = new Date();
    const before = new Date(now.getTime() - 60_000);
    expect([fmt12(now), fmt12(before)]).toContain(label.split('.')[0]);

    // Digits have identical fixed widths so they never shift as the time changes.
    const widths = await page.locator('.tile .digit').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
    expect(widths).toHaveLength(4);
    expect(Math.max(...widths) - Math.min(...widths)).toBeLessThan(0.5);
    const tiles = await page.locator('.tile').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()));
    expect(Math.abs(tiles[0].width - tiles[1].width)).toBeLessThan(0.5);
    expect(Math.abs(tiles[0].width - tiles[0].height)).toBeLessThan(0.5); // square

    await expect(page.locator('.ampm')).toHaveCount(1);
    await clock.click(); // switch to 24h
    const label24 = (await clock.getAttribute('aria-label'))!;
    const n2 = new Date();
    expect([fmt24(n2), fmt24(new Date(n2.getTime() - 60_000))]).toContain(label24.split('.')[0]);
    await expect(page.locator('.ampm')).toHaveCount(0);

    quote = (await page.getByTestId('quote').textContent())!;
    expect(quote).toContain(quoteFor(new Date()).text);

    // Clock section: seconds tick
    await nav(page, 'World clock');
    const t1 = await page.getByTestId('local-time').textContent();
    await page.waitForTimeout(1300);
    expect(await page.getByTestId('local-time').textContent()).not.toBe(t1);
    await quit(app);
  }
  {
    const { app, page } = await launch(dir);
    expect(await page.getByTestId('quote').textContent()).toBe(quote);
    await expect(page.locator('.ampm')).toHaveCount(0); // 24h remembered
    await quit(app);
  }
});

test('world clock: add, reorder, remove and day indicators', async () => {
  const { app, page } = await launch(tempDataDir('worldclock'));
  await setWindowSize(app, 1280, 800);
  await nav(page, 'World clock');
  for (const city of ['Honolulu', 'Auckland', 'London']) {
    await page.getByTestId('city-search').fill(city);
    await page.getByTestId('city-search').press('Enter');
    await expect(page.locator('.wc-row', { hasText: city })).toBeVisible();
  }
  const names = () => page.locator('.wc-name').allTextContents();
  expect(await names()).toEqual(['Honolulu', 'Auckland', 'London']);

  // Day indicator matches what Intl says right now.
  const localDay = await page.evaluate(() => new Date().toDateString());
  for (const [city, tz] of [
    ['Honolulu', 'Pacific/Honolulu'],
    ['Auckland', 'Pacific/Auckland'],
    ['London', 'Europe/London'],
  ] as const) {
    const p = zonedParts(new Date(), tz);
    const cityDate = new Date(p.y, p.mo - 1, p.d);
    const local = new Date(localDay);
    const expected = cityDate < local ? 'Yesterday' : cityDate > local ? 'Tomorrow' : null;
    const badge = page.locator('.wc-row', { hasText: city }).getByTestId('wc-day');
    if (expected) await expect(badge).toHaveText(expected);
    else await expect(badge).toHaveCount(0);
    const shown = await page.locator('.wc-row', { hasText: city }).locator('.wc-time').textContent();
    expect(shown).toBe(`${p.h % 12 || 12}:${pad(p.mi)} ${p.h >= 12 ? 'PM' : 'AM'}`);
  }

  // Reorder with the keyboard-accessible buttons, then remove.
  const london = page.locator('.wc-row', { hasText: 'London' });
  await london.getByRole('button', { name: 'Move London up' }).click();
  expect(await names()).toEqual(['Honolulu', 'London', 'Auckland']);
  await page.locator('.wc-row', { hasText: 'Honolulu' }).getByRole('button', { name: 'Remove Honolulu' }).click();
  expect(await names()).toEqual(['London', 'Auckland']);
  await quit(app);
});
