import { test as anonymous } from '@playwright/test';
import { expect, test } from '../support/auth-fixture';
import { createProfileEmployee } from '../support/profile-fixtures';

test.describe('Employee emergency contacts', () => {
  test('records, corrects and removes contacts that persist across a reload', async ({ page, request }) => {
    const suffix = `Emergency${page.viewportSize()!.width}`;
    const employee = await createProfileEmployee(request, suffix);
    const path = `/api/v1/employees/${employee.id}/emergency-contacts`;
    const open = () => page.getByRole('button', { name: `View profile for Synthetic ${suffix}` }).click();
    try {
      await page.goto('/'); await open();
      const panel = page.getByRole('region', { name: 'Emergency contacts', exact: true });
      await expect(panel.getByText('No emergency contacts recorded.')).toBeVisible();
      await panel.getByLabel('Contact name').fill('Alex Example'); await panel.getByLabel('Relationship').fill('Sibling');
      await panel.getByLabel('Contact phone').fill('not a number'); await panel.getByRole('button', { name: 'Add contact' }).click();
      await expect(panel.getByRole('alert')).toContainText('Please check the submitted details: phone');
      await expect(panel.getByLabel('Contact name')).toHaveValue('Alex Example');
      await panel.getByLabel('Contact phone').fill('+1 (555) 010-0199'); await panel.getByRole('button', { name: 'Add contact' }).click();
      await expect(panel.getByText('Emergency contact added.')).toBeVisible();
      await expect(panel.getByRole('link', { name: '+1 (555) 010-0199' })).toHaveAttribute('href', 'tel:+15550100199');

      await panel.getByRole('button', { name: 'Edit emergency contact Alex Example' }).click();
      await panel.getByLabel('Relationship').fill('Partner'); await panel.getByRole('button', { name: 'Save emergency contact' }).click();
      await expect(panel.getByText('Emergency contact updated.')).toBeVisible();
      await page.reload(); await open();
      await expect(panel.getByRole('listitem')).toContainText('Partner');
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();

      page.once('dialog', dialog => dialog.dismiss()); await panel.getByRole('button', { name: 'Remove emergency contact Alex Example' }).click();
      await expect(panel.getByRole('listitem')).toHaveCount(1);
      page.once('dialog', dialog => dialog.accept()); await panel.getByRole('button', { name: 'Remove emergency contact Alex Example' }).click();
      await expect(panel.getByText('No emergency contacts recorded.')).toBeVisible();
      expect(await (await request.get(path)).json()).toEqual({ items: [], limit: 5 });
    } finally { expect((await request.delete(`/api/v1/employees/${employee.id}`)).status()).toBe(204); }
  });

  test('stops at five contacts, wraps long details and frees a place after removal', async ({ page, request }) => {
    const suffix = `EmergencyLimit${page.viewportSize()!.width}`;
    const employee = await createProfileEmployee(request, suffix);
    const path = `/api/v1/employees/${employee.id}/emergency-contacts`;
    try {
      const names = ['N'.repeat(150), 'Second', 'Third', 'Fourth', 'Fifth'];
      for (const name of names) expect((await request.post(path, { data: { name, relationship: 'R'.repeat(50), phone: '555 0100' } })).status()).toBe(201);
      expect((await request.post(path, { data: { name: 'Sixth', relationship: 'Friend', phone: '555 0100' } })).status()).toBe(409);
      await page.goto('/'); await page.getByRole('button', { name: `View profile for Synthetic ${suffix}` }).click();
      const panel = page.getByRole('region', { name: 'Emergency contacts', exact: true });
      await expect(panel.getByRole('listitem').locator('strong')).toHaveText(names);
      await expect(panel.getByText('The limit of 5 emergency contacts is reached.')).toBeVisible();
      await expect(panel.getByRole('form')).toHaveCount(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
      page.once('dialog', dialog => dialog.accept()); await panel.getByRole('button', { name: 'Remove emergency contact Second' }).click();
      await expect(panel.getByRole('form', { name: 'Add emergency contact' })).toBeVisible();
    } finally { expect((await request.delete(`/api/v1/employees/${employee.id}`)).status()).toBe(204); }
  });
});

anonymous('refuses emergency contacts to managers and signed-out visitors', async ({ page }) => {
  const url = '/api/v1/employees/1/emergency-contacts';
  await page.goto('/');
  expect((await page.context().request.get(url)).status()).toBe(401);
  await page.getByLabel('Login', { exact: true }).fill('synthetic-manager');
  await page.getByLabel('Password', { exact: true }).fill(process.env.EMS_E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Access denied' })).toBeVisible();
  const response = await page.context().request.get(url);
  expect(response.status()).toBe(403); expect(await response.text()).toBe('');
});
