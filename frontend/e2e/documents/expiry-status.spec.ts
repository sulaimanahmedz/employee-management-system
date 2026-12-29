import { expect, test } from '../support/auth-fixture';
import { createProfileEmployee } from '../support/profile-fixtures';

test.describe('Document expiry status', () => {
  test('counts expired, due-soon, later and undated records, ignores filters and refreshes after changes and failures', async ({ page, request }) => {
    const width = page.viewportSize()!.width;
    const employee = await createProfileEmployee(request, `Expiry${width}`);
    const path = `/api/v1/employees/${employee.id}/documents`;
    // The browser's local calendar date is the reference; synthetic expiry dates are relative to it (same machine/zone).
    const today = new Date();
    const day = (offset: number) => {
      const value = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    };
    try {
      for (const [name, expiresOn] of [['Expired visa', day(-1)], ['Permit due today', day(0)], ['Licence due at window end', day(30)],
        ['Contract after window', day(31)], ['Undated handbook', null]] as const)
        expect((await request.post(path, { data: { name, category: 'CONTRACT', expiresOn } })).status()).toBe(201);
      await page.goto('/');
      await page.getByRole('button', { name: `View profile for Synthetic Expiry${width}` }).click();
      const section = page.getByRole('region', { name: 'Document register' });
      const status = section.getByRole('list', { name: 'Documents by expiry status' });
      const line = (label: string) => status.getByRole('listitem').filter({ hasText: label });
      const expectCounts = async (expired: string, dueSoon: string, later: string, undated: string, all: string) => {
        await expect(line('Expired:')).toHaveText(`Expired: ${expired}`);
        await expect(line('Due within 30 days:')).toHaveText(`Due within 30 days: ${dueSoon}`);
        await expect(line('Expiring later:')).toHaveText(`Expiring later: ${later}`);
        await expect(line('No expiry date:')).toHaveText(`No expiry date: ${undated}`);
        await expect(line('All documents:')).toHaveText(`All documents: ${all}`);
      };
      await expectCounts('1 record', '2 records', '1 record', '1 record', '5 records');
      await expect(section.locator('p', { hasText: 'regardless of the filters below' })).toContainText(`as of ${day(0)}, regardless of the filters below. Due soon means expiring from that date through ${day(30)}.`);
      await expect(section.getByText('1 record expired. Review and update or remove outdated metadata.')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

      // Register filters narrow the list only; the status stays employee-wide.
      await section.getByRole('combobox', { name: 'Document category', exact: true }).selectOption('CERTIFICATE');
      await section.getByRole('button', { name: 'Apply document filters', exact: true }).click();
      await expect(section.getByText('No document metadata matches these filters.')).toBeVisible();
      await expectCounts('1 record', '2 records', '1 record', '1 record', '5 records');
      await section.getByRole('button', { name: 'Clear document filters', exact: true }).click();
      // The add form is locked while the register reloads; wait for the unfiltered list before typing.
      await expect(section.getByText('Expired visa', { exact: true })).toBeVisible();

      await section.getByLabel('Document name', { exact: true }).fill('Lapsed certificate');
      await section.getByLabel('Expiry date (optional)', { exact: true }).fill(day(-400));
      await section.getByRole('button', { name: 'Add metadata', exact: true }).click();
      await expect(section.getByText('Document metadata added.')).toBeVisible();
      await expectCounts('2 records', '2 records', '1 record', '1 record', '6 records');

      await section.getByRole('button', { name: 'Edit Contract after window', exact: true }).click();
      await section.getByLabel('Expiry date (optional)', { exact: true }).fill(day(5));
      await section.getByRole('button', { name: 'Save metadata changes', exact: true }).click();
      await expect(section.getByText('Document metadata updated.')).toBeVisible();
      await expectCounts('2 records', '3 records', '0 records', '1 record', '6 records');

      page.once('dialog', dialog => dialog.accept());
      await section.getByRole('button', { name: 'Remove Expired visa', exact: true }).click();
      await expect(section.getByText('Document metadata removed.')).toBeVisible();
      await expectCounts('1 record', '3 records', '0 records', '1 record', '5 records');
      expect(await (await request.get(`${path}/summary?asOf=${day(0)}`)).json())
        .toEqual({ asOf: day(0), dueBy: day(30), expired: 1, dueSoon: 3, later: 0, noExpiryDate: 1, total: 5 });

      // A failed status read hides stale counts; retry recovers from the real backend.
      await page.route('**/documents/summary?*', route => route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Synthetic expiry outage' }) }));
      page.once('dialog', dialog => dialog.accept());
      await section.getByRole('button', { name: 'Remove Lapsed certificate', exact: true }).click();
      await expect(section.getByText('Document metadata removed.')).toBeVisible();
      await expect(section.getByRole('alert')).toContainText('Synthetic expiry outage');
      await expect(status).toHaveCount(0);
      await page.unroute('**/documents/summary?*');
      await section.getByRole('button', { name: 'Retry expiry status', exact: true }).click();
      await expectCounts('0 records', '3 records', '0 records', '1 record', '4 records');
      await expect(section.getByText(/expired\. Review/)).toHaveCount(0);
    } finally {
      expect((await request.delete(`/api/v1/employees/${employee.id}`)).status()).toBe(204);
    }
  });
});
