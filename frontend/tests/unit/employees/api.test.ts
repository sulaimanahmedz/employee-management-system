import { afterEach, expect, it, vi } from 'vitest';
import { listEmployees, createEmployee, getEmployee, updateEmployee, searchEmployees, exportEmployees, getEmploymentHistory, getDepartmentHeadcounts, getUpcomingLeave, getExpiringDocuments, getDueOnboardingTasks } from '../../../src/features/employees/api';
import type { EmployeeInput } from '../../../src/features/employees/types';

afterEach(() => vi.unstubAllGlobals());
const employee: EmployeeInput = { firstName: 'Synthetic', lastName: 'Person', email: 'test@example.com', department: 'IT', jobTitle: 'Engineer', status: 'ACTIVE' };

it('uses employee-scoped routes and preserves input and cancellation signals', async () => {
  const fetcher = vi.fn().mockImplementation(async () => new Response(JSON.stringify(employee)));
  vi.stubGlobal('fetch', fetcher);
  const signal = new AbortController().signal;
  await listEmployees(signal);
  expect(fetcher).toHaveBeenLastCalledWith('/api/v1/employees', expect.objectContaining({ signal }));
  await getEmployee(42, signal);
  expect(fetcher).toHaveBeenLastCalledWith('/api/v1/employees/42', expect.objectContaining({ signal }));
  expect(await createEmployee(employee)).toEqual(employee);
  expect(fetcher).toHaveBeenLastCalledWith('/api/v1/employees', expect.objectContaining({ method: 'POST', body: JSON.stringify(employee) }));
  await updateEmployee(42, employee);
  expect(fetcher).toHaveBeenLastCalledWith('/api/v1/employees/42', expect.objectContaining({ method: 'PUT', body: JSON.stringify(employee) }));
});

it('encodes search text, pagination and sort without accidentally injecting filters', async () => {
  const fetcher = vi.fn().mockImplementation(async () => new Response('{"items":[]}'));
  vi.stubGlobal('fetch', fetcher);
  for (const [status, department] of [['', ''], ['ACTIVE', 'R&D + 50%']] as const) {
    const signal = new AbortController().signal;
    await searchEmployees({ q: 'IT & HR+50%', status, department, size: 20, sortBy: 'name', direction: 'desc' }, 2, signal);
    const [path, options] = fetcher.mock.calls.at(-1)!;
    const params = new URL(path, 'http://localhost').searchParams;
    expect(params.get('q')).toBe('IT & HR+50%');
    expect(params.get('page')).toBe('2');
    expect(params.get('size')).toBe('20');
    expect(params.get('sortBy')).toBe('name');
    expect(params.get('direction')).toBe('desc');
    expect(params.get('status')).toBe(status || null);
    expect(params.get('department')).toBe(department || null);
    expect(options.signal).toBe(signal);
  }
});

it('supports unfiltered and kind-filtered employment history', async () => {
  const fetcher = vi.fn().mockImplementation(async () => new Response('{"items":[]}'));
  vi.stubGlobal('fetch', fetcher);
  await getEmploymentHistory(7, 0);
  expect(fetcher.mock.calls.at(-1)![0]).toBe('/api/v1/employees/7/history?page=0&size=10');
  const signal = new AbortController().signal;
  await getEmploymentHistory(7, 2, signal, 'CHANGED');
  expect(fetcher).toHaveBeenLastCalledWith('/api/v1/employees/7/history?page=2&size=10&kind=CHANGED', expect.objectContaining({ signal }));
});

it('requests organization-wide department headcounts with a cancellation signal', async () => {
  const rows = [{ department: 'IT', total: 1, active: 1, onLeave: 0, inactive: 0 }];
  const fetcher = vi.fn().mockImplementation(async () => new Response(JSON.stringify(rows)));
  vi.stubGlobal('fetch', fetcher);
  const signal = new AbortController().signal;
  expect(await getDepartmentHeadcounts(signal)).toEqual(rows);
  expect(fetcher).toHaveBeenLastCalledWith('/api/v1/employees/departments', expect.objectContaining({ signal }));
});

it('requests a page of organization-wide upcoming leave for a reference date', async () => {
  const leave = { asOf: '2026-12-22', through: '2027-01-05', items: [], page: 0, totalPages: 0, totalElements: 0 };
  const fetcher = vi.fn().mockImplementation(async () => new Response(JSON.stringify(leave)));
  vi.stubGlobal('fetch', fetcher);
  const signal = new AbortController().signal;
  expect(await getUpcomingLeave('2026-12-22', 3, signal)).toEqual(leave);
  expect(fetcher).toHaveBeenLastCalledWith('/api/v1/employees/leave-requests/upcoming?asOf=2026-12-22&page=3', expect.objectContaining({ signal }));
});

it('requests a page of organization-wide expiring documents for a reference date', async () => {
  const documents = { asOf: '2026-12-23', dueBy: '2027-01-22', items: [], page: 0, totalPages: 0, totalElements: 0 };
  const fetcher = vi.fn().mockImplementation(async () => new Response(JSON.stringify(documents)));
  vi.stubGlobal('fetch', fetcher);
  const signal = new AbortController().signal;
  expect(await getExpiringDocuments('2026-12-23', 2, signal)).toEqual(documents);
  expect(fetcher).toHaveBeenLastCalledWith('/api/v1/employees/documents/expiring?asOf=2026-12-23&page=2', expect.objectContaining({ signal }));
});

it('requests a page of organization-wide due onboarding tasks for a reference date', async () => {
  const tasks = { asOf: '2026-12-24', dueBy: '2026-12-31', items: [], page: 0, totalPages: 0, totalElements: 0 };
  const fetcher = vi.fn().mockImplementation(async () => new Response(JSON.stringify(tasks)));
  vi.stubGlobal('fetch', fetcher);
  const signal = new AbortController().signal;
  expect(await getDueOnboardingTasks('2026-12-24', 4, signal)).toEqual(tasks);
  expect(fetcher).toHaveBeenLastCalledWith('/api/v1/employees/onboarding-tasks/due?asOf=2026-12-24&page=4', expect.objectContaining({ signal }));
});

it('requests a file for the applied filters and order without paging', async () => {
  const fetcher = vi.fn().mockImplementation(async () => new Response('synthetic,file'));
  vi.stubGlobal('fetch', fetcher);
  for (const [status, department] of [['', ''], ['ON_LEAVE', 'R&D + 50%']] as const) {
    const signal = new AbortController().signal;
    const file = await exportEmployees({ q: 'IT & HR+50%', status, department, size: 25, sortBy: 'name', direction: 'desc' }, signal);
    expect(await file.text()).toBe('synthetic,file');
    const [path, options] = fetcher.mock.calls.at(-1)!;
    const url = new URL(path, 'http://localhost');
    expect(url.pathname).toBe('/api/v1/employees/directory/export');
    expect(Object.fromEntries(url.searchParams)).toEqual({ q: 'IT & HR+50%', sortBy: 'name', direction: 'desc',
      ...(status && { status }), ...(department && { department }) });
    expect(options.signal).toBe(signal);
  }
});
