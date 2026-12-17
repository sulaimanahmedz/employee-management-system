import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LeaveSummary from '../../../src/features/employees/LeaveSummary';
import { api } from '../../../src/lib/api';
vi.mock('../../../src/lib/api', () => ({ api: vi.fn() }));
const call = vi.mocked(api);
const summary = { pendingRequests: 3, pendingCalendarDays: 6, types: [
  { type: 'ANNUAL', pendingRequests: 1, pendingCalendarDays: 1 },
  { type: 'PERSONAL', pendingRequests: 0, pendingCalendarDays: 0 },
  { type: 'UNPAID', pendingRequests: 2, pendingCalendarDays: 5 }] };
function deferred() { let resolve!: (value: unknown) => void; let reject!: (reason: unknown) => void; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
const item = (label: string) => screen.getByText(label).closest('li')!.textContent;
beforeEach(() => call.mockReset());
afterEach(cleanup);

it('shows loading, then per-type and overall pending totals with singular and plural wording', async () => {
  const load = deferred(); call.mockReturnValueOnce(load.promise); render(<LeaveSummary employeeId={7} refreshKey={0} />);
  expect(screen.getByRole('status').textContent).toBe('Loading pending leave totals…');
  expect(call).toHaveBeenCalledWith('/api/v1/employees/7/leave-requests/summary', { signal: expect.any(AbortSignal) });
  await act(async () => load.resolve(summary));
  expect(item('Annual:')).toBe('Annual: 1 pending request, 1 calendar day');
  expect(item('Personal:')).toBe('Personal: 0 pending requests, 0 calendar days');
  expect(item('Unpaid:')).toBe('Unpaid: 2 pending requests, 5 calendar days');
  expect(item('All pending leave:')).toBe('All pending leave: 3 pending requests, 6 calendar days');
  expect(screen.queryByRole('status')).toBeNull();
});

it('reloads when the refresh key changes and replaces old totals', async () => {
  call.mockResolvedValueOnce(summary).mockResolvedValueOnce({ ...summary, pendingRequests: 0, pendingCalendarDays: 0 });
  const { rerender } = render(<LeaveSummary employeeId={7} refreshKey={0} />);
  await screen.findByText('Annual:');
  rerender(<LeaveSummary employeeId={7} refreshKey={1} />);
  await waitFor(() => expect(item('All pending leave:')).toBe('All pending leave: 0 pending requests, 0 calendar days')); expect(call).toHaveBeenCalledTimes(2);
});

it.each([new Error('Employee not found'), 'unexpected'])('reports failures without stale totals and retries: %s', async cause => {
  call.mockResolvedValueOnce(summary).mockRejectedValueOnce(cause).mockResolvedValueOnce(summary);
  const user = userEvent.setup(); const { rerender } = render(<LeaveSummary employeeId={7} refreshKey={0} />);
  await screen.findByText('Annual:'); rerender(<LeaveSummary employeeId={7} refreshKey={1} />);
  expect((await screen.findByRole('alert')).textContent).toContain(cause instanceof Error ? cause.message : 'Unable to load pending leave totals.');
  expect(screen.queryByText('Annual:')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Retry pending totals' }));
  await screen.findByText('Annual:'); expect(screen.queryByRole('alert')).toBeNull(); expect(call).toHaveBeenCalledTimes(3);
});

it.each(['resolve', 'reject'])('ignores a previous employee request that later %ss', async outcome => {
  const old = deferred(); call.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ ...summary, pendingRequests: 9 });
  const { rerender } = render(<LeaveSummary employeeId={7} refreshKey={0} />);
  const signal = call.mock.calls[0][1]?.signal as AbortSignal; rerender(<LeaveSummary employeeId={8} refreshKey={0} />);
  expect(signal.aborted).toBe(true); expect(call).toHaveBeenLastCalledWith('/api/v1/employees/8/leave-requests/summary', expect.any(Object));
  await screen.findByText('9 pending requests', { exact: false });
  await act(async () => { if (outcome === 'resolve') old.resolve({ ...summary, pendingRequests: 1 }); else old.reject(new Error('stale')); });
  expect(item('All pending leave:')).toContain('9 pending requests'); expect(screen.queryByRole('alert')).toBeNull();
});
