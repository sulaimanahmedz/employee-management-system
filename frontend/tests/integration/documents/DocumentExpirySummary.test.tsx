import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DocumentExpirySummary from '../../../src/features/employees/DocumentExpirySummary';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const summary = { asOf: '2027-02-15', dueBy: '2027-03-17', expired: 0, dueSoon: 1, later: 2, noExpiryDate: 0, total: 3 };
it('loads expiry status through the real client and maps HTTP problem details before retrying', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Summary date must be between 0001-01-01 and 9999-12-31' }), { status: 400, headers: { 'Content-Type': 'application/problem+json' } }))
    .mockResolvedValueOnce(new Response(JSON.stringify(summary), { status: 200 }));
  vi.stubGlobal('fetch', fetch); const user = userEvent.setup(); render(<DocumentExpirySummary employeeId={7} refreshKey={0} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Summary date must be between 0001-01-01 and 9999-12-31');
  await user.click(screen.getByRole('button', { name: 'Retry expiry status' }));
  expect((await screen.findByText('Due within 30 days:')).closest('li')!.textContent).toBe('Due within 30 days: 1 record');
  expect(screen.getByText('All documents:').closest('li')!.textContent).toBe('All documents: 3 records');
  expect(fetch).toHaveBeenLastCalledWith(expect.stringMatching(/^\/api\/v1\/employees\/7\/documents\/summary\?asOf=\d{4}-\d{2}-\d{2}$/),
    expect.objectContaining({ headers: expect.objectContaining({ 'Content-Type': 'application/json' }) }));
});
