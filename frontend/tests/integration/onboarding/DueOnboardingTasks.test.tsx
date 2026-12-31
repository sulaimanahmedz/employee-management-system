import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DueOnboardingTasks from '../../../src/features/employees/DueOnboardingTasks';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
it('loads due onboarding tasks through the real client and maps HTTP problem details before retrying', async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(new Response(JSON.stringify({ detail: 'Access denied' }), { status: 403, headers: { 'Content-Type': 'application/problem+json' } }))
    .mockResolvedValueOnce(new Response(JSON.stringify({ asOf: '2026-12-24', dueBy: '2026-12-31', page: 0, totalPages: 1, totalElements: 1,
      items: [{ taskId: 5, employeeId: 9, firstName: 'Synthetic', lastName: 'Starter', department: 'People', title: 'Order laptop',
        owner: 'IT', dueOn: '2026-12-23', overdue: true }] }), { status: 200 }));
  vi.stubGlobal('fetch', fetch); const user = userEvent.setup(); const onSelect = vi.fn();
  render(<DueOnboardingTasks refreshKey={0} disabled={false} onSelect={onSelect} />);
  expect((await screen.findByRole('alert')).textContent).toContain('Access denied');
  await user.click(screen.getByRole('button', { name: 'Retry due onboarding tasks' }));
  await user.click(await screen.findByRole('button', { name: 'Synthetic Starter: open profile from due onboarding tasks' }));
  expect(onSelect).toHaveBeenCalledWith(9); expect(screen.getByRole('cell', { name: 'Overdue' })).toBeTruthy();
  expect(fetch).toHaveBeenLastCalledWith(expect.stringMatching(/^\/api\/v1\/employees\/onboarding-tasks\/due\?asOf=\d{4}-\d{2}-\d{2}&page=0$/),
    expect.objectContaining({ signal: expect.any(AbortSignal) }));
});
