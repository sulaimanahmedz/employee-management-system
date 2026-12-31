import { randomBytes } from 'node:crypto';
import { expect, test } from '../support/auth-fixture';
import type { APIRequestContext, Page } from '@playwright/test';

/** Local calendar date the given number of days from today, matching what the browser shows. */
function day(offset: number) {
  const now = new Date(), date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
async function addEmployee(request: APIRequestContext, ids: number[], lastName: string) {
  const response = await request.post('/api/v1/employees', { data: { firstName: 'Synthetic', lastName,
    email: `${lastName.toLowerCase()}@example.com`, department: `Dept ${lastName}`, jobTitle: 'Analyst', status: 'ACTIVE' } });
  expect(response.status()).toBe(201);
  const id: number = (await response.json()).id; ids.push(id); return id;
}
async function addLeave(request: APIRequestContext, id: number, type: string, start: number, end: number) {
  const response = await request.post(`/api/v1/employees/${id}/leave-requests`, { data: { type, startOn: day(start), endOn: day(end) } });
  expect(response.status()).toBe(201);
}
const panel = (page: Page) => page.getByRole('region', { name: 'Upcoming leave' });
const rows = (page: Page, lastName: string) => panel(page).getByRole('row').filter({ hasText: `Dept ${lastName}` });
const tagFor = (page: Page) => `${page.viewportSize()!.width}${randomBytes(3).toString('hex')}`;

test.describe('Upcoming leave', () => {
  test('lists who is away or about to be, ignores directory filters and reflects a cancellation made from the opened profile', async ({ page, request }) => {
    const tag = tagFor(page), away = `Away${tag}`, later = `Later${tag}`, outside = `Outside${tag}`;
    const ids: number[] = [];
    try {
      const awayId = await addEmployee(request, ids, away), laterId = await addEmployee(request, ids, later), outsideId = await addEmployee(request, ids, outside);
      await addLeave(request, awayId, 'ANNUAL', -2, 0);
      await addLeave(request, laterId, 'UNPAID', 14, 20);
      await addLeave(request, outsideId, 'PERSONAL', -3, -1);
      await addLeave(request, outsideId, 'PERSONAL', 15, 16);
      await page.goto('/');
      await expect(rows(page, away).getByRole('cell')).toHaveText([`Dept ${away}`, 'Annual', `${day(-2)} to ${day(0)} (3 calendar days)`, 'Under way']);
      await expect(rows(page, later).getByRole('cell')).toHaveText([`Dept ${later}`, 'Unpaid', `${day(14)} to ${day(20)} (7 calendar days)`, 'Starts later']);
      await expect(rows(page, outside)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

      await page.getByLabel('Search employees').fill('nothing-matches-this-search');
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('No employees match your filters')).toBeVisible();
      await expect(rows(page, away)).toHaveCount(1);

      await panel(page).getByRole('button', { name: `Synthetic ${away}: open profile from upcoming leave` }).click();
      await expect(page.getByRole('heading', { level: 1, name: `Synthetic ${away}` })).toBeVisible();
      page.once('dialog', dialog => dialog.accept());
      await page.getByRole('button', { name: /^Cancel .*leave/i }).click();
      await expect(page.getByText('All pending leave:').locator('..')).toContainText('0 pending requests');
      await page.getByRole('button', { name: 'Back to directory' }).click();
      await expect(rows(page, later)).toHaveCount(1);
      await expect(rows(page, away)).toHaveCount(0);
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });

  test('pages through more than ten requests and returns from an emptied last page', async ({ page, request }) => {
    const lastName = `Paged${tagFor(page)}`; const ids: number[] = [];
    try {
      const id = await addEmployee(request, ids, lastName);
      for (let offset = 0; offset < 11; offset++) await addLeave(request, id, 'ANNUAL', offset, offset);
      await page.goto('/');
      const pages = panel(page).getByRole('group', { name: 'Upcoming leave pages' });
      await expect(pages).toContainText('Page 1 of 2'); await expect(rows(page, lastName)).toHaveCount(10);
      await pages.getByRole('button', { name: 'Next' }).click();
      await expect(pages).toContainText('Page 2 of 2'); await expect(rows(page, lastName)).toHaveCount(1);
      await expect(rows(page, lastName)).toContainText(`${day(10)} to ${day(10)} (1 calendar day)`);
      // The eleventh request disappears while its page is open; the next refresh falls back to the first page.
      const last = (await (await request.get(`/api/v1/employees/${id}/leave-requests`)).json()).items[0];
      expect((await request.put(`/api/v1/employees/${id}/leave-requests/${last.id}/cancellation`)).status()).toBe(200);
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
      await addLeave(request, await addEmployee(request, ids, lastName), 'PERSONAL', 1, 2);
      // The development build runs effects twice (React StrictMode), so fail every read until the retry.
      let failing = true;
      await page.route('**/api/v1/employees/leave-requests/upcoming?*', route => failing
        ? route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Leave temporarily unavailable' }) })
        : route.continue());
      await page.goto('/');
      await expect(panel(page).getByRole('alert')).toContainText('Upcoming leave could not be loaded: Leave temporarily unavailable');
      await expect(panel(page).getByRole('table')).toHaveCount(0);
      failing = false;
      await panel(page).getByRole('button', { name: 'Retry upcoming leave' }).click();
      await expect(rows(page, lastName)).toHaveCount(1); await expect(panel(page).getByRole('alert')).toHaveCount(0);
      const anonymous = await playwright.request.newContext({ baseURL });
      try { expect((await anonymous.get('/api/v1/employees/leave-requests/upcoming')).status()).toBe(401); }
      finally { await anonymous.dispose(); }
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });
});
