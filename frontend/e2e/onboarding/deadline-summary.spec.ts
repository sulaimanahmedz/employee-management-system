import { expect, test } from '../support/auth-fixture';
import { createProfileEmployee } from '../support/profile-fixtures';

test.describe('Onboarding deadline summary', () => {
  test('counts overdue, due-soon, later, undated and completed tasks, ignores filters and refreshes after changes and failures', async ({ page, request }) => {
    const width = page.viewportSize()!.width;
    const employee = await createProfileEmployee(request, `Deadlines${width}`);
    const path = `/api/v1/employees/${employee.id}/onboarding-tasks`;
    // The browser's local calendar date is the reference; synthetic due dates are relative to it (same machine/zone).
    const today = new Date();
    const day = (offset: number) => {
      const value = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
      return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
    };
    try {
      for (const [title, dueOn] of [['Overdue laptop', day(-1)], ['Badge due today', day(0)], ['Payroll at window end', day(7)],
        ['Training after window', day(8)], ['Undated buddy intro', null]] as const)
        expect((await request.post(path, { data: { title, owner: 'People team', dueOn } })).status()).toBe(201);
      const done = await (await request.post(path, { data: { title: 'Signed contract', owner: 'HR', dueOn: day(-3) } })).json();
      expect((await request.put(`${path}/${done.id}/completion`, { data: { completed: true } })).status()).toBe(200);
      await page.goto('/');
      await page.getByRole('button', { name: `View profile for Synthetic Deadlines${width}` }).click();
      const section = page.getByRole('region', { name: 'Onboarding checklist', exact: true });
      const summary = section.getByRole('list', { name: 'Onboarding tasks by deadline' });
      const line = (label: string) => summary.getByRole('listitem').filter({ hasText: label });
      const expectCounts = async (overdue: string, dueSoon: string, later: string, undated: string, open: string, completed: string, all: string) => {
        await expect(line('Overdue:')).toHaveText(`Overdue: ${overdue}`);
        await expect(line('Due within 7 days:')).toHaveText(`Due within 7 days: ${dueSoon}`);
        await expect(line('Due later:')).toHaveText(`Due later: ${later}`);
        await expect(line('Open without due date:')).toHaveText(`Open without due date: ${undated}`);
        await expect(line('All open:')).toHaveText(`All open: ${open}`);
        await expect(line('Completed:')).toHaveText(`Completed: ${completed}`);
        await expect(line('All onboarding tasks:')).toHaveText(`All onboarding tasks: ${all}`);
      };
      await expectCounts('1 task', '2 tasks', '1 task', '1 task', '5 tasks', '1 task', '6 tasks');
      await expect(section.locator('p', { hasText: 'regardless of the filters below' })).toContainText(
        `as of ${day(0)}, regardless of the filters below. Only open tasks are grouped by deadline; due soon means due from that date through ${day(7)}.`);
      await expect(section.getByText('1 task overdue. Complete them or update their due dates.')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);

      // Checklist filters narrow the list only; the deadline summary stays employee-wide.
      await section.getByRole('combobox', { name: 'Show onboarding tasks', exact: true }).selectOption('true');
      await section.getByLabel('Search task title or owner', { exact: true }).fill('nothing matches');
      await section.getByRole('button', { name: 'Search tasks', exact: true }).click();
      await expect(section.getByText('No tasks match these filters.')).toBeVisible();
      await expectCounts('1 task', '2 tasks', '1 task', '1 task', '5 tasks', '1 task', '6 tasks');
      await section.getByRole('button', { name: 'Clear task search', exact: true }).click();
      await section.getByRole('combobox', { name: 'Show onboarding tasks', exact: true }).selectOption('');
      await expect(section.getByText('Overdue laptop', { exact: true })).toBeVisible();

      await section.getByLabel('Task title', { exact: true }).fill('Late equipment return');
      await section.getByLabel('Owner label', { exact: true }).fill('IT');
      await section.getByLabel('Due date (optional)', { exact: true }).fill(day(-10));
      await section.getByRole('button', { name: 'Add task', exact: true }).click();
      await expect(section.getByText('Task added.')).toBeVisible();
      await expectCounts('2 tasks', '2 tasks', '1 task', '1 task', '6 tasks', '1 task', '7 tasks');

      await section.getByRole('button', { name: 'Complete Overdue laptop', exact: true }).click();
      await expect(section.getByText('Task updated.')).toBeVisible();
      await expectCounts('1 task', '2 tasks', '1 task', '1 task', '5 tasks', '2 tasks', '7 tasks');

      await section.getByRole('button', { name: 'Edit task Training after window', exact: true }).click();
      await section.getByLabel('Due date (optional)', { exact: true }).fill(day(3));
      await section.getByRole('button', { name: 'Save task changes', exact: true }).click();
      await expect(section.getByText('Task details updated.')).toBeVisible();
      await expectCounts('1 task', '3 tasks', '0 tasks', '1 task', '5 tasks', '2 tasks', '7 tasks');

      page.once('dialog', dialog => dialog.accept());
      await section.getByRole('button', { name: 'Remove task Late equipment return', exact: true }).click();
      await expect(section.getByText('Task removed.')).toBeVisible();
      await expectCounts('0 tasks', '3 tasks', '0 tasks', '1 task', '4 tasks', '2 tasks', '6 tasks');
      await expect(section.getByText(/overdue\. Complete/)).toHaveCount(0);
      expect(await (await request.get(`${path}/summary?asOf=${day(0)}`)).json())
        .toEqual({ asOf: day(0), dueBy: day(7), overdue: 0, dueSoon: 3, later: 0, noDueDate: 1, open: 4, completed: 2, total: 6 });

      // A failed summary read hides stale counts; retry recovers from the real backend.
      await page.route('**/onboarding-tasks/summary?*', route => route.fulfill({ status: 503, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'Synthetic deadline outage' }) }));
      await section.getByRole('button', { name: 'Reopen Overdue laptop', exact: true }).click();
      await expect(section.getByText('Task updated.')).toBeVisible();
      await expect(section.getByRole('alert')).toContainText('Synthetic deadline outage');
      await expect(summary).toHaveCount(0);
      await page.unroute('**/onboarding-tasks/summary?*');
      await section.getByRole('button', { name: 'Retry onboarding deadlines', exact: true }).click();
      await expectCounts('1 task', '3 tasks', '0 tasks', '1 task', '5 tasks', '1 task', '6 tasks');
      await expect(section.getByText('1 task overdue. Complete them or update their due dates.')).toBeVisible();
    } finally {
      expect((await request.delete(`/api/v1/employees/${employee.id}`)).status()).toBe(204);
    }
  });
});
