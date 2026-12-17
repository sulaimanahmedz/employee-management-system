import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import LeaveSummary from '../../../src/features/employees/LeaveSummary';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const summary = { pendingRequests: 1, pendingCalendarDays: 4, types: [
  { type: 'ANNUAL', pendingRequests: 1, pendingCalendarDays: 4 }, { type: 'PERSONAL', pendingRequests: 0, pendingCalendarDays: 0 },
  { type: 'UNPAID', pendingRequests: 0, pendingCalendarDays: 0 }] };
it('loads totals through the real client and maps HTTP problem details before retrying', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Employee not found' }), { status: 404, headers: { 'Content-Type': 'application/problem+json' } }))
    .mockResolvedValueOnce(new Response(JSON.stringify(summary), { status: 200 }));
  vi.stubGlobal('fetch', fetch); const user = userEvent.setup(); render(<LeaveSummary employeeId={7} refreshKey={0} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Employee not found');
  await user.click(screen.getByRole('button', { name: 'Retry pending totals' }));
  expect((await screen.findByText('All pending leave:')).closest('li')!.textContent).toBe('All pending leave: 1 pending request, 4 calendar days');
  expect(fetch).toHaveBeenLastCalledWith('/api/v1/employees/7/leave-requests/summary', expect.objectContaining({ headers: expect.objectContaining({ 'Content-Type': 'application/json' }) }));
});
