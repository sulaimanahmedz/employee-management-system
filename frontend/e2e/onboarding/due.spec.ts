import { randomBytes } from 'node:crypto';
import { expect, test } from '../support/auth-fixture';
import type { APIRequestContext, Page } from '@playwright/test';

/** Local calendar date the given number of days from today, matching what the browser shows. */
function day(offset: number) {
  const now = new Date(), date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
async function addEmployee(request: APIRequestContext, ids: number[], lastName: string, status = 'ACTIVE') {
  const response = await request.post('/api/v1/employees', { data: { firstName: 'Synthetic', lastName,
    email: `${lastName.toLowerCase()}@example.com`, department: `Dept ${lastName}`, jobTitle: 'Analyst', status } });
  expect(response.status()).toBe(201);
  const id: number = (await response.json()).id; ids.push(id); return id;
}
async function addTask(request: APIRequestContext, id: number, title: string, owner: string, offset: number | null) {
  const response = await request.post(`/api/v1/employees/${id}/onboarding-tasks`, { data: { title, owner, dueOn: offset === null ? null : day(offset) } });
  expect(response.status()).toBe(201);
  return (await response.json()).id as number;
}
const panel = (page: Page) => page.getByRole('region', { name: 'Onboarding tasks due' });
const rows = (page: Page, lastName: string) => panel(page).getByRole('row').filter({ hasText: `Dept ${lastName}` });
const tagFor = (page: Page) => `${page.viewportSize()!.width}${randomBytes(3).toString('hex')}`;

test.describe('Onboarding tasks due', () => {
  test('lists overdue and due open tasks, ignores directory filters and drops a task completed from the opened profile', async ({ page, request }) => {
    const tag = tagFor(page), overdue = `Overdue${tag}`, due = `Due${tag}`, outside = `Outside${tag}`, former = `Former${tag}`;
    const ids: number[] = [];
    try {
      await addTask(request, await addEmployee(request, ids, overdue), 'Order laptop', 'IT', -1);
      const dueId = await addEmployee(request, ids, due, 'ON_LEAVE');
      await addTask(request, dueId, 'Security training', 'People team', 7);
      await addTask(request, dueId, 'Issue badge', 'Facilities', 0);
      const outsideId = await addEmployee(request, ids, outside);
      await addTask(request, outsideId, 'Later review', 'Manager', 8);
      await addTask(request, outsideId, 'Undated introduction', 'Buddy', null);
      const done = await addTask(request, outsideId, 'Signed contract', 'HR', -3);
      expect((await request.put(`/api/v1/employees/${outsideId}/onboarding-tasks/${done}/completion`, { data: { completed: true } })).status()).toBe(200);
      await addTask(request, await addEmployee(request, ids, former, 'INACTIVE'), 'Old task', 'IT', -1);
      await page.goto('/');
      await expect(rows(page, overdue).getByRole('cell')).toHaveText([`Dept ${overdue}`, 'Order laptop', 'IT', day(-1), 'Overdue']);
      await expect(rows(page, due)).toHaveCount(2);
      await expect(rows(page, due).nth(0).getByRole('cell')).toHaveText([`Dept ${due}`, 'Issue badge', 'Facilities', day(0), 'Due soon']);
      await expect(rows(page, due).nth(1).getByRole('cell')).toHaveText([`Dept ${due}`, 'Security training', 'People team', day(7), 'Due soon']);
      await expect(rows(page, outside)).toHaveCount(0); await expect(rows(page, former)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

      await page.getByLabel('Search employees').fill('nothing-matches-this-search');
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('No employees match your filters')).toBeVisible();
      await expect(rows(page, overdue)).toHaveCount(1);

      await panel(page).getByRole('button', { name: `Synthetic ${overdue}: open profile from due onboarding tasks` }).click();
      await expect(page.getByRole('heading', { level: 1, name: `Synthetic ${overdue}` })).toBeVisible();
      const checklist = page.getByRole('region', { name: 'Onboarding checklist', exact: true });
      await checklist.getByRole('button', { name: 'Complete Order laptop', exact: true }).click();
      await expect(checklist.getByText('Task updated.')).toBeVisible();
      await page.getByRole('button', { name: 'Back to directory' }).click();
      await expect(rows(page, due)).toHaveCount(2);
      await expect(rows(page, overdue)).toHaveCount(0);
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });

  test('pages through more than ten tasks and returns from an emptied last page', async ({ page, request }) => {
    const lastName = `Paged${tagFor(page)}`; const ids: number[] = [];
    try {
      const id = await addEmployee(request, ids, lastName); let last = 0;
      for (let offset = -5; offset < 6; offset++) last = await addTask(request, id, `Task ${offset}`, 'IT', offset);
      await page.goto('/');
      const pages = panel(page).getByRole('group', { name: 'Due onboarding tasks pages' });
      await expect(pages).toContainText('Page 1 of 2'); await expect(rows(page, lastName)).toHaveCount(10);
      await pages.getByRole('button', { name: 'Next' }).click();
      await expect(pages).toContainText('Page 2 of 2'); await expect(rows(page, lastName)).toHaveCount(1);
      await expect(rows(page, lastName)).toContainText(day(5));
      // The eleventh task disappears while its page is open; the next refresh falls back to the first page.
      expect((await request.delete(`/api/v1/employees/${id}/onboarding-tasks/${last}`)).status()).toBe(204);
      const uiName = `Ui${lastName}`;
      await page.getByRole('button', { name: '+ Add employee' }).click();
      for (const [label, value] of [['First name', 'Synthetic'], ['Last name', uiName], ['Work email', `${uiName.toLowerCase()}@example.com`], ['Department', 'People'], ['Job title', 'Analyst']])
        await page.getByLabel(label, { exact: true }).fill(value);
      await page.getByRole('button', { name: 'Save employee' }).click();
      await expect(page.getByText('Employee added successfully.')).toBeVisible();
      const created = await (await request.get(`/api/v1/employees/directory?q=${uiName}`)).json();
      expect(created.items).toHaveLength(1); ids.push(created.items[0].id);
      await expect(rows(page, lastName)).toHaveCount(10); await expect(pages).toHaveCount(0);
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });

  test('reports a failed load, recovers on retry and denies unauthenticated access', async ({ page, request, playwright, baseURL }) => {
    const lastName = `Retry${tagFor(page)}`; const ids: number[] = [];
    try {
      await addTask(request, await addEmployee(request, ids, lastName), 'Order laptop', 'IT', 1);
      // The development build runs effects twice (React StrictMode), so fail every read until the retry.
      let failing = true;
      await page.route('**/api/v1/employees/onboarding-tasks/due?*', route => failing
        ? route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Tasks temporarily unavailable' }) })
        : route.continue());
      await page.goto('/');
      await expect(panel(page).getByRole('alert')).toContainText('Due onboarding tasks could not be loaded: Tasks temporarily unavailable');
      await expect(panel(page).getByRole('table')).toHaveCount(0);
      failing = false;
      await panel(page).getByRole('button', { name: 'Retry due onboarding tasks' }).click();
      await expect(rows(page, lastName)).toHaveCount(1); await expect(panel(page).getByRole('alert')).toHaveCount(0);
      const anonymous = await playwright.request.newContext({ baseURL });
      try { expect((await anonymous.get('/api/v1/employees/onboarding-tasks/due')).status()).toBe(401); }
      finally { await anonymous.dispose(); }
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });
});
