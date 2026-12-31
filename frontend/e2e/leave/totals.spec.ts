import { expect, test } from '../support/auth-fixture';
import { createProfileEmployee } from '../support/profile-fixtures';

test.describe('Pending leave totals', () => {
  test('summarize pending requests by type, ignore filters and refresh after record, edit, cancel and failures', async ({ page, request }) => {
    const width = page.viewportSize()!.width;
    const employee = await createProfileEmployee(request, `Totals${width}`);
    const path = `/api/v1/employees/${employee.id}/leave-requests`;
    try {
      // Synthetic existing request created through the real API before the profile is opened.
      expect((await request.post(path, { data: { type: 'UNPAID', startOn: '2027-02-27', endOn: '2027-03-02' } })).status()).toBe(201);
      await page.goto('/');
      await page.getByRole('button', { name: `View profile for Synthetic Totals${width}` }).click();
      const leave = page.getByRole('region', { name: 'Leave requests', exact: true });
      const totals = leave.getByRole('list', { name: 'Pending leave by type' });
      const line = (label: string) => totals.getByRole('listitem').filter({ hasText: label });
      await expect(line('Unpaid:')).toHaveText('Unpaid: 1 pending request, 4 calendar days');
      await expect(line('Annual:')).toHaveText('Annual: 0 pending requests, 0 calendar days');
      await expect(line('All pending leave:')).toHaveText('All pending leave: 1 pending request, 4 calendar days');

      await leave.getByLabel('Start date', { exact: true }).fill('2026-12-30');
      await leave.getByLabel('End date', { exact: true }).fill('2027-01-02');
      await leave.getByRole('button', { name: 'Record request', exact: true }).click();
      await expect(leave.getByText('Leave request recorded as pending.')).toBeVisible();
      await expect(line('Annual:')).toHaveText('Annual: 1 pending request, 4 calendar days');
      await expect(line('All pending leave:')).toHaveText('All pending leave: 2 pending requests, 8 calendar days');

      // List filters narrow the list only; totals remain employee-wide.
      await leave.getByRole('combobox', { name: 'Filter leave type', exact: true }).selectOption('PERSONAL');
      await leave.getByRole('button', { name: 'Apply leave filters', exact: true }).click();
      await expect(leave.getByText('No leave requests match the applied filters.')).toBeVisible();
      await expect(line('All pending leave:')).toHaveText('All pending leave: 2 pending requests, 8 calendar days');
      await leave.getByRole('button', { name: 'Clear leave filters', exact: true }).click();

      await leave.getByRole('button', { name: 'Edit leave request starting 2026-12-30', exact: true }).click();
      await leave.getByLabel('End date', { exact: true }).fill('2026-12-31');
      await leave.getByRole('button', { name: 'Save leave changes', exact: true }).click();
      await expect(leave.getByText('Leave request updated.')).toBeVisible();
      await expect(line('Annual:')).toHaveText('Annual: 1 pending request, 2 calendar days');

      page.once('dialog', dialog => dialog.accept());
      await leave.getByRole('button', { name: 'Cancel leave request starting 2027-02-27', exact: true }).click();
      await expect(leave.getByText('Leave request cancelled.')).toBeVisible();
      await expect(line('Unpaid:')).toHaveText('Unpaid: 0 pending requests, 0 calendar days');
      await expect(line('All pending leave:')).toHaveText('All pending leave: 1 pending request, 2 calendar days');
      const stored = await (await request.get(`${path}/summary`)).json();
      expect(stored).toMatchObject({ pendingRequests: 1, pendingCalendarDays: 2 });

      // A failed summary read shows an error without stale totals, and retry recovers from the real backend.
      await page.route('**/leave-requests/summary', route => route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Synthetic summary outage' }) }));
      page.once('dialog', dialog => dialog.accept());
      await leave.getByRole('button', { name: 'Cancel leave request starting 2026-12-30', exact: true }).click();
      await expect(leave.getByText('Leave request cancelled.')).toBeVisible();
      await expect(leave.getByRole('alert')).toContainText('Synthetic summary outage');
      await expect(totals).toHaveCount(0);
      await page.unroute('**/leave-requests/summary');
      await leave.getByRole('button', { name: 'Retry pending totals', exact: true }).click();
      await expect(line('All pending leave:')).toHaveText('All pending leave: 0 pending requests, 0 calendar days');
    } finally {
      expect((await request.delete(`/api/v1/employees/${employee.id}`)).status()).toBe(204);
    }
  });
});
