import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ExpiringDocuments from '../../../src/features/employees/ExpiringDocuments';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('loads expiring documents through the real client and maps HTTP problem details before retrying', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Access denied' }), { status: 403, headers: { 'Content-Type': 'application/problem+json' } }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ asOf: '2026-12-23', dueBy: '2027-01-22', page: 0, totalPages: 1, totalElements: 1,
      items: [{ documentId: 5, employeeId: 9, firstName: 'Synthetic', lastName: 'Renewal', department: 'People', name: 'Work permit',
        category: 'OTHER', expiresOn: '2026-12-22', expired: true }] }), { status: 200 }));
  vi.stubGlobal('fetch', fetch); const user = userEvent.setup(); const onSelect = vi.fn();
  render(<ExpiringDocuments refreshKey={0} disabled={false} onSelect={onSelect} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Access denied');
  await user.click(screen.getByRole('button', { name: 'Retry expiring documents' }));
  await user.click(await screen.findByRole('button', { name: 'Synthetic Renewal: open profile from expiring documents' }));
  expect(onSelect).toHaveBeenCalledWith(9); expect(screen.getByRole('cell', { name: 'Expired' })).toBeTruthy();
  expect(fetch).toHaveBeenLastCalledWith(expect.stringMatching(/^\/api\/v1\/employees\/documents\/expiring\?asOf=\d{4}-\d{2}-\d{2}&page=0$/),
    expect.objectContaining({ signal: expect.any(AbortSignal) }));
});
