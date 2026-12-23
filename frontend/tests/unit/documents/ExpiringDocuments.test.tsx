import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ExpiringDocuments from '../../../src/features/employees/ExpiringDocuments';
import { getExpiringDocuments } from '../../../src/features/employees/api';
import { localDate } from '../../../src/features/employees/DocumentExpirySummary';
import type { ExpiringDocumentsPage } from '../../../src/features/employees/types';
vi.mock('../../../src/features/employees/api', () => ({ getExpiringDocuments: vi.fn() }));
const call = vi.mocked(getExpiringDocuments);
const item = { documentId: 1, employeeId: 11, firstName: 'Synthetic', lastName: 'One', department: 'Finance', name: 'Work permit', category: 'CONTRACT' as const,
  expiresOn: '2026-12-22', expired: true };
const documents = (over: Partial<ExpiringDocumentsPage> = {}): ExpiringDocumentsPage =>
  ({ asOf: '2026-12-23', dueBy: '2027-01-22', items: [item], page: 0, totalPages: 1, totalElements: 1, ...over });
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (reason: unknown) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
const view = (refreshKey = 0, disabled = false, onSelect: (id: number) => void = () => {}) =>
  <ExpiringDocuments refreshKey={refreshKey} disabled={disabled} onSelect={onSelect} />;
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const cells = () => screen.getAllByRole('row').slice(1).map(row => within(row).getAllByRole('cell').map(cell => cell.textContent));
beforeEach(() => call.mockReset());
afterEach(cleanup);

it('shows loading, then each document with owner, category, expiry date and status for the local date', async () => {
  const load = deferred<ExpiringDocumentsPage>(); call.mockReturnValueOnce(load.promise); render(view());
  expect(screen.getByRole('status').textContent).toBe('Loading expiring documents…');
  expect(call).toHaveBeenCalledWith(localDate(new Date()), 0, expect.any(AbortSignal));
  await act(async () => load.resolve(documents({ totalElements: 3, items: [item,
    { ...item, documentId: 2, category: 'CERTIFICATE', expiresOn: '2026-12-23', expired: false },
    { ...item, documentId: 3, name: 'Handbook', category: 'OTHER', expiresOn: '2027-01-22', expired: false }] })));
  expect(cells()).toEqual([
    ['Finance', 'Work permit', 'Contract', '2026-12-22', 'Expired'],
    ['Finance', 'Work permit', 'Certificate', '2026-12-23', 'Due soon'],
    ['Finance', 'Handbook', 'Other', '2027-01-22', 'Due soon']]);
  expect(screen.getByText(/regardless of the directory filters/).textContent).toMatch(/expired before 2026-12-23 or\s+expire by 2027-01-22/);
  expect(screen.queryByRole('status')).toBeNull(); expect(screen.queryByRole('group')).toBeNull();
});

it('opens the selected employee and blocks selection while disabled', async () => {
  call.mockResolvedValue(documents()); const onSelect = vi.fn(); const user = userEvent.setup();
  const { rerender } = render(view(0, true, onSelect)); const name = 'Synthetic One: open profile from expiring documents';
  await screen.findByRole('table'); expect(button(name).disabled).toBe(true);
  rerender(view(0, false, onSelect)); await user.click(button(name));
  expect(onSelect).toHaveBeenCalledExactlyOnceWith(11); expect(call).toHaveBeenCalledTimes(1);
});

it('pages through results and returns to the last page when later pages have emptied', async () => {
  const pageOf = (page: number, totalPages: number) => documents({ page, totalPages, totalElements: totalPages * 10, items: [{ ...item, lastName: `P${page}` }] });
  call.mockResolvedValueOnce(pageOf(0, 3)).mockResolvedValueOnce(pageOf(1, 3)).mockResolvedValueOnce(pageOf(2, 3))
    .mockResolvedValueOnce(documents({ items: [], page: 2, totalPages: 2, totalElements: 20 })).mockResolvedValueOnce(pageOf(1, 2)).mockResolvedValueOnce(pageOf(0, 2));
  const user = userEvent.setup(); const { rerender } = render(view());
  await screen.findByText('Page 1 of 3'); expect(screen.getByText('30 records')).toBeTruthy(); expect(button('Previous').disabled).toBe(true);
  await user.click(button('Next')); await screen.findByText('Page 2 of 3');
  await user.click(button('Next')); await screen.findByText('Page 3 of 3'); expect(button('Next').disabled).toBe(true);
  rerender(view(1)); await screen.findByText('Page 2 of 2');
  expect(call.mock.calls.map(args => args[1])).toEqual([0, 1, 2, 2, 1]);
  await user.click(button('Previous')); await screen.findByText('Page 1 of 2');
});

it('explains that nothing needs renewal without a table or paging', async () => {
  call.mockResolvedValueOnce(documents({ items: [], totalPages: 0, totalElements: 0 })); render(view());
  await screen.findByText('No expired or soon-to-expire documents.');
  expect(screen.queryByRole('table')).toBeNull(); expect(screen.queryByRole('group')).toBeNull();
});

it.each([new Error('Forbidden'), 'unexpected'])('reports failures without stale rows and retries: %s', async cause => {
  call.mockResolvedValueOnce(documents()).mockRejectedValueOnce(cause).mockResolvedValueOnce(documents());
  const user = userEvent.setup(); const { rerender } = render(view());
  await screen.findByRole('table'); rerender(view(1));
  expect((await screen.findByRole('alert')).textContent).toContain(
    `Expiring documents could not be loaded: ${cause instanceof Error ? cause.message : 'Unable to load expiring documents.'}`);
  expect(screen.queryByRole('table')).toBeNull();
  await user.click(button('Retry expiring documents'));
  await screen.findByRole('table'); expect(screen.queryByRole('alert')).toBeNull(); expect(call).toHaveBeenCalledTimes(3);
});

it.each(['resolve', 'reject'])('ignores an abandoned request that later %ss', async outcome => {
  const old = deferred<ExpiringDocumentsPage>(); call.mockReturnValueOnce(old.promise).mockResolvedValueOnce(documents());
  const { rerender } = render(view()); const signal = call.mock.calls[0][2]!; rerender(view(1));
  expect(signal.aborted).toBe(true); await screen.findByText('Synthetic One');
  await act(async () => { if (outcome === 'resolve') old.resolve(documents({ items: [{ ...item, lastName: 'Stale' }] })); else old.reject(new Error('stale')); });
  expect(screen.queryByText('Synthetic Stale')).toBeNull(); expect(screen.queryByRole('alert')).toBeNull();
});
