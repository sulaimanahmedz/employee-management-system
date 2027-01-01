import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EmployeeProfile from '../../../src/features/employees/EmployeeProfile';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('adds a contact from the profile through the HTTP client after a server rejection', async () => {
  const employee = { id: 7, firstName: 'Synthetic', lastName: 'Profile', email: 'profile@example.com', department: 'IT', jobTitle: 'Engineer', status: 'ACTIVE' };
  const url = '/api/v1/employees/7/emergency-contacts';
  const saved: unknown[] = []; let rejected = false;
  const fetch = vi.fn(async (path: string, options?: RequestInit) => {
    if (path === '/api/v1/employees/7') return new Response(JSON.stringify(employee));
    if (path !== url) return new Response(JSON.stringify({ items: [], page: 0, size: 10, totalElements: 0, totalPages: 0, totalTasks: 0, completedTasks: 0 }));
    if (options?.method !== 'POST') return new Response(JSON.stringify({ items: saved, limit: 5 }));
    if (!rejected) { rejected = true; return new Response('{"detail":"Please check the submitted details: phone"}', { status: 400 }); }
    const contact = { id: 1, ...JSON.parse(options.body as string) }; saved.push(contact);
    return new Response(JSON.stringify(contact), { status: 201 });
  });
  vi.stubGlobal('fetch', fetch); const user = userEvent.setup();
  render(<EmployeeProfile employeeId={7} onBack={vi.fn()} onSaved={vi.fn()} />);
  const panel = within(await screen.findByRole('region', { name: 'Emergency contacts' }));
  await panel.findByText('No emergency contacts recorded.');
  await user.type(panel.getByLabelText('Contact name'), 'Alex Example'); await user.type(panel.getByLabelText('Relationship'), 'Sibling');
  await user.type(panel.getByLabelText('Contact phone'), '12'); await user.click(panel.getByRole('button', { name: 'Add contact' }));
  expect((await panel.findByRole('alert')).textContent).toContain('Please check the submitted details: phone');
  await user.type(panel.getByLabelText('Contact phone'), '345'); await user.click(panel.getByRole('button', { name: 'Add contact' }));
  expect((await panel.findByRole('link', { name: '12345' })).getAttribute('href')).toBe('tel:12345');
  await user.click(screen.getByRole('button', { name: 'Edit profile' }));
  expect(screen.queryByRole('region', { name: 'Emergency contacts' })).toBeNull();
});
