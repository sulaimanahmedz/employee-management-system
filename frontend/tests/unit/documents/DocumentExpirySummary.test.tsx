import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DocumentExpirySummary, { localDate } from '../../../src/features/employees/DocumentExpirySummary';
import { api } from '../../../src/lib/api';
vi.mock('../../../src/lib/api', () => ({ api: vi.fn() }));
const call = vi.mocked(api);
const summary = { asOf: '2027-02-15', dueBy: '2027-03-17', expired: 2, dueSoon: 1, later: 0, noExpiryDate: 3, total: 6 };
function deferred() { let resolve!: (value: unknown) => void; let reject!: (reason: unknown) => void; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
const item = (label: string) => screen.getByText(label).closest('li')!.textContent;
beforeEach(() => call.mockReset());
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('formats the viewer local calendar date with zero padding', () => {
  expect(localDate(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  expect(localDate(new Date(2027, 11, 31, 0, 0))).toBe('2027-12-31');
  const early = new Date(2027, 2, 9); early.setFullYear(987); expect(localDate(early)).toBe('0987-03-09');
});

it('requests the local date, shows loading, then every status with singular and plural wording and an expired warning', async () => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2027, 1, 15, 8, 30));
  const load = deferred(); call.mockReturnValueOnce(load.promise); render(<DocumentExpirySummary employeeId={7} refreshKey={0} />);
  expect(screen.getByRole('status').textContent).toBe('Loading document expiry status…');
  expect(call).toHaveBeenCalledWith('/api/v1/employees/7/documents/summary?asOf=2027-02-15', { signal: expect.any(AbortSignal) });
  await act(async () => load.resolve(summary));
  expect(item('Expired:')).toBe('Expired: 2 records');
  expect(item('Due within 30 days:')).toBe('Due within 30 days: 1 record');
  expect(item('Expiring later:')).toBe('Expiring later: 0 records');
  expect(item('No expiry date:')).toBe('No expiry date: 3 records');
  expect(item('All documents:')).toBe('All documents: 6 records');
  expect(screen.getByText(/as of/).textContent).toContain('as of 2027-02-15, regardless of the filters below. Due soon means expiring from that date through 2027-03-17.');
  expect(screen.getByText('2 records expired. Review and update or remove outdated metadata.')).toBeTruthy();
  expect(screen.queryByRole('status')).toBeNull();
});

it('omits the warning when nothing has expired and reloads when the refresh key changes', async () => {
  call.mockResolvedValueOnce(summary).mockResolvedValueOnce({ ...summary, expired: 1, total: 5 }).mockResolvedValueOnce({ ...summary, expired: 0, total: 4 });
  const { rerender } = render(<DocumentExpirySummary employeeId={7} refreshKey={0} />);
  await screen.findByText('Expired:');
  rerender(<DocumentExpirySummary employeeId={7} refreshKey={1} />);
  await screen.findByText('1 record expired. Review and update or remove outdated metadata.');
  rerender(<DocumentExpirySummary employeeId={7} refreshKey={2} />);
  await waitFor(() => expect(item('All documents:')).toBe('All documents: 4 records'));
  expect(screen.queryByText(/expired\. Review/)).toBeNull(); expect(call).toHaveBeenCalledTimes(3);
});

it.each([new Error('Employee not found'), 'unexpected'])('reports failures without stale counts and retries: %s', async cause => {
  call.mockResolvedValueOnce(summary).mockRejectedValueOnce(cause).mockResolvedValueOnce(summary);
  const user = userEvent.setup(); const { rerender } = render(<DocumentExpirySummary employeeId={7} refreshKey={0} />);
  await screen.findByText('Expired:'); rerender(<DocumentExpirySummary employeeId={7} refreshKey={1} />);
  expect((await screen.findByRole('alert')).textContent).toContain(cause instanceof Error ? cause.message : 'Unable to load document expiry status.');
  expect(screen.queryByText('Expired:')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Retry expiry status' }));
  await screen.findByText('Expired:'); expect(screen.queryByRole('alert')).toBeNull(); expect(call).toHaveBeenCalledTimes(3);
});

it.each(['resolve', 'reject'])('ignores a previous employee request that later %ss', async outcome => {
  const old = deferred(); call.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ ...summary, total: 9 });
  const { rerender } = render(<DocumentExpirySummary employeeId={7} refreshKey={0} />);
  const signal = call.mock.calls[0][1]?.signal as AbortSignal; rerender(<DocumentExpirySummary employeeId={8} refreshKey={0} />);
  expect(signal.aborted).toBe(true); expect(call).toHaveBeenLastCalledWith(expect.stringMatching(/^\/api\/v1\/employees\/8\/documents\/summary\?asOf=\d{4}-\d{2}-\d{2}$/), expect.any(Object));
  await waitFor(() => expect(item('All documents:')).toBe('All documents: 9 records'));
  await act(async () => { if (outcome === 'resolve') old.resolve({ ...summary, total: 1 }); else old.reject(new Error('stale')); });
  expect(item('All documents:')).toBe('All documents: 9 records'); expect(screen.queryByRole('alert')).toBeNull();
});
