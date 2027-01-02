import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EmployeeProfile from '../../../src/features/employees/EmployeeProfile';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('issues equipment from the profile through the HTTP client after a tag conflict', async () => {
  const employee = { id: 7, firstName: 'Synthetic', lastName: 'Profile', email: 'profile@example.com', department: 'IT', jobTitle: 'Engineer', status: 'ACTIVE' };
  const url = '/api/v1/employees/7/equipment', detail = 'Asset tag LT-1 is already issued and has not been returned';
  const saved: unknown[] = [];
  const fetch = vi.fn(async (path: string, options?: RequestInit) => {
    if (path === '/api/v1/employees/7') return new Response(JSON.stringify(employee));
    if (path === url) {
      const input = JSON.parse(options!.body as string);
      if (input.assetTag === 'LT-1') return new Response(JSON.stringify({ detail }), { status: 409 });
      const item = { id: 1, ...input, returnedOn: null }; saved.push(item);
      return new Response(JSON.stringify(item), { status: 201 });
    }
    const items = path.startsWith(url) ? saved : [];
    return new Response(JSON.stringify({ items, limit: 5, page: 0, size: 10, totalElements: items.length, totalPages: items.length, outstanding: items.length, totalTasks: 0, completedTasks: 0 }));
  });
  vi.stubGlobal('fetch', fetch); const user = userEvent.setup();
  render(<EmployeeProfile employeeId={7} onBack={vi.fn()} onSaved={vi.fn()} />);
  const panel = within(await screen.findByRole('region', { name: 'Equipment' }));
  await panel.findByText('No equipment recorded.');
  await user.type(panel.getByLabelText('Equipment name'), 'Laptop'); await user.type(panel.getByLabelText('Asset tag'), 'LT-1');
  await user.click(panel.getByRole('button', { name: 'Issue item' }));
  expect((await panel.findByRole('alert')).textContent).toContain(detail);
  await user.type(panel.getByLabelText('Asset tag'), '2'); await user.click(panel.getByRole('button', { name: 'Issue item' }));
  await panel.findByText('1 item to be returned'); expect(panel.getByRole('listitem').textContent).toContain('Asset tag LT-12');
  await user.click(screen.getByRole('button', { name: 'Edit profile' }));
  expect(screen.queryByRole('region', { name: 'Equipment' })).toBeNull();
});
