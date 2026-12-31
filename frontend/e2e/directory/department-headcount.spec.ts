import { randomBytes } from 'node:crypto';
import { expect, test } from '../support/auth-fixture';
import type { APIRequestContext, Page } from '@playwright/test';

type Status = 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';

async function addEmployee(request: APIRequestContext, ids: number[], tag: string, department: string, status: Status) {
  const response = await request.post('/api/v1/employees', { data: {
    firstName: 'Synthetic', lastName: `Headcount${tag}${ids.length}`, email: `headcount-${tag}-${ids.length}@example.com`,
    department, jobTitle: 'Analyst', status,
  } });
  expect(response.status()).toBe(201);
  ids.push((await response.json()).id);
}

function headcountRow(page: Page, department: string) {
  const table = page.getByRole('table', { name: 'Employees by department' });
  return table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: department, exact: true }) });
}

async function expectRow(page: Page, department: string, counts: [number, number, number, number]) {
  await expect(headcountRow(page, department).getByRole('cell')).toHaveText(counts.map(String));
}

test.describe('Department headcount', () => {
  test('counts every employee per stored department by status, ignores directory filters and refreshes after adding an employee', async ({ page, request }) => {
    const tag = `${page.viewportSize()!.width}-${randomBytes(3).toString('hex')}`;
    const department = `Headcount QA ${tag}`, variant = `headcount qa ${tag}`;
    const ids: number[] = [];
    try {
      for (const status of ['ACTIVE', 'ON_LEAVE', 'INACTIVE'] as const) await addEmployee(request, ids, tag, department, status);
      await addEmployee(request, ids, tag, variant, 'ACTIVE');
      await page.goto('/');
      const section = page.getByRole('region', { name: 'Department headcount' });
      await expect(section.getByText(/regardless of the directory filters below/)).toBeVisible();
      await expectRow(page, department, [3, 1, 1, 1]);
      await expectRow(page, variant, [1, 1, 0, 0]);
      await expect(headcountRow(page, department).getByRole('cell').first()).toHaveAccessibleName(`${department} total: 3 employees`);
      await expect(headcountRow(page, variant).getByRole('cell').nth(2)).toHaveAccessibleName(`${variant} on leave: 0 employees`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

      // Directory search/status filters narrow the list only; the headcount stays organization-wide.
      await page.getByLabel('Search employees').fill('nothing-matches-this-search');
      await page.getByLabel('Employee status').selectOption('INACTIVE');
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('No employees match your filters')).toBeVisible();
      await expectRow(page, department, [3, 1, 1, 1]);
      await page.getByRole('button', { name: 'Clear filters' }).click();

      await page.getByRole('button', { name: '+ Add employee' }).click();
      await page.getByLabel('First name', { exact: true }).fill('Synthetic');
      await page.getByLabel('Last name', { exact: true }).fill(`HeadcountUi${tag}`);
      await page.getByLabel('Work email', { exact: true }).fill(`headcount-ui-${tag}@example.com`);
      await page.getByLabel('Department', { exact: true }).fill(department);
      await page.getByLabel('Job title', { exact: true }).fill('Coordinator');
      await page.getByRole('button', { name: 'Save employee' }).click();
      await expect(page.getByText('Employee added successfully.')).toBeVisible();
      await expectRow(page, department, [4, 2, 1, 1]);
      const created = await (await request.get(`/api/v1/employees/directory?q=${encodeURIComponent(`headcount-ui-${tag}`)}`)).json();
      expect(created.items).toHaveLength(1); ids.push(created.items[0].id);

      // Returning from a profile shows current counts after another change.
      expect((await request.delete(`/api/v1/employees/${ids[0]}`)).status()).toBe(204); ids.shift();
      await page.getByLabel('Search employees').fill(`Headcount${tag}1`);
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await page.getByRole('button', { name: `View profile for Synthetic Headcount${tag}1` }).click();
      await page.getByRole('button', { name: /Back to directory/ }).click();
      await expectRow(page, department, [3, 1, 1, 1]);
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });

  test('reports a failed load without stale rows, recovers on retry and denies unauthenticated access', async ({ page, request, playwright, baseURL }) => {
    const tag = `${page.viewportSize()!.width}-${randomBytes(3).toString('hex')}`;
    const department = `Retry QA ${tag}`;
    const ids: number[] = [];
    try {
      await addEmployee(request, ids, tag, department, 'ON_LEAVE');
      // The development build runs effects twice (React StrictMode), so fail every read until the retry.
      let failing = true;
      await page.route('**/api/v1/employees/departments', route => failing
        ? route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Headcount temporarily unavailable' }) })
        : route.continue());
      await page.goto('/');
      const section = page.getByRole('region', { name: 'Department headcount' });
      await expect(section.getByRole('alert')).toContainText('Department headcount could not be loaded: Headcount temporarily unavailable');
      await expect(section.getByRole('table')).toHaveCount(0);
      failing = false;
      await section.getByRole('button', { name: 'Retry department headcount' }).click();
      await expectRow(page, department, [1, 0, 1, 0]);
      await expect(section.getByRole('alert')).toHaveCount(0);

      const anonymous = await playwright.request.newContext({ baseURL });
      try { expect((await anonymous.get('/api/v1/employees/departments')).status()).toBe(401); }
      finally { await anonymous.dispose(); }
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });
});
