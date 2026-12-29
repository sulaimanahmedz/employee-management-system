import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../../../src/App';
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

it('sends the encoded department through the real client, keeps it across a failed read and removes it', async () => {
  let failing = true;
  const requests: URLSearchParams[] = [];
  const headcounts = vi.fn(() => json([{ department: 'R&D + QA', total: 1, active: 1, onLeave: 0, inactive: 0 }]));
  vi.stubGlobal('fetch', vi.fn(async (path: string) => {
    const url = new URL(path, 'http://localhost');
    if (url.pathname === '/api/v1/employees/departments') return headcounts();
    if (url.pathname !== '/api/v1/employees/directory') return json({ asOf: '2026-12-29', through: '2027-01-12', expiringBy: '2027-01-28', dueBy: '2027-01-05', items: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
    requests.push(url.searchParams);
    const department = url.searchParams.get('department');
    if (department && failing) return json({ detail: 'Directory temporarily unavailable' }, 503);
    const items = [{ id: 1, firstName: 'Synthetic', lastName: 'Researcher', email: 'r@example.com', department: 'R&D + QA', jobTitle: 'Analyst', status: 'ACTIVE' }];
    if (!department) items.push({ ...items[0], id: 2, lastName: 'Accountant', email: 'a@example.com', department: 'Finance' });
    return json({ items, page: 0, size: 10, totalElements: items.length, totalPages: 1, totalEmployees: 2, activeEmployees: 2, departments: 2 });
  }));
  const user = userEvent.setup(); render(<App />);
  await screen.findByRole('button', { name: 'View profile for Synthetic Accountant' });
  await user.click(await screen.findByRole('button', { name: 'R&D + QA' }));
  expect((await screen.findByRole('alert')).textContent).toContain('Directory temporarily unavailable');
  expect(headcounts).toHaveBeenCalledTimes(1);
  failing = false; await user.click(screen.getByRole('button', { name: 'Retry directory' }));
  await screen.findByRole('button', { name: 'View profile for Synthetic Researcher' });
  expect(requests.at(-1)!.get('department')).toBe('R&D + QA');
  expect(screen.queryByRole('button', { name: 'View profile for Synthetic Accountant' })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Show all departments' }));
  await screen.findByRole('button', { name: 'View profile for Synthetic Accountant' });
  expect(requests.at(-1)!.has('department')).toBe(false);
});
