// Visual sweep: every screen x themes x window sizes x display scaling.
// Saves screenshots for review and audits each one for horizontal overflow, clipped or spilling
// text, overlapping controls, controls under the window buttons, and (via axe-core) contrast and
// accessible names.
import { expect, test, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { launch, quit, setWindowSize, tempDataDir } from './helpers';

const SCALES = (process.env.KAIRO_SCALES ?? '1,1.25,1.5').split(',').map(Number);
const ALL_THEMES = ['light', 'dark', 'sage', 'slate', 'sand'];
const SIZES: Array<[number, number]> = [
  [720, 520], // minimum window size
  [1024, 700],
  [1280, 720], // 1920x1080 at 150 %
  [1600, 900], // wide (clamped to the screen at higher scaling)
];
const SIDEBAR = ['expanded', 'collapsed'] as const;
const OUT = path.resolve('test-results/visual');
const AXE = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function seed(page: Page) {
  await page.evaluate(async (today) => {
    const k = (window as any).kairo;
    const add = (n: number) => {
      const d = new Date(today + 'T12:00:00');
      d.setDate(d.getDate() + n);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    };
    const day = new Date(today + 'T12:00:00').getDay();
    const weekStart = add(-((day - 1 + 7) % 7));
    const g1 = await k.invoke('goals:create', { weekStart, title: 'Ship the portfolio website' });
    const g2 = await k.invoke('goals:create', { weekStart, title: 'Run 15 km in total and stretch after every single run this week' });
    await k.invoke('goals:create', { weekStart, title: 'Read two chapters' });
    const tasks = [
      { title: 'Finish the landing page hero section', urgent: true, important: true, plannedFor: today, goalId: g1.id },
      { title: 'Reply to Priya about the design review', urgent: true, important: false, plannedFor: today },
      { title: 'Morning run — 5 km easy pace', important: true, plannedFor: today, goalId: g2.id },
      { title: 'Pay electricity bill', urgent: true, important: true, due: add(-1) },
      { title: 'Plan next quarter goals and write them down in the journal with clear milestones', important: true, due: add(3) },
      { title: 'Book dentist appointment', due: add(1) },
      { title: 'Clean up downloads folder' },
      { title: 'Write about page', important: true, goalId: g1.id },
      { title: 'Stretch 10 minutes', important: true, goalId: g2.id, done: true },
    ];
    for (const t of tasks) {
      const created = await k.invoke('tasks:create', t);
      if (t.done) await k.invoke('tasks:update', created.id, { done: true });
    }
    await k.invoke('entries:create', { date: today, text: 'Team stand-up', time: '23:58' });
    await k.invoke('entries:create', { date: add(1), text: 'Go to the library and return the two overdue books', time: null });
    await k.invoke('entries:create', { date: add(4), text: 'Mum’s birthday', time: '09:00' });
    await k.invoke('alarms:create', { time: '07:00', label: 'Wake up', days: [1, 2, 3, 4, 5] });
    await k.invoke('alarms:create', { time: '22:30', label: 'Wind down — screens off', days: [] });
    await k.invoke('cities:set', [
      { tz: 'Europe/London', label: 'London' },
      { tz: 'America/New_York', label: 'New York' },
      { tz: 'Pacific/Honolulu', label: 'Honolulu' },
      { tz: 'Pacific/Auckland', label: 'Auckland' },
      { tz: 'America/Argentina/Buenos_Aires', label: 'Buenos Aires' },
    ]);
    const n1 = await k.invoke('notes:create', { title: 'Book ideas', body: 'Deep Work\nAtomic Habits\nThe Creative Act' });
    await k.invoke('notes:update', n1.id, { pinned: true });
    await k.invoke('notes:create', {
      title: 'Portfolio copy draft with a deliberately long title to test truncation in the list',
      body: 'Hi, I am a designer and developer who loves calm, useful software. '.repeat(6),
    });
    await k.invoke('notes:create', { title: '', body: 'Untitled scratch thought' });
    await k.invoke('journal:save', today, 'A calm, focused day. Finished the hero section and went for a run.');
    await k.invoke('journal:save', add(-1), 'Slow start, but the afternoon was productive.');
    await k.invoke('journal:save', add(-5), 'Planned the week. Three goals feel right.');
  }, iso(new Date()));
  await page.reload();
  await page.waitForSelector('[data-testid="today"]');
}

type Screen = { name: string; open: (page: Page, app: ElectronApplication) => Promise<void> };
const go = (key: string) => async (page: Page) => {
  await page.keyboard.press('Escape');
  await page.keyboard.press(`Control+${key}`);
};
const SCREENS: Screen[] = [
  { name: 'today', open: go('1') },
  { name: 'tasks-list', open: async (p) => { await go('2')(p); await p.getByTestId('mode-list').click(); } },
  { name: 'tasks-matrix', open: async (p) => { await go('2')(p); await p.getByTestId('mode-matrix').click(); } },
  { name: 'focus-pomodoro', open: async (p) => { await go('3')(p); await p.getByTestId('tab-pomodoro').click(); } },
  { name: 'focus-timer', open: async (p) => { await go('3')(p); await p.getByTestId('tab-timer').click(); } },
  { name: 'focus-alarms', open: async (p) => { await go('3')(p); await p.getByTestId('tab-alarms').click(); } },
  { name: 'calendar', open: go('4') },
  { name: 'goals', open: go('5') },
  { name: 'journal', open: go('6') },
  { name: 'notes', open: go('7') },
  { name: 'clock', open: go('8') },
  { name: 'settings', open: go(',') },
  {
    name: 'task-dialog',
    open: async (p) => {
      await go('2')(p);
      await p.getByTestId('mode-list').click();
      await p.locator('.tr-title', { hasText: 'Finish the landing page' }).click();
    },
  },
  {
    name: 'alert',
    open: async (p, app) => {
      await go('1')(p);
      await app.evaluate(() => (globalThis as any).__kairo.scheduler.countdownStart(1000, 'Tea is ready'));
      await p.getByRole('alertdialog').first().waitFor();
    },
  },
  {
    // Running timer shown in the sidebar (compact in the rail).
    name: 'timer-running',
    open: async (p, app) => {
      await go('2')(p);
      await app.evaluate(() => (globalThis as any).__kairo.scheduler.pomodoroStart({ phase: 'focus' }));
      await p.locator('.mini-timer').waitFor();
    },
  },
  {
    // Rail only: hover label for an icon.
    name: 'rail-tooltip',
    open: async (p) => {
      await go('2')(p);
      if (await p.locator('#sidebar.collapsed').count()) {
        await p.locator('#sidebar [data-nav="goals"]').hover();
        await p.getByTestId('nav-tip').waitFor();
      }
    },
  },
  {
    // Narrow windows: full sidebar opened over the content.
    name: 'nav-overlay',
    open: async (p) => {
      await go('1')(p);
      if (await p.evaluate(() => window.matchMedia('(max-width: 899px)').matches)) {
        await p.getByTestId('sidebar-toggle').click();
        await p.locator('#sidebar.overlay').waitFor();
        await p.waitForTimeout(250);
      }
    },
  },
];

interface Issue {
  type: string;
  detail: string;
}

async function audit(page: Page): Promise<Issue[]> {
  return page.evaluate(() => {
    const issues: { type: string; detail: string }[] = [];
    const vw = document.documentElement.clientWidth;
    const desc = (el: Element) => {
      const h = el as HTMLElement;
      const t = (h.innerText || h.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
      return `${el.tagName.toLowerCase()}.${String(h.className).split(' ').filter(Boolean).join('.')} "${t}"`;
    };
    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      for (let p: Element | null = el; p; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      }
      return true;
    };
    // A modal dialog or the narrow-window sidebar overlay covers the page; audit only what is on top.
    const modal = document.querySelector('dialog[open]') ?? document.querySelector('#sidebar.overlay');
    const scope: ParentNode = modal ?? document;

    const scroller = document.querySelector('.scroll');
    if (scroller && scroller.scrollWidth > scroller.clientWidth + 1)
      issues.push({ type: 'horizontal-scroll', detail: `content ${scroller.scrollWidth - scroller.clientWidth}px wider than view` });
    if (document.documentElement.scrollWidth > vw + 1) issues.push({ type: 'horizontal-scroll', detail: 'page wider than window' });

    for (const el of scope.querySelectorAll('*')) {
      if (!visible(el)) continue;
      const h = el as HTMLElement;
      const cs = getComputedStyle(h);
      const r = h.getBoundingClientRect();
      const hasText = [...h.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (hasText && !['INPUT', 'TEXTAREA', 'SELECT', 'OPTION'].includes(h.tagName)) {
        const clipsX = cs.overflowX !== 'visible';
        if (h.scrollWidth > h.clientWidth + 1 && h.clientWidth > 0) {
          if (clipsX && cs.textOverflow !== 'ellipsis') issues.push({ type: 'clipped-text', detail: desc(h) });
          if (!clipsX && cs.whiteSpace === 'nowrap') issues.push({ type: 'text-spills', detail: desc(h) });
        }
        if (cs.overflowY !== 'visible' && h.scrollHeight > h.clientHeight + 2 && h.clientHeight > 0 && cs.webkitLineClamp === 'none')
          issues.push({ type: 'clipped-text-y', detail: desc(h) });
      }
      if (r.right > vw + 1 && !h.closest('.scroll, .list-scroll, .editor-scroll, .combo-list')) {
        issues.push({ type: 'offscreen', detail: desc(h) });
      }
    }

    // Overlapping interactive controls (ignoring nesting and deliberate overlays).
    // Visible part of an element: its box clipped by every scrolling/clipping ancestor.
    const clipped = (el: Element) => {
      const r = el.getBoundingClientRect();
      let { left, top, right, bottom } = r;
      for (let p = el.parentElement; p; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
        const pr = p.getBoundingClientRect();
        left = Math.max(left, pr.left);
        top = Math.max(top, pr.top);
        right = Math.min(right, pr.right);
        bottom = Math.min(bottom, pr.bottom);
      }
      return { left, top, right, bottom };
    };
    const all = [...scope.querySelectorAll('button, input, select, textarea, [tabindex="0"]')].filter(
      (el) => visible(el) && (modal || !el.closest('.alerts, .toast')),
    );
    const allRects = all.map(clipped);
    const keep = allRects.map((r) => r.right - r.left > 1 && r.bottom - r.top > 1);
    const ctrls = all.filter((_, i) => keep[i]);
    const rects = allRects.filter((_, i) => keep[i]);
    for (let i = 0; i < ctrls.length; i++) {
      for (let j = i + 1; j < ctrls.length; j++) {
        const a = ctrls[i];
        const b = ctrls[j];
        if (a.contains(b) || b.contains(a)) continue;
        if (a.closest('label') && a.closest('label') === b.closest('label')) continue;
        const ra = rects[i];
        const rb = rects[j];
        const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        const hh = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (w > 2 && hh > 2) issues.push({ type: 'overlap', detail: `${desc(a)} × ${desc(b)}` });
      }
    }

    // Nothing clickable under the native minimise/maximise/close buttons (top-right 140 x 40).
    for (const el of document.querySelectorAll('button, input, select, textarea, a')) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.top < 40 && r.right > vw - 140) issues.push({ type: 'under-window-controls', detail: desc(el) });
    }

    // Sidebar: no scrollbar of its own, nothing spilling out, labels shown only when expanded,
    // exactly one highlighted section.
    const sb = document.querySelector<HTMLElement>('#sidebar');
    const nav = document.querySelector<HTMLElement>('#sidebar .nav');
    if (nav && innerHeight >= 500 && nav.scrollHeight > nav.clientHeight + 1)
      issues.push({ type: 'unexpected-scrollbar', detail: `sidebar nav scrolls (${nav.scrollHeight} > ${nav.clientHeight})` });
    if (sb && sb.scrollWidth > sb.clientWidth + 1)
      issues.push({ type: 'sidebar-overflow', detail: `${sb.scrollWidth - sb.clientWidth}px` });
    if (sb?.classList.contains('collapsed')) {
      for (const l of sb.querySelectorAll('.nav-label, .brand-name, .mt-label')) {
        if (visible(l)) issues.push({ type: 'rail-label-visible', detail: desc(l) });
      }
    } else if (sb) {
      for (const l of sb.querySelectorAll<HTMLElement>('.nav-label')) {
        if (!visible(l)) issues.push({ type: 'label-hidden', detail: desc(l) });
        else if (l.scrollWidth > l.clientWidth + 1) issues.push({ type: 'clipped-label', detail: desc(l) });
      }
    }
    const active = document.querySelectorAll('#sidebar .nav-item.active');
    if (active.length !== 1) issues.push({ type: 'active-nav', detail: `${active.length} highlighted items` });
    else if (sb) {
      const bg = getComputedStyle(active[0]).backgroundColor;
      if (bg === getComputedStyle(sb).backgroundColor || bg === 'rgba(0, 0, 0, 0)')
        issues.push({ type: 'active-nav', detail: 'active item is not highlighted' });
    }
    const tip = document.querySelector('[data-testid="nav-tip"]');
    if (tip) {
      const r = tip.getBoundingClientRect();
      if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight)
        issues.push({ type: 'tooltip-offscreen', detail: desc(tip) });
      if (sb && r.left < sb.getBoundingClientRect().right) issues.push({ type: 'tooltip-overlaps-rail', detail: desc(tip) });
    }

    // Today: clock, quote, Start focus and the cards share the content area's centre.
    if (document.querySelector('[data-testid="tile-clock"]')) {
      const area = document.querySelector('.scroll')!.getBoundingClientRect();
      const mid = area.left + area.width / 2;
      for (const sel of ['[data-testid="tile-clock"]', '[data-testid="quote"]', '.focus-cta', '.today-grid']) {
        const el = document.querySelector(sel);
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const off = r.left + r.width / 2 - mid;
        if (Math.abs(off) > 1.5) issues.push({ type: 'today-off-centre', detail: `${sel} ${off.toFixed(1)}px` });
      }
    }
    return issues;
  });
}

