import { expect, test } from '@playwright/test';
import { launch, nav, quit, setWindowSize, tempDataDir, type Launched } from './helpers';

let ctx: Launched;

test.beforeAll(async () => {
  ctx = await launch(tempDataDir('sync'));
  await setWindowSize(ctx.app, 1280, 800);
});
test.afterAll(async () => quit(ctx.app));

test('tasks stay in sync between list, matrix, Today and goals', async () => {
  const { page } = ctx;

  // --- Add in the list (urgent + important) -> appears in matrix "Do first"
  await nav(page, 'Tasks');
  await page.getByTestId('task-add-input').fill('Write report');
  await page.getByRole('group', { name: 'Add a task' }).getByRole('button', { name: 'Urgent' }).click();
  await page.getByTestId('task-add-input').press('Enter');
  const row = page.locator('.task-row', { hasText: 'Write report' });
  await expect(row).toBeVisible();
  await expect(row.locator('.chip.q')).toHaveText('Do first');

  await page.getByTestId('mode-matrix').click();
  const doQ = page.locator('[data-quadrant="do"]');
  await expect(doQ.locator('.quad-card', { hasText: 'Write report' })).toBeVisible();

  // --- Drag to "Schedule" -> list reflects it
  const card = doQ.locator('.quad-card', { hasText: 'Write report' });
  await card.dragTo(page.locator('[data-quadrant="schedule"]'));
  await expect(page.locator('[data-quadrant="schedule"] .quad-card', { hasText: 'Write report' })).toBeVisible();
  await page.getByTestId('mode-list').click();
  await expect(row.locator('.chip.q')).toHaveText('Schedule');

  // --- Keyboard move (press 4) in the matrix -> "Eliminate" in list
  await page.getByTestId('mode-matrix').click();
  await page.locator('[data-quadrant="schedule"] .quad-card', { hasText: 'Write report' }).locator('.qc-title').focus();
  await page.keyboard.press('4');
  await expect(page.locator('[data-quadrant="drop"] .quad-card', { hasText: 'Write report' })).toBeVisible();
  await page.getByTestId('mode-list').click();
  await expect(row.locator('.chip.q')).toHaveText('Eliminate');

  // --- Complete in the matrix -> list moves it to Completed and counts update
  await page.getByTestId('mode-matrix').click();
  await page.locator('[data-quadrant="drop"] .quad-card', { hasText: 'Write report' }).locator('input.check').check();
  await page.getByTestId('mode-list').click();
  await expect(page.getByText(/0 open · 1 done today/)).toBeVisible();
  await page.getByRole('button', { name: /Completed/ }).click();
  await expect(page.locator('.task-row.done', { hasText: 'Write report' })).toBeVisible();

  // --- Add from Today -> shows in list "Today" group and matrix "Do first"
  await nav(page, 'Today');
  await page.getByTestId('today-add').fill('Call the bank');
  await page.getByTestId('today-add').press('Enter');
  await expect(page.locator('.prio-row', { hasText: 'Call the bank' })).toBeVisible();
  await nav(page, 'Tasks');
  await expect(page.getByRole('region', { name: 'Today' }).locator('.task-row', { hasText: 'Call the bank' })).toBeVisible();
  await page.getByTestId('mode-matrix').click();
  await expect(page.locator('[data-quadrant="do"] .quad-card', { hasText: 'Call the bank' })).toBeVisible();

  // --- Complete on Today -> matrix and list update
  await nav(page, 'Today');
  await page.locator('.prio-row', { hasText: 'Call the bank' }).locator('input.check').check();
  await expect(page.locator('.prio-row.done', { hasText: 'Call the bank' })).toBeVisible();
  await expect(page.locator('.card-count').first()).toHaveText('1 of 1 done');
  await nav(page, 'Tasks');
  await expect(page.locator('[data-quadrant="do"] .quad-card.done', { hasText: 'Call the bank' })).toBeVisible();

  // --- Weekly goal: link tasks, progress text, goal chip on Today
  await nav(page, 'Weekly goals');
  await page.getByTestId('goal-add-input').fill('Ship portfolio site');
  await page.getByTestId('goal-add-input').press('Enter');
  const goal = page.locator('article', { hasText: 'Ship portfolio site' });
  const addForGoal = goal.getByLabel('Add a task for Ship portfolio site');
  await addForGoal.fill('Design landing page');
  await addForGoal.press('Enter');
  await addForGoal.fill('Write about page');
  await addForGoal.press('Enter');
  await expect(goal.getByTestId('goal-progress')).toHaveText('0 of 2 tasks complete');
  await goal.locator('.goal-task', { hasText: 'Design landing page' }).locator('input.check').check();
  await expect(goal.getByTestId('goal-progress')).toHaveText('1 of 2 tasks complete');

  // Plan the other goal task for today from the list, then check Today shows its goal.
  await nav(page, 'Tasks');
  await page.getByTestId('mode-list').click();
  const aboutRow = page.locator('.task-row', { hasText: 'Write about page' });
  await expect(aboutRow.locator('.chip', { hasText: 'Ship portfolio site' })).toBeVisible();
  await aboutRow.hover();
  await aboutRow.getByRole('button', { name: 'Plan for today' }).click();
  await nav(page, 'Today');
  const prio = page.locator('.prio-row', { hasText: 'Write about page' });
  await expect(prio).toBeVisible();
  await expect(prio.locator('.chip', { hasText: 'Ship portfolio site' })).toBeVisible();
  await expect(page.locator('.goal-pill', { hasText: 'Ship portfolio site' })).toContainText('1/2');

  // Complete it on Today -> goal reaches 2 of 2
  await prio.locator('input.check').check();
  await expect(page.locator('.goal-pill', { hasText: 'Ship portfolio site' })).toContainText('2/2');
  await nav(page, 'Weekly goals');
  await expect(goal.getByTestId('goal-progress')).toHaveText('2 of 2 tasks complete');

  // --- Edit via dialog from the matrix changes the list
  await nav(page, 'Tasks');
  await page.getByTestId('mode-matrix').click();
  await page.locator('.quad-card', { hasText: 'Design landing page' }).locator('.qc-title').click();
  const dialog = page.getByRole('dialog', { name: 'Edit task' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Task', { exact: true }).fill('Design landing page v2');
  await dialog.getByRole('button', { name: 'Save' }).click();
  await expect(dialog).toBeHidden();
  await page.getByTestId('mode-list').click();
  await page.getByRole('button', { name: /Completed/ }).click();
  await expect(page.locator('.task-row', { hasText: 'Design landing page v2' })).toBeVisible();
});
