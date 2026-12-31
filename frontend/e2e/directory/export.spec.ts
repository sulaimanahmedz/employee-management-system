import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { expect, test } from '../support/auth-fixture';
import type { APIRequestContext, Page } from '@playwright/test';

const header = '\uFEFF"Employee ID","First name","Last name","Work email","Department","Job title","Status"';
const uniqueTag = (page: Page) => `${page.viewportSize()!.width}-${randomBytes(3).toString('hex')}`;
const exportButton = (page: Page) => page.getByRole('button', { name: 'Export to CSV' });

async function addEmployee(request: APIRequestContext, ids: number[], lastName: string, department: string, jobTitle: string, status = 'ACTIVE') {
  const response = await request.post('/api/v1/employees', { data: {
    firstName: 'Zoë', lastName, email: `${lastName.toLowerCase()}@example.com`, department, jobTitle, status,
  } });
  expect(response.status()).toBe(201);
  const { id } = await response.json();
  ids.push(id);
  return `"${id}","Zoë","${lastName}","${lastName.toLowerCase()}@example.com"`;
}

async function download(page: Page) {
  const [file] = await Promise.all([page.waitForEvent('download'), exportButton(page).click()]);
  expect(file.suggestedFilename()).toMatch(/^employee-directory-\d{4}-\d{2}-\d{2}\.csv$/);
  await expect(page.getByText(`Exported ${file.suggestedFilename()}.`)).toBeVisible();
  const lines = (await readFile(await file.path(), 'utf8')).split('\r\n');
  expect(lines.shift()).toBe(header);
  expect(lines.pop()).toBe('');
  return lines;
}

test.describe('Directory export', () => {
  test('downloads all pages of the applied filters in the applied order with safe cells', async ({ page, request }) => {
    const tag = uniqueTag(page);
    const department = `R&D, "Labs" ${tag}`;
    const cell = `"R&D, ""Labs"" ${tag}"`;
    const ids: number[] = [];
    try {
      const rows: string[] = [];
      for (let index = 10; index < 21; index++)
        rows.push(`${await addEmployee(request, ids, `Member${index}x${tag}`, department, 'Analyst')},${cell},"Analyst","ACTIVE"`);
      const formula = `${await addEmployee(request, ids, `Formula${tag}`, department, '=1+1', 'ON_LEAVE')},${cell},"'=1+1","ON_LEAVE"`;
      await addEmployee(request, ids, `Elsewhere${tag}`, `Other ${tag}`, 'Analyst');

      await page.goto('/');
      await page.getByRole('table', { name: 'Employees by department' }).getByRole('button', { name: department, exact: true }).click();
      await expect(page.getByText('Showing 1–10 of 12')).toBeVisible();
      expect(await download(page)).toEqual([...rows, formula]);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

      await page.getByLabel('Sort employees by').selectOption('name');
      await page.getByLabel('Sort direction').selectOption('desc');
      await page.getByLabel('Employee status').selectOption('ACTIVE');
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('Showing 1–10 of 11')).toBeVisible();
      await expect(page.getByText(/^Exported /)).toHaveCount(0);
      // An unapplied draft must not change the exported employees.
      await page.getByLabel('Search employees').fill('nothing-matches-this-search');
      expect(await download(page)).toEqual([...rows].reverse());
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('No employees match your filters')).toBeVisible();
      await expect(exportButton(page)).toBeDisabled();
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });

  test('recovers from a failed export, cancels one when a profile opens and rejects invalid or anonymous requests', async ({ page, request, playwright, baseURL }) => {
    const tag = uniqueTag(page);
    const ids: number[] = [];
    try {
      const row = await addEmployee(request, ids, `Only${tag}`, `Recovery ${tag}`, 'Analyst');
      await page.goto('/');
      await expect(exportButton(page)).toBeEnabled();
      await page.getByLabel('Search employees').fill(tag);
      await page.getByRole('button', { name: 'Apply filters' }).click();
      await expect(page.getByText('Showing 1–1 of 1')).toBeVisible();

      const path = '**/api/v1/employees/directory/export?*';
      await page.route(path, route => route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Export temporarily unavailable' }) }));
      await exportButton(page).click();
      await expect(page.getByRole('alert')).toContainText('Export temporarily unavailable');
      await page.unroute(path);
      expect(await download(page)).toEqual([`${row},"Recovery ${tag}","Analyst","ACTIVE"`]);

      let release!: () => void;
      const held = new Promise<void>(resolve => { release = resolve; });
      await page.route(path, async route => { await held; await route.continue().catch(() => {}); });
      let downloads = 0;
      page.on('download', () => { downloads++; });
      const cancelled = page.waitForEvent('requestfailed', failed => failed.url().includes('/directory/export'));
      await exportButton(page).click();
      await expect(page.getByRole('button', { name: 'Exporting…' })).toBeDisabled();
      await page.getByRole('button', { name: `View profile for Zoë Only${tag}`, exact: true }).click();
      await cancelled;
      release();
      await page.getByRole('button', { name: /Back to directory/ }).click();
      await expect(exportButton(page)).toBeEnabled();
      expect(downloads).toBe(0);

      const invalid = await request.get('/api/v1/employees/directory/export?sortBy=email');
      expect(invalid.status()).toBe(400);
      expect((await invalid.json()).detail).toBe('Unsupported directory sort field');
      const anonymous = await playwright.request.newContext({ baseURL });
      try { expect((await anonymous.get('/api/v1/employees/directory/export')).status()).toBe(401); }
      finally { await anonymous.dispose(); }
    } finally {
      for (const id of ids) await request.delete(`/api/v1/employees/${id}`);
    }
  });
});
