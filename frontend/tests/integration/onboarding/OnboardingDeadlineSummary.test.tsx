import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OnboardingDeadlineSummary from '../../../src/features/employees/OnboardingDeadlineSummary';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const summary = { asOf: '2027-02-25', dueBy: '2027-03-04', overdue: 0, dueSoon: 1, later: 2, noDueDate: 0, open: 3, completed: 1, total: 4 };
it('loads onboarding deadlines through the real client and maps HTTP problem details before retrying', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Summary date must be between 0001-01-01 and 9999-12-31' }), { status: 400, headers: { 'Content-Type': 'application/problem+json' } }))
    .mockResolvedValueOnce(new Response(JSON.stringify(summary), { status: 200 }));
  vi.stubGlobal('fetch', fetch); const user = userEvent.setup(); render(<OnboardingDeadlineSummary employeeId={7} refreshKey={0} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Summary date must be between 0001-01-01 and 9999-12-31');
  await user.click(screen.getByRole('button', { name: 'Retry onboarding deadlines' }));
  expect((await screen.findByText('Due within 7 days:')).closest('li')!.textContent).toBe('Due within 7 days: 1 task');
  expect(screen.getByText('All onboarding tasks:').closest('li')!.textContent).toBe('All onboarding tasks: 4 tasks');
  expect(screen.queryByText(/overdue\. Complete/)).toBeNull();
  expect(fetch).toHaveBeenLastCalledWith(expect.stringMatching(/^\/api\/v1\/employees\/7\/onboarding-tasks\/summary\?asOf=\d{4}-\d{2}-\d{2}$/),
    expect.objectContaining({ headers: expect.objectContaining({ 'Content-Type': 'application/json' }) }));
});
