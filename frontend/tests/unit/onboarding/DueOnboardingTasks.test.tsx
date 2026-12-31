import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DueOnboardingTasks from '../../../src/features/employees/DueOnboardingTasks';
import { getDueOnboardingTasks } from '../../../src/features/employees/api';
import { localDate } from '../../../src/features/employees/DocumentExpirySummary';
import type { DueOnboardingTasksPage } from '../../../src/features/employees/types';
vi.mock('../../../src/features/employees/api', () => ({ getDueOnboardingTasks: vi.fn() }));
const call = vi.mocked(getDueOnboardingTasks);
const item = { taskId: 1, employeeId: 11, firstName: 'Synthetic', lastName: 'One', department: 'Finance', title: 'Order laptop', owner: 'IT',
  dueOn: '2026-12-23', overdue: true };
const dueTasks = (over: Partial<DueOnboardingTasksPage> = {}): DueOnboardingTasksPage =>
  ({ asOf: '2026-12-24', dueBy: '2026-12-31', items: [item], page: 0, totalPages: 1, totalElements: 1, ...over });
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (reason: unknown) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
const view = (refreshKey = 0, disabled = false, onSelect: (id: number) => void = () => {}) =>
  <DueOnboardingTasks refreshKey={refreshKey} disabled={disabled} onSelect={onSelect} />;
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const cells = () => screen.getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell').map(cell => cell.textContent));
beforeEach(() => call.mockReset());
afterEach(cleanup);

it('shows loading, then each task with employee, owner, due date and status for the local date', async () => {
  const load = deferred<DueOnboardingTasksPage>(); call.mockReturnValueOnce(load.promise); render(view());
  expect(screen.getByRole('status').textContent).toBe('Loading due onboarding tasks…');
  expect(call).toHaveBeenCalledWith(localDate(new Date()), 0, expect.any(AbortSignal));
  await act(async () => load.resolve(dueTasks({ totalElements: 3, items: [item,
    { ...item, taskId: 2, dueOn: '2026-12-24', overdue: false },
    { ...item, taskId: 3, title: 'Security training', owner: 'People team', dueOn: '2026-12-31', overdue: false }] })));
  expect(cells()).toEqual([
    ['Finance', 'Order laptop', 'IT', '2026-12-23', 'Overdue'],
    ['Finance', 'Order laptop', 'IT', '2026-12-24', 'Due soon'],
    ['Finance', 'Security training', 'People team', '2026-12-31', 'Due soon']]);
  expect(screen.getByText(/regardless of the directory filters/).textContent).toMatch(/were due before 2026-12-24 or\s+are due by 2026-12-31/);
  expect(screen.queryByRole('status')).toBeNull(); expect(screen.queryByRole('group')).toBeNull();
});

it('opens the selected employee and blocks selection while disabled', async () => {
  call.mockResolvedValue(dueTasks()); const onSelect = vi.fn(); const user = userEvent.setup();
  const { rerender } = render(view(0, true, onSelect)); const name = 'Synthetic One: open profile from due onboarding tasks';
  await screen.findByRole('table'); expect(button(name).disabled).toBe(true);
  rerender(view(0, false, onSelect)); await user.click(button(name));
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(11); expect(call).toHaveBeenCalledTimes(1);
});

it('pages through results and returns to the last page when later pages have emptied', async () => {
  const pageOf = (page: number, totalPages: number) => dueTasks({ page, totalPages, totalElements: totalPages * 10, items: [{ ...item, lastName: `P${page}` }] });
  call.mockResolvedValueOnce(pageOf(0, 3)).mockResolvedValueOnce(pageOf(1, 3)).mockResolvedValueOnce(pageOf(2, 3))
    .mockResolvedValueOnce(dueTasks({ items: [], page: 2, totalPages: 2, totalElements: 20 })).mockResolvedValueOnce(pageOf(1, 2)).mockResolvedValueOnce(pageOf(0, 2));
  const user = userEvent.setup(); const { rerender } = render(view());
  await screen.findByText('Page 1 of 3'); expect(screen.getByText('30 tasks')).toBeTruthy(); expect(button('Previous').disabled).toBe(true);
  await user.click(button('Next')); await screen.findByText('Page 2 of 3');
  await user.click(button('Next')); await screen.findByText('Page 3 of 3'); expect(button('Next').disabled).toBe(true);
  rerender(view(1)); await screen.findByText('Page 2 of 2');
  expect(call.mock.calls.map(args => args[1])).toEqual([0, 1, 2, 2, 1]);
  await user.click(button('Previous')); await screen.findByText('Page 1 of 2');
});

it('explains that nothing is due without a table or paging', async () => {
  call.mockResolvedValueOnce(dueTasks({ items: [], totalPages: 0, totalElements: 0 })); render(view());
  await screen.findByText('No overdue or soon-due onboarding tasks.');
  expect(screen.queryByRole('table')).toBeNull(); expect(screen.queryByRole('group')).toBeNull();
});

it.each([new Error('Forbidden'), 'unexpected'])('reports failures without stale rows and retries: %s', async cause => {
  call.mockResolvedValueOnce(dueTasks()).mockRejectedValueOnce(cause).mockResolvedValueOnce(dueTasks());
  const user = userEvent.setup(); const { rerender } = render(view());
  await screen.findByRole('table'); rerender(view(1));
  expect((await screen.findByRole('alert')).textContent).toContain(
    `Due onboarding tasks could not be loaded: ${cause instanceof Error ? cause.message : 'Unable to load due onboarding tasks.'}`);
  expect(screen.queryByRole('table')).toBeNull();
  await user.click(button('Retry due onboarding tasks'));
  await screen.findByRole('table'); expect(screen.queryByRole('alert')).toBeNull(); expect(call).toHaveBeenCalledTimes(3);
});

it.each(['resolve', 'reject'])('ignores an abandoned request that later %ss', async outcome => {
  const old = deferred<DueOnboardingTasksPage>(); call.mockReturnValueOnce(old.promise).mockResolvedValueOnce(dueTasks());
  const { rerender } = render(view()); const signal = call.mock.calls[0][2]!; rerender(view(1));
  expect(signal.aborted).toBe(true); await screen.findByText('Synthetic One');
  await act(async () => { if (outcome === 'resolve') old.resolve(dueTasks({ items: [{ ...item, lastName: 'Stale' }] })); else old.reject(new Error('stale')); });
  expect(screen.queryByText('Synthetic Stale')).toBeNull(); expect(screen.queryByRole('alert')).toBeNull();
});
