import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import UpcomingLeave from '../../../src/features/employees/UpcomingLeave';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('loads upcoming leave through the real client and maps HTTP problem details before retrying', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Access denied' }), { status: 403, headers: { 'Content-Type': 'application/problem+json' } }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ asOf: '2026-12-22', through: '2027-01-05', page: 0, totalPages: 1, totalElements: 1,
      items: [{ requestId: 5, employeeId: 9, firstName: 'Synthetic', lastName: 'Away', department: 'People', type: 'UNPAID',
        startOn: '2026-12-22', endOn: '2026-12-22', calendarDays: 1, started: true }] }), { status: 200 }));
  vi.stubGlobal('fetch', fetch); const user = userEvent.setup(); const onSelect = vi.fn();
  render(<UpcomingLeave refreshKey={0} disabled={false} onSelect={onSelect} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Access denied');
  await user.click(screen.getByRole('button', { name: 'Retry upcoming leave' }));
  await user.click(await screen.findByRole('button', { name: 'Synthetic Away: open profile from upcoming leave' }));
  expect(onSelect).toHaveBeenCalledWith(9); expect(screen.getByText('Under way')).toBeTruthy();
  expect(fetch).toHaveBeenLastCalledWith(expect.stringMatching(/^\/api\/v1\/employees\/leave-requests\/upcoming\?asOf=\d{4}-\d{2}-\d{2}&page=0$/),
    expect.objectContaining({ signal: expect.any(AbortSignal) }));
});
