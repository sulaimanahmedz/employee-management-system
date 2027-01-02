import { test as anonymous } from '@playwright/test';
import { expect, test } from '../support/auth-fixture';
import { createProfileEmployee } from '../support/profile-fixtures';

test.describe('Employee equipment', () => {
  test('issues an item, records its return and frees the tag for another employee', async ({ page, request }) => {
    const width = page.viewportSize()!.width, tag = `LT-${width}`;
    const holder = await createProfileEmployee(request, `Equipment${width}`), next = await createProfileEmployee(request, `EquipmentNext${width}`);
    const open = (name: string) => page.getByRole('button', { name: `View profile for Synthetic ${name}`, exact: true }).click();
    const panel = page.getByRole('region', { name: 'Equipment', exact: true });
    try {
      await page.goto('/'); await open(holder.lastName);
      await expect(panel.getByText('No equipment recorded.')).toBeVisible();
      await panel.getByLabel('Equipment name').fill('Laptop'); await panel.getByLabel('Asset tag').fill('#bad');
      await panel.getByLabel('Issued on').fill('2026-12-01'); await panel.getByRole('button', { name: 'Issue item' }).click();
      await expect(panel.getByRole('alert')).toContainText('Please check the submitted details: assetTag');
      await expect(panel.getByLabel('Equipment name')).toHaveValue('Laptop');
      await panel.getByLabel('Asset tag').fill(tag); await panel.getByRole('button', { name: 'Issue item' }).click();
      await expect(panel.getByText('Equipment issued.')).toBeVisible(); await expect(panel.getByText('1 item to be returned')).toBeVisible();

      const again = { name: 'Laptop', assetTag: tag.toLowerCase(), issuedOn: '2026-12-21' };
      expect((await request.post(`/api/v1/employees/${next.id}/equipment`, { data: again })).status()).toBe(409);
      await panel.getByRole('button', { name: `Record return of Laptop ${tag}` }).click();
      await panel.getByLabel('Returned on').fill('2026-12-20'); await panel.getByRole('button', { name: 'Save return' }).click();
      await expect(panel.getByText('Return recorded.')).toBeVisible();
      await page.reload(); await open(holder.lastName);
      await expect(panel.getByRole('listitem')).toContainText('issued 2026-12-01, returned 2026-12-20');
      await expect(panel.getByText('0 items to be returned')).toBeVisible();
      expect((await request.post(`/api/v1/employees/${next.id}/equipment`, { data: again })).status()).toBe(201);

      const remove = panel.getByRole('button', { name: `Remove entry for Laptop ${tag}` });
      page.once('dialog', dialog => dialog.dismiss()); await remove.click(); await expect(panel.getByRole('listitem')).toHaveCount(1);
      page.once('dialog', dialog => dialog.accept()); await remove.click(); await expect(panel.getByText('No equipment recorded.')).toBeVisible();
    } finally {
      for (const { id } of [holder, next]) expect((await request.delete(`/api/v1/employees/${id}`)).status()).toBe(204);
    }
  });

  test('pages through long entries and steps back when the last page empties', async ({ page, request }) => {
    const width = page.viewportSize()!.width, employee = await createProfileEmployee(request, `EquipmentPages${width}`);
    try {
      for (let i = 0; i < 11; i++) expect((await request.post(`/api/v1/employees/${employee.id}/equipment`, { data: {
        name: 'N'.repeat(100), assetTag: `${width}-${i}-`.padEnd(50, 'T'), issuedOn: '2026-12-01' } })).status()).toBe(201);
      await page.goto('/'); await page.getByRole('button', { name: `View profile for Synthetic ${employee.lastName}` }).click();
      const panel = page.getByRole('region', { name: 'Equipment', exact: true });
      await expect(panel.getByText('11 items to be returned')).toBeVisible(); await expect(panel.getByRole('listitem')).toHaveCount(10);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      await panel.getByRole('button', { name: 'Next equipment' }).click(); await expect(panel.getByText('Page 2 of 2')).toBeVisible();
      await expect(panel.getByRole('listitem')).toContainText(`${width}-0-`);
      page.once('dialog', dialog => dialog.accept()); await panel.getByRole('button', { name: /^Remove entry/ }).click();
      await expect(panel.getByText('10 items to be returned')).toBeVisible(); await expect(panel.getByRole('navigation')).toHaveCount(0);
    } finally { expect((await request.delete(`/api/v1/employees/${employee.id}`)).status()).toBe(204); }
  });
});

anonymous('refuses equipment to administrators, managers, employees and signed-out visitors', async ({ browser, baseURL }) => {
  const url = '/api/v1/employees/1/equipment';
  for (const role of [null, 'admin', 'manager', 'employee']) {
    const context = await browser.newContext({ baseURL });
    try {
      if (role) {
        const token = await (await context.request.get('/api/v1/auth/csrf')).json();
        expect((await context.request.post('/api/v1/auth/login', { form: { username: `synthetic-${role}`, password: process.env.EMS_E2E_PASSWORD! },
          headers: { [token.headerName]: token.token } })).status()).toBe(204);
      }
      expect((await context.request.get(url)).status()).toBe(role ? 403 : 401);
    } finally { await context.close(); }
  }
});
