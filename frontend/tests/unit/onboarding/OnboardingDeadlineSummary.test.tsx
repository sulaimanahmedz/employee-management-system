import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OnboardingDeadlineSummary from '../../../src/features/employees/OnboardingDeadlineSummary';
import { api } from '../../../src/lib/api';
vi.mock('../../../src/lib/api', () => ({ api: vi.fn() }));
const call = vi.mocked(api);
const summary = { asOf: '2027-02-25', dueBy: '2027-03-04', overdue: 2, dueSoon: 1, later: 0, noDueDate: 3, open: 6, completed: 1, total: 7 };
function deferred() { let resolve!: (value: unknown) => void; let reject!: (reason: unknown) => void; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
const item = (label: string) => screen.getByText(label).closest('li')!.textContent;
beforeEach(() => call.mockReset());
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('requests the local date, shows loading, then every count with singular and plural wording and an overdue warning', async () => {
  vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2027, 1, 25, 23, 45));
  const load = deferred(); call.mockReturnValueOnce(load.promise); render(<OnboardingDeadlineSummary employeeId={7} refreshKey={0} />);
  expect(screen.getByRole('status').textContent).toBe('Loading onboarding deadlines…');
  expect(call).toHaveBeenCalledWith('/api/v1/employees/7/onboarding-tasks/summary?asOf=2027-02-25', { signal: expect.any(AbortSignal) });
  await act(async () => load.resolve(summary));
  expect(item('Overdue:')).toBe('Overdue: 2 tasks');
  expect(item('Due within 7 days:')).toBe('Due within 7 days: 1 task');
  expect(item('Due later:')).toBe('Due later: 0 tasks');
  expect(item('Open without due date:')).toBe('Open without due date: 3 tasks');
  expect(item('All open:')).toBe('All open: 6 tasks');
  expect(item('Completed:')).toBe('Completed: 1 task');
  expect(item('All onboarding tasks:')).toBe('All onboarding tasks: 7 tasks');
  expect(screen.getByText(/as of/).textContent).toContain('as of 2027-02-25, regardless of the filters below. Only open tasks are grouped by deadline; due soon means due from that date through 2027-03-04.');
  expect(screen.getByText('2 tasks overdue. Complete them or update their due dates.')).toBeTruthy();
  expect(screen.queryByRole('status')).toBeNull();
});

it('omits the warning when nothing is overdue and reloads when the refresh key changes', async () => {
  call.mockResolvedValueOnce(summary).mockResolvedValueOnce({ ...summary, overdue: 1, total: 6 }).mockResolvedValueOnce({ ...summary, overdue: 0, total: 5 });
  const { rerender } = render(<OnboardingDeadlineSummary employeeId={7} refreshKey={0} />);
  await screen.findByText('Overdue:');
  rerender(<OnboardingDeadlineSummary employeeId={7} refreshKey={1} />);
  await screen.findByText('1 task overdue. Complete them or update their due dates.');
  rerender(<OnboardingDeadlineSummary employeeId={7} refreshKey={2} />);
  await waitFor(() => expect(item('All onboarding tasks:')).toBe('All onboarding tasks: 5 tasks'));
  expect(screen.queryByText(/overdue\. Complete/)).toBeNull(); expect(call).toHaveBeenCalledTimes(3);
});

it.each([new Error('Employee not found'), 'unexpected'])('reports failures without stale counts and retries: %s', async cause => {
  call.mockResolvedValueOnce(summary).mockRejectedValueOnce(cause).mockResolvedValueOnce(summary);
  const user = userEvent.setup(); const { rerender } = render(<OnboardingDeadlineSummary employeeId={7} refreshKey={0} />);
  await screen.findByText('Overdue:'); rerender(<OnboardingDeadlineSummary employeeId={7} refreshKey={1} />);
  expect((await screen.findByRole('alert')).textContent).toContain(cause instanceof Error ? cause.message : 'Unable to load onboarding deadlines.');
  expect(screen.queryByText('Overdue:')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Retry onboarding deadlines' }));
  await screen.findByText('Overdue:'); expect(screen.queryByRole('alert')).toBeNull(); expect(call).toHaveBeenCalledTimes(3);
});

it.each(['resolve', 'reject'])('ignores a previous employee request that later %ss', async outcome => {
  const old = deferred(); call.mockReturnValueOnce(old.promise).mockResolvedValueOnce({ ...summary, total: 9 });
  const { rerender } = render(<OnboardingDeadlineSummary employeeId={7} refreshKey={0} />);
  const signal = call.mock.calls[0][1]?.signal as AbortSignal; rerender(<OnboardingDeadlineSummary employeeId={8} refreshKey={0} />);
  expect(signal.aborted).toBe(true); expect(call).toHaveBeenLastCalledWith(expect.stringMatching(/^\/api\/v1\/employees\/8\/onboarding-tasks\/summary\?asOf=\d{4}-\d{2}-\d{2}$/), expect.any(Object));
  await waitFor(() => expect(item('All onboarding tasks:')).toBe('All onboarding tasks: 9 tasks'));
  await act(async () => { if (outcome === 'resolve') old.resolve({ ...summary, total: 1 }); else old.reject(new Error('stale')); });
  expect(item('All onboarding tasks:')).toBe('All onboarding tasks: 9 tasks'); expect(screen.queryByRole('alert')).toBeNull();
});
