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
async function addDocument(request: APIRequestContext, id: number, name: string, category: string, offset: number | null) {
  const response = await request.post(`/api/v1/employees/${id}/documents`, { data: { name, category, expiresOn: offset === null ? null : day(offset) } });
  expect(response.status()).toBe(201);
  return (await response.json()).id as number;
}
const panel = (page: Page) => page.getByRole('region', { name: 'Expiring documents' });
const rows = (page: Page, lastName: string) => panel(page).getByRole('row').filter({ hasText: `Dept ${lastName}` });
const tagFor = (page: Page) => `${page.viewportSize()!.width}${randomBytes(3).toString('hex')}`;

test.describe('Expiring documents', () => {
  test('lists expired and due records, ignores directory filters and drops a record renewed from the opened profile', async ({ page, request }) => {
    const tag = tagFor(page), expired = `Expired${tag}`, due = `Due${tag}`, outside = `Outside${tag}`, former = `Former${tag}`;
    const ids: number[] = [];
    try {
      await addDocument(request, await addEmployee(request, ids, expired), 'Work permit', 'CERTIFICATE', -1);
      const dueId = await addEmployee(request, ids, due, 'ON_LEAVE');
      await addDocument(request, dueId, 'Fixed-term contract', 'CONTRACT', 0);
      await addDocument(request, dueId, 'Driving licence', 'OTHER', 30);
      const outsideId = await addEmployee(request, ids, outside);
      await addDocument(request, outsideId, 'Later certificate', 'CERTIFICATE', 31);
      await addDocument(request, outsideId, 'Undated handbook', 'OTHER', null);
      await addDocument(request, await addEmployee(request, ids, former, 'INACTIVE'), 'Old permit', 'CERTIFICATE', -1);
      await page.goto('/');
      await expect(rows(page, expired).getByRole('cell')).toHaveText([`Dept ${expired}`, 'Work permit', 'Certificate', day(-1), 'Expired']);
      await expect(rows(page, due)).toHaveCount(2);
      await expect(rows(page, due).nth(0).getByRole('cell')).toHaveText([`Dept ${due}`, 'Fixed-term contract', 'Contract', day(0), 'Due soon']);
      await expect(rows(page, due).nth(1).getByRole('cell')).toHaveText([`Dept ${due}`, 'Driving licence', 'Other', day(30), 'Due soon']);
      await expect(rows(page, outside)).toHaveCount(0); await expect(rows(page, former)).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

      await page.getByLabel('Search employees').fill('nothing-matches-this-search');
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('No employees match your filters')).toBeVisible();
      await expect(rows(page, expired)).toHaveCount(1);

      await panel(page).getByRole('button', { name: `Synthetic ${expired}: open profile from expiring documents` }).click();
      await expect(page.getByRole('heading', { level: 1, name: `Synthetic ${expired}` })).toBeVisible();
      const register = page.getByRole('region', { name: 'Document register' });
      await register.getByRole('button', { name: 'Edit Work permit', exact: true }).click();
      await register.getByLabel('Expiry date (optional)', { exact: true }).fill(day(365));
      await register.getByRole('button', { name: 'Save metadata changes', exact: true }).click();
      await expect(register.getByText('Document metadata updated.')).toBeVisible();
      await page.getByRole('button', { name: 'Back to directory' }).click();
      await expect(rows(page, due)).toHaveCount(2);
      await expect(rows(page, expired)).toHaveCount(0);
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });

  test('pages through more than ten records and returns from an emptied last page', async ({ page, request }) => {
    const lastName = `Paged${tagFor(page)}`; const ids: number[] = [];
    try {
      const id = await addEmployee(request, ids, lastName); let last = 0;
      for (let offset = 0; offset < 11; offset++) last = await addDocument(request, id, `Permit ${offset}`, 'CERTIFICATE', offset);
      await page.goto('/');
      const pages = panel(page).getByRole('group', { name: 'Expiring documents pages' });
      await expect(pages).toContainText('Page 1 of 2'); await expect(rows(page, lastName)).toHaveCount(10);
      await pages.getByRole('button', { name: 'Next' }).click();
      await expect(pages).toContainText('Page 2 of 2'); await expect(rows(page, lastName)).toHaveCount(1);
      await expect(rows(page, lastName)).toContainText(day(10));
      // The eleventh record disappears while its page is open; the next refresh falls back to the first page.
      expect((await request.delete(`/api/v1/employees/${id}/documents/${last}`)).status()).toBe(204);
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
      await addDocument(request, await addEmployee(request, ids, lastName), 'Work permit', 'CERTIFICATE', 1);
      // The development build runs effects twice (React StrictMode), so fail every read until the retry.
      let failing = true;
      await page.route('**/api/v1/employees/documents/expiring?*', route => failing
        ? route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Documents temporarily unavailable' }) })
        : route.continue());
      await page.goto('/');
      await expect(panel(page).getByRole('alert')).toContainText('Expiring documents could not be loaded: Documents temporarily unavailable');
      await expect(panel(page).getByRole('table')).toHaveCount(0);
      failing = false;
      await panel(page).getByRole('button', { name: 'Retry expiring documents' }).click();
      await expect(rows(page, lastName)).toHaveCount(1); await expect(panel(page).getByRole('alert')).toHaveCount(0);
      const anonymous = await playwright.request.newContext({ baseURL });
      try { expect((await anonymous.get('/api/v1/employees/documents/expiring')).status()).toBe(401); }
      finally { await anonymous.dispose(); }
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });
});
