import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import DepartmentHeadcounts from '../../../src/features/employees/DepartmentHeadcounts';
import { getDepartmentHeadcounts } from '../../../src/features/employees/api';
import type { DepartmentHeadcount } from '../../../src/features/employees/types';
vi.mock('../../../src/features/employees/api', () => ({ getDepartmentHeadcounts: vi.fn() }));
const onSelect = vi.fn();
const call = vi.mocked(getDepartmentHeadcounts);
const rows: DepartmentHeadcount[] = [
  { department: 'Engineering', total: 3, active: 1, onLeave: 1, inactive: 1 },
  { department: 'Finance', total: 1, active: 1, onLeave: 0, inactive: 0 },
];
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (reason: unknown) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
const cells = (department: string) => within(screen.getByRole('row', { name: new RegExp(`^${department} `) })).getAllByRole('cell').map(cell => cell.textContent);
beforeEach(() => { call.mockReset(); onSelect.mockReset(); });
afterEach(cleanup);

it('shows loading, then each department row with accessible singular and plural counts', async () => {
  const load = deferred<DepartmentHeadcount[]>(); call.mockReturnValueOnce(load.promise); render(<DepartmentHeadcounts refreshKey={0} disabled={false} onSelect={onSelect} />);
  expect(screen.getByRole('status').textContent).toBe('Loading department headcount…');
  expect(call).toHaveBeenCalledWith(expect.any(AbortSignal));
  await act(async () => load.resolve(rows));
  expect(screen.getByRole('table', { name: 'Employees by department' })).toBeTruthy();
  expect(screen.getAllByRole('columnheader').map(cell => cell.textContent)).toEqual(['Department', 'Total', 'Active', 'On leave', 'Inactive']);
  expect(screen.getByRole('rowheader', { name: 'Engineering' })).toBeTruthy();
  expect(cells('Engineering')).toEqual(['3', '1', '1', '1']);
  expect(cells('Finance')).toEqual(['1', '1', '0', '0']);
  expect(screen.getByLabelText('Engineering total: 3 employees')).toBeTruthy();
  expect(screen.getByLabelText('Finance active: 1 employee')).toBeTruthy();
  expect(screen.getByLabelText('Finance on leave: 0 employees')).toBeTruthy();
  expect(screen.getByLabelText('Engineering inactive: 1 employee')).toBeTruthy();
  expect(screen.getByText(/regardless of the/).textContent).toContain('Names that differ only by capitalization are counted separately.');
  expect(screen.queryByRole('status')).toBeNull();
});

it('passes the exact stored department name when a row is selected and blocks selection while disabled', async () => {
  call.mockResolvedValue([{ department: 'R&D', total: 1, active: 1, onLeave: 0, inactive: 0 }, { department: 'r&d', total: 1, active: 0, onLeave: 0, inactive: 1 }]);
  const user = userEvent.setup(); const { rerender } = render(<DepartmentHeadcounts refreshKey={0} disabled={false} onSelect={onSelect} />);
  const select = await screen.findByRole('button', { name: 'r&d' });
  expect(document.getElementById(select.getAttribute('aria-describedby')!)!.textContent).toBe('Select a department to list its employees in the directory below.');
  await user.click(select); expect(onSelect.mock.calls).toEqual([['r&d']]);
  await user.click(screen.getByRole('button', { name: 'R&D' })); expect(onSelect).toHaveBeenLastCalledWith('R&D');
  rerender(<DepartmentHeadcounts refreshKey={0} disabled onSelect={onSelect} />);
  await user.click(screen.getByRole('button', { name: 'R&D' })); expect(onSelect).toHaveBeenCalledTimes(2);
  expect(call).toHaveBeenCalledTimes(1);
});

it('explains an empty organization and reloads when the refresh key changes', async () => {
  call.mockResolvedValueOnce([]).mockResolvedValueOnce(rows);
  const { rerender } = render(<DepartmentHeadcounts refreshKey={0} disabled={false} onSelect={onSelect} />);
  await screen.findByText('No departments yet. Departments appear when employees are added.');
  expect(screen.queryByRole('table')).toBeNull();
  rerender(<DepartmentHeadcounts refreshKey={1} disabled={false} onSelect={onSelect} />);
  await waitFor(() => expect(cells('Finance')).toEqual(['1', '1', '0', '0']));
  expect(screen.queryByText(/No departments yet/)).toBeNull(); expect(call).toHaveBeenCalledTimes(2);
});

it.each([new Error('Forbidden'), 'unexpected'])('reports failures without stale rows and retries: %s', async cause => {
  call.mockResolvedValueOnce(rows).mockRejectedValueOnce(cause).mockResolvedValueOnce(rows);
  const user = userEvent.setup(); const { rerender } = render(<DepartmentHeadcounts refreshKey={0} disabled={false} onSelect={onSelect} />);
  await screen.findByRole('table'); rerender(<DepartmentHeadcounts refreshKey={1} disabled={false} onSelect={onSelect} />);
  expect((await screen.findByRole('alert')).textContent).toContain(
    `Department headcount could not be loaded: ${cause instanceof Error ? cause.message : 'Unable to load department headcount.'}`);
  expect(screen.queryByRole('table')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Retry department headcount' }));
  await screen.findByRole('table'); expect(screen.queryByRole('alert')).toBeNull(); expect(call).toHaveBeenCalledTimes(3);
});

it.each(['resolve', 'reject'])('ignores an abandoned request that later %ss', async outcome => {
  const old = deferred<DepartmentHeadcount[]>(); call.mockReturnValueOnce(old.promise).mockResolvedValueOnce(rows);
  const { rerender } = render(<DepartmentHeadcounts refreshKey={0} disabled={false} onSelect={onSelect} />);
  const signal = call.mock.calls[0][0]!; rerender(<DepartmentHeadcounts refreshKey={1} disabled={false} onSelect={onSelect} />);
  expect(signal.aborted).toBe(true);
  await waitFor(() => expect(cells('Engineering')).toEqual(['3', '1', '1', '1']));
  await act(async () => { if (outcome === 'resolve') old.resolve([{ department: 'Stale', total: 9, active: 9, onLeave: 0, inactive: 0 }]); else old.reject(new Error('stale')); });
  expect(screen.queryByText('Stale')).toBeNull(); expect(screen.queryByRole('alert')).toBeNull();
});
