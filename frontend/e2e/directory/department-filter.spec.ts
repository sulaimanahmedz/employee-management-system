import { randomBytes } from 'node:crypto';
import { expect, test } from '../support/auth-fixture';
import type { APIRequestContext, Page } from '@playwright/test';

type Status = 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';

async function addEmployee(request: APIRequestContext, ids: number[], lastName: string, department: string, jobTitle: string, status: Status) {
  const response = await request.post('/api/v1/employees', { data: {
    firstName: 'Synthetic', lastName, email: `${lastName.toLowerCase()}@example.com`, department, jobTitle, status,
  } });
  expect(response.status()).toBe(201);
  ids.push((await response.json()).id);
}

const uniqueTag = (page: Page) => `${page.viewportSize()!.width}-${randomBytes(3).toString('hex')}`;
const departmentButton = (page: Page, department: string) =>
  page.getByRole('table', { name: 'Employees by department' }).getByRole('button', { name: department, exact: true });
const profile = (page: Page, lastName: string) => page.getByRole('button', { name: `View profile for Synthetic ${lastName}`, exact: true });

test.describe('Directory department filter', () => {
  test('lists exactly one department, narrows it, survives a profile visit and returns to all departments', async ({ page, request }) => {
    const tag = uniqueTag(page);
    const department = `R&D + 100% ${tag}`;
    const ids: number[] = [];
    try {
      for (let index = 0; index < 11; index++)
        await addEmployee(request, ids, `Member${index}x${tag}`, department, 'Analyst', index === 10 ? 'INACTIVE' : 'ACTIVE');
      await addEmployee(request, ids, `Variant${tag}`, department.toLowerCase(), 'Analyst', 'ACTIVE');
      await addEmployee(request, ids, `Longer${tag}`, `${department} West`, 'Analyst', 'ACTIVE');
      await addEmployee(request, ids, `Title${tag}`, `Other ${tag}`, department, 'ACTIVE');

      await page.goto('/');
      await page.getByLabel('Search employees').fill('nothing-matches-this-search');
      await page.getByLabel('Employee status').selectOption('ON_LEAVE');
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('No employees match your filters')).toBeVisible();

      // From the bottom of the page, loading rows must not push the focused heading out of view.
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await departmentButton(page, department).click();
      await expect(page.getByText('Showing 1–10 of 11')).toBeVisible();
      const heading = page.getByRole('heading', { name: 'Employee directory' });
      await expect(heading).toBeFocused();
      await expect(heading).toBeInViewport();
      await expect(page.getByLabel('Search employees')).toHaveValue('');
      await expect(page.getByLabel('Employee status')).toHaveValue('');
      await expect(page.getByText(`Department: ${department} ·`)).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
      await page.getByRole('group', { name: 'Directory pages' }).getByRole('button', { name: 'Next' }).click();
      await expect(page.getByText('Showing 11–11 of 11')).toBeVisible();
      await expect(profile(page, `Member10x${tag}`)).toBeVisible();

      await page.getByLabel('Employee status').selectOption('INACTIVE');
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('Showing 1–1 of 1')).toBeVisible();
      await profile(page, `Member10x${tag}`).click();
      await page.getByRole('button', { name: /Back to directory/ }).click();
      await expect(page.getByText('Showing 1–1 of 1')).toBeVisible();
      await expect(page.getByText(`Department: ${department} ·`)).toBeVisible();

      await page.getByLabel('Employee status').selectOption('');
      await page.getByLabel('Search employees').fill(tag);
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('Showing 1–10 of 11')).toBeVisible();
      await page.getByRole('button', { name: 'Show all departments' }).click();
      await expect(page.getByText('Showing 1–10 of 14')).toBeVisible();
      await expect(heading).toBeFocused();
      await expect(page.getByRole('button', { name: 'Show all departments' })).toHaveCount(0);

      await departmentButton(page, department.toLowerCase()).click();
      await expect(page.getByText('Showing 1–1 of 1')).toBeVisible();
      await expect(profile(page, `Variant${tag}`)).toBeVisible();
      await page.getByRole('button', { name: 'Clear filters' }).click();
      await expect(page.getByText('Department: All departments')).toBeVisible();
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });

  test('keeps the department through a failed read, handles an emptied department and rejects invalid or anonymous requests', async ({ page, request, playwright, baseURL }) => {
    const tag = uniqueTag(page);
    const department = `Emptying ${tag}`;
    const ids: number[] = [];
    try {
      await addEmployee(request, ids, `Only${tag}`, department, 'Analyst', 'ACTIVE');
      await page.goto('/');
      await expect(departmentButton(page, department)).toBeVisible();
      let failing = true;
      await page.route(url => url.pathname === '/api/v1/employees/directory' && url.searchParams.get('department') === department, route => failing
        ? route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Directory temporarily unavailable' }) })
        : route.continue());
      await departmentButton(page, department).click();
      await expect(page.getByRole('alert')).toContainText('Directory temporarily unavailable');
      failing = false;
      await page.getByRole('button', { name: 'Retry directory' }).click();
      await expect(profile(page, `Only${tag}`)).toBeVisible();

      expect((await request.delete(`/api/v1/employees/${ids[0]}`)).status()).toBe(204); ids.shift();
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('0 results')).toBeVisible();

      const overlong = await request.get(`/api/v1/employees/directory?department=${'x'.repeat(101)}`);
      expect(overlong.status()).toBe(400);
      expect((await overlong.json()).detail).toBe('Department must be at most 100 characters');
      const anonymous = await playwright.request.newContext({ baseURL });
      try { expect((await anonymous.get(`/api/v1/employees/directory?department=${encodeURIComponent(department)}`)).status()).toBe(401); }
      finally { await anonymous.dispose(); }
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });
});
