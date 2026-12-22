import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UpcomingLeave from '../../../src/features/employees/UpcomingLeave';
import { getUpcomingLeave } from '../../../src/features/employees/api';
import { localDate } from '../../../src/features/employees/DocumentExpirySummary';
import type { UpcomingLeavePage } from '../../../src/features/employees/types';
vi.mock('../../../src/features/employees/api', () => ({ getUpcomingLeave: vi.fn() }));
const call = vi.mocked(getUpcomingLeave);
const item = { requestId: 1, employeeId: 11, firstName: 'Synthetic', lastName: 'One', department: 'Finance', type: 'ANNUAL' as const,
  startOn: '2026-12-20', endOn: '2026-12-24', calendarDays: 5, started: true };
const leave = (over: Partial<UpcomingLeavePage> = {}): UpcomingLeavePage =>
  ({ asOf: '2026-12-22', through: '2027-01-05', items: [item], page: 0, totalPages: 1, totalElements: 1, ...over });
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (reason: unknown) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
const view = (refreshKey = 0, disabled = false, onSelect: (id: number) => void = () => {}) =>
  <UpcomingLeave refreshKey={refreshKey} disabled={disabled} onSelect={onSelect} />;
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const cells = () => screen.getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell').map(cell => cell.textContent));
beforeEach(() => call.mockReset());
afterEach(cleanup);

it('shows loading, then who is away with type, dates, length and timing for the local date', async () => {
  const load = deferred<UpcomingLeavePage>(); call.mockReturnValueOnce(load.promise); render(view());
  expect(screen.getByRole('status').textContent).toBe('Loading upcoming leave…');
  expect(call).toHaveBeenCalledWith(localDate(new Date()), 0, expect.any(AbortSignal));
  await act(async () => load.resolve(leave({ totalElements: 3, items: [item,
    { ...item, requestId: 2, type: 'PERSONAL', startOn: '2026-12-25', endOn: '2026-12-25', calendarDays: 1, started: false },
    { ...item, requestId: 3, type: 'UNPAID', startOn: '2027-01-05', endOn: '2027-01-06', calendarDays: 2, started: false }] })));
  expect(cells()).toEqual([
    ['Finance', 'Annual', '2026-12-20 to 2026-12-24 (5 calendar days)', 'Under way'],
    ['Finance', 'Personal', '2026-12-25 to 2026-12-25 (1 calendar day)', 'Starts later'],
    ['Finance', 'Unpaid', '2027-01-05 to 2027-01-06 (2 calendar days)', 'Starts later']]);
  expect(screen.getByText(/regardless of the directory filters/).textContent).toContain('between 2026-12-22 and 2027-01-05');
  expect(screen.queryByRole('status')).toBeNull(); expect(screen.queryByRole('group')).toBeNull();
});

it('opens the selected employee and blocks selection while disabled', async () => {
  call.mockResolvedValue(leave()); const onSelect = vi.fn(); const user = userEvent.setup();
  const { rerender } = render(view(0, true, onSelect)); const name = 'Synthetic One: open profile from upcoming leave';
  await screen.findByRole('table'); expect(button(name).disabled).toBe(true);
  rerender(view(0, false, onSelect)); await user.click(button(name));
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(11); expect(call).toHaveBeenCalledTimes(1);
});

it('pages through results and returns to the last page when later pages have emptied', async () => {
  const pageOf = (page: number, totalPages: number) => leave({ page, totalPages, totalElements: totalPages * 10, items: [{ ...item, lastName: `P${page}` }] });
  call.mockResolvedValueOnce(pageOf(0, 3)).mockResolvedValueOnce(pageOf(1, 3)).mockResolvedValueOnce(pageOf(2, 3))
    .mockResolvedValueOnce(leave({ items: [], page: 2, totalPages: 2, totalElements: 20 })).mockResolvedValueOnce(pageOf(1, 2)).mockResolvedValueOnce(pageOf(0, 2));
  const user = userEvent.setup(); const { rerender } = render(view());
  await screen.findByText('Page 1 of 3'); expect(screen.getByText('30 requests')).toBeTruthy(); expect(button('Previous').disabled).toBe(true);
  await user.click(button('Next')); await screen.findByText('Page 2 of 3');
  await user.click(button('Next')); await screen.findByText('Page 3 of 3'); expect(button('Next').disabled).toBe(true);
  rerender(view(1)); await screen.findByText('Page 2 of 2');
  expect(call.mock.calls.map(args => args[1])).toEqual([0, 1, 2, 2, 1]);
  await user.click(button('Previous')); await screen.findByText('Page 1 of 2');
});

it('explains an empty period without a table or paging', async () => {
  call.mockResolvedValueOnce(leave({ items: [], totalPages: 0, totalElements: 0 })); render(view());
  await screen.findByText('No pending leave in this period.');
  expect(screen.queryByRole('table')).toBeNull(); expect(screen.queryByRole('group')).toBeNull();
});

it.each([new Error('Forbidden'), 'unexpected'])('reports failures without stale rows and retries: %s', async cause => {
  call.mockResolvedValueOnce(leave()).mockRejectedValueOnce(cause).mockResolvedValueOnce(leave());
  const user = userEvent.setup(); const { rerender } = render(view());
  await screen.findByRole('table'); rerender(view(1));
  expect((await screen.findByRole('alert')).textContent).toContain(
    `Upcoming leave could not be loaded: ${cause instanceof Error ? cause.message : 'Unable to load upcoming leave.'}`);
  expect(screen.queryByRole('table')).toBeNull();
  await user.click(button('Retry upcoming leave'));
  await screen.findByRole('table'); expect(screen.queryByRole('alert')).toBeNull(); expect(call).toHaveBeenCalledTimes(3);
});

it.each(['resolve', 'reject'])('ignores an abandoned request that later %ss', async outcome => {
  const old = deferred<UpcomingLeavePage>(); call.mockReturnValueOnce(old.promise).mockResolvedValueOnce(leave());
  const { rerender } = render(view()); const signal = call.mock.calls[0][2]!; rerender(view(1));
  expect(signal.aborted).toBe(true); await screen.findByText('Synthetic One');
  await act(async () => { if (outcome === 'resolve') old.resolve(leave({ items: [{ ...item, lastName: 'Stale' }] })); else old.reject(new Error('stale')); });
  expect(screen.queryByText('Synthetic Stale')).toBeNull(); expect(screen.queryByRole('alert')).toBeNull();
});
