import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../../src/App';
afterEach(() => {
  cleanup(); vi.unstubAllGlobals();
  Reflect.deleteProperty(URL, 'createObjectURL'); Reflect.deleteProperty(URL, 'revokeObjectURL');
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

it('exports applied rather than draft filters through the real client and recovers from a failure', async () => {
  let failing = true;
  const exports: URLSearchParams[] = [];
  const saved: Blob[] = [];
  Object.assign(URL, { createObjectURL: (file: Blob) => { saved.push(file); return 'blob:synthetic'; }, revokeObjectURL: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    const url = new URL(path, 'http://localhost');
    if (url.pathname === '/api/v1/employees/departments') return json([]);
    if (url.pathname === '/api/v1/employees/directory/export') {
      exports.push(url.searchParams);
      return failing ? json({ detail: 'Narrow the directory filters and try again' }, 400) : new Response('"Employee ID"\r\n"1"\r\n');
    }
    if (url.pathname !== '/api/v1/employees/directory') return json({ asOf: '2026-12-30', through: '2027-01-13', dueBy: '2027-01-06', items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    const items = url.searchParams.get('q') === 'nobody' ? [] : [{ id: 1, firstName: 'Synthetic', lastName: 'Lead', email: 'l@example.com', department: 'IT', jobTitle: 'Lead', status: 'ACTIVE' }];
    return json({ items, page: 0, size: 10, totalElements: items.length, totalPages: items.length, totalEmployees: 1, activeEmployees: 1, departments: 1 });
  }));
  const user = userEvent.setup(); render(<App />);
  const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Export to CSV' });
  expect(button().disabled).toBe(true);
  await waitFor(() => expect(button().disabled).toBe(false));
  await user.type(screen.getByLabelText('Search employees'), 'lead');
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));
  await waitFor(() => expect(button().disabled).toBe(false));
  await user.type(screen.getByLabelText('Search employees'), ' unapplied');
  await user.click(button());
  expect((await screen.findByRole('alert')).textContent).toContain('Narrow the directory filters and try again');
  expect(saved).toEqual([]);
  failing = false; await user.click(button());
  await screen.findByText(/^Exported employee-directory-\d{4}-\d{2}-\d{2}\.csv\.$/);
  expect(await saved[0].text()).toContain('"1"');
  expect(exports.map(params => params.get('q'))).toEqual(['lead', 'lead']);
  await user.clear(screen.getByLabelText('Search employees'));
  await user.type(screen.getByLabelText('Search employees'), 'nobody');
  await user.click(screen.getByRole('button', { name: 'Apply filters' }));
  await screen.findByText('No employees match your filters');
  expect(button().disabled).toBe(true);
});
