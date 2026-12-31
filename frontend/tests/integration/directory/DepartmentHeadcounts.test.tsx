import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DepartmentHeadcounts from '../../../src/features/employees/DepartmentHeadcounts';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('loads department headcount through the real client and maps HTTP problem details before retrying', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Access denied' }), { status: 403, headers: { 'Content-Type': 'application/problem+json' } }))
    .mockResolvedValueOnce(new Response(JSON.stringify([{ department: 'People', total: 2, active: 1, onLeave: 0, inactive: 1 }]), { status: 200 }));
  vi.stubGlobal('fetch', fetch); const user = userEvent.setup(); render(<DepartmentHeadcounts refreshKey={0} disabled={false} onSelect={() => {}} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Access denied');
  await user.click(screen.getByRole('button', { name: 'Retry department headcount' }));
  expect(await screen.findByLabelText('People total: 2 employees')).toBeTruthy();
  expect(screen.getByLabelText('People inactive: 1 employee').textContent).toBe('1');
  expect(fetch).toHaveBeenLastCalledWith('/api/v1/employees/departments',
    expect.objectContaining({ signal: expect.any(AbortSignal), headers: expect.objectContaining({ 'Content-Type': 'application/json' }) }));
});