async function axeAudit(page: Page): Promise<Issue[]> {
  const has = await page.evaluate(() => typeof (window as any).axe !== 'undefined');
  if (!has) await page.evaluate(AXE);
  const res = await page.evaluate(async () => {
    const axe = (window as any).axe;
    const r = await axe.run(document, {
      runOnly: {
        type: 'rule',
        values: [
          'color-contrast',
          'button-name',
          'label',
          'select-name',
          'link-name',
          'aria-allowed-attr',
          'aria-required-children',
          'aria-required-parent',
          'aria-valid-attr-value',
          'aria-toggle-field-name',
          'aria-input-field-name',
          'aria-progressbar-name',
          'nested-interactive',
          'duplicate-id-aria',
        ],
      },
    });
    return r.violations.map((v: any) => ({
      id: v.id,
      nodes: v.nodes.slice(0, 4).map((n: any) => `${n.target.join(' ')} ${n.any?.[0]?.message ?? ''}`.slice(0, 220)),
    }));
  });
  return res.flatMap((v: any) => v.nodes.map((n: string) => ({ type: `axe:${v.id}`, detail: n })));
}

test('visual sweep across themes, sizes and display scaling', async () => {
  test.setTimeout(30 * 60_000);
  const report: Record<string, Issue[]> = {};
  for (const scale of SCALES) {
    const { app, page } = await launch(tempDataDir(`visual-${scale}`), [`--force-device-scale-factor=${scale}`]);
    await seed(page);
    const themes = process.env.KAIRO_THEMES?.split(',') ?? (scale === 1 ? ALL_THEMES : ['light', 'dark']);
    for (const theme of themes) {
      for (const sidebar of SIDEBAR) {
        await page.evaluate(
          ([t, c]) => (window as any).kairo.invoke('settings:update', { theme: t, sidebarCollapsed: c }),
          [theme, sidebar === 'collapsed'] as const,
        );
        await page.reload();
        await page.waitForSelector('[data-testid="today"]');
        const sizesSeen = new Set<string>();
        for (const [w, h] of SIZES) {
          await setWindowSize(app, w, h);
          await page.waitForTimeout(400); // let the sidebar width transition finish
          const actual = await page.evaluate(() => `${innerWidth}x${innerHeight}`);
          if (sizesSeen.has(actual)) continue; // clamped to the same size as a previous step
          sizesSeen.add(actual);
          const titleLefts: Record<string, { title: number; content: number }> = {};
          for (const s of SCREENS) {
            await s.open(page, app);
            await page.waitForTimeout(140);
            const key = `${scale}x/${theme}/${sidebar}/${actual}/${s.name}`;
            const dir = path.join(OUT, `${scale}x`, theme, sidebar, actual);
            fs.mkdirSync(dir, { recursive: true });
            const shot = () => page.screenshot({ path: path.join(dir, `${s.name}.png`), timeout: 15_000 });
            await shot().catch(async () => {
              await page.waitForTimeout(500);
              await shot();
            });
            const issues = await audit(page);
            if (scale === 1 && w === 1024) issues.push(...(await axeAudit(page)));
            if (issues.length) report[key] = issues;
            if (!['task-dialog', 'alert', 'rail-tooltip', 'nav-overlay'].includes(s.name)) {
              const pos = await page.evaluate(() => {
                const t = document.querySelector('.page-title');
                const next = t?.closest('.page')?.querySelector(':scope > .page-head + *');
                return t && next ? { title: t.getBoundingClientRect().left, content: next.getBoundingClientRect().left } : null;
              });
              if (pos) titleLefts[s.name] = pos;
            }
            if (s.name === 'alert') {
              const stop = page.getByRole('alertdialog').getByRole('button', { name: 'Stop' });
              if (await stop.count()) await stop.first().click();
            }
            if (s.name === 'timer-running') {
              await app.evaluate(() => (globalThis as any).__kairo.scheduler.pomodoroReset());
              await page.locator('.mini-timer').waitFor({ state: 'detached' });
            }
            await page.mouse.move(Math.round(w / 2), 18); // off any hover target (title bar strip)
            await page.keyboard.press('Escape');
          }
          // Every section's title (and the content under it) starts at the same x.
          const lefts = Object.values(titleLefts);
          const ref = lefts[0];
          for (const [name, p] of Object.entries(titleLefts)) {
            const issues: Issue[] = [];
            if (Math.abs(p.title - ref.title) > 1) issues.push({ type: 'title-misaligned', detail: `${name} title at ${p.title} vs ${ref.title}` });
            if (Math.abs(p.content - p.title) > 1) issues.push({ type: 'content-misaligned', detail: `${name} content at ${p.content} vs title ${p.title}` });
            if (issues.length) report[`${scale}x/${theme}/${sidebar}/${actual}/${name}#align`] = issues;
          }
        }
      }
    }
    await quit(app);
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  const total = Object.values(report).reduce((n, l) => n + l.length, 0);
  console.log(`visual issues: ${total} across ${Object.keys(report).length} screens`);
  expect(report).toEqual({});
});
