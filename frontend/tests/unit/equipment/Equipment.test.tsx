import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Equipment from '../../../src/features/employees/Equipment';
import { api } from '../../../src/lib/api';
vi.mock('../../../src/lib/api', () => ({ api: vi.fn() }));
const call = vi.mocked(api);
const path = '/api/v1/employees/7/equipment';
const laptop = { id: 1, name: 'Laptop', assetTag: 'LT-1', issuedOn: '2026-12-01', returnedOn: null as string | null };
const phone = { id: 2, name: 'Phone', assetTag: 'PH-1', issuedOn: '2026-11-01', returnedOn: '2026-11-20' };
const listing = (items: typeof laptop[], page = 0, totalPages = 1) =>
  ({ items, page, totalPages, totalElements: items.length, outstanding: items.filter(item => !item.returnedOn).length });
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const input = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const change = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const writes = () => call.mock.calls.filter(([, options]) => options?.method);
const reads = () => call.mock.calls.filter(([, options]) => !options?.method).map(([url]) => url);
function deferred() {
  let resolve!: (value: unknown) => void, reject!: (cause: unknown) => void;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
beforeEach(() => { call.mockReset(); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it('shows what is out and offers a return only for those items', async () => {
  call.mockResolvedValue(listing([laptop, phone])); render(<Equipment employeeId={7} />);
  expect(screen.getByText('Loading equipment…')).toBeTruthy();
  await screen.findByText('1 item to be returned');
  expect(screen.getAllByRole('listitem').map(item => item.querySelector('.document-meta')!.textContent)).toEqual([
    'Asset tag LT-1 — issued 2026-12-01', 'Asset tag PH-1 — issued 2026-11-01, returned 2026-11-20']);
  expect(button('Record return of Laptop LT-1')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Record return of Phone PH-1' })).toBeNull();
  expect(screen.queryByRole('navigation')).toBeNull();
  expect(call).toHaveBeenCalledWith(`${path}?page=0`, expect.objectContaining({ signal: expect.any(AbortSignal) }));
});

it('defaults dates to the local calendar day, not the UTC day', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2027-01-01T20:30:00Z') });
  vi.spyOn(Date.prototype, 'getTimezoneOffset').mockReturnValue(-330);
  call.mockResolvedValue(listing([laptop])); render(<Equipment employeeId={7} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Record return of Laptop LT-1' }));
  expect(input('Returned on').value).toBe('2027-01-02'); expect(input('Returned on').min).toBe('2026-12-01');
  fireEvent.click(button('Cancel return')); expect(input('Issued on').value).toBe('2027-01-02');
});

it('requires a name and tag, trims them and ignores a second submission while saving', async () => {
  const save = deferred(); call.mockImplementation((_url, options) => options?.method ? save.promise : Promise.resolve(listing([])));
  render(<Equipment employeeId={7} />); await screen.findByText('No equipment recorded.');
  change('Asset tag', 'LT-1'); expect(button('Issue item').disabled).toBe(true);
  change('Equipment name', ' Laptop '); change('Asset tag', ' '); expect(button('Issue item').disabled).toBe(true);
  change('Asset tag', ' LT-1 '); change('Issued on', '2026-12-01'); expect(button('Issue item').disabled).toBe(false);
  const form = screen.getByRole('form', { name: 'Issue equipment' });
  fireEvent.submit(form); fireEvent.submit(form);
  expect(writes()).toEqual([[path, { method: 'POST', body: JSON.stringify({ name: 'Laptop', assetTag: 'LT-1', issuedOn: '2026-12-01' }) }]]);
  expect(button('Saving…').closest('fieldset')!.disabled).toBe(true);
  await act(async () => save.resolve(laptop)); await screen.findByText('Equipment issued.');
  expect([input('Equipment name').value, input('Asset tag').value]).toEqual(['', '']); expect(reads()).toHaveLength(2);
});

it.each([[new Error('Tag is out'), 'Tag is out'], [null, 'Unable to issue equipment.']])(
  'keeps the draft after a failed issue and supports retry: %s', async (cause, message) => {
    let failed = false;
    call.mockImplementation((_url, options) => {
      if (!options?.method) return Promise.resolve(listing([]));
      if (failed) return Promise.resolve(laptop);
      failed = true; return Promise.reject(cause);
    });
    render(<Equipment employeeId={7} />); await screen.findByText('No equipment recorded.');
    change('Equipment name', 'Laptop'); change('Asset tag', 'LT-1'); await userEvent.click(button('Issue item'));
    expect((await screen.findByRole('alert')).textContent).toContain(message); expect(input('Asset tag').value).toBe('LT-1');
    await userEvent.click(button('Issue item')); await screen.findByText('Equipment issued.'); expect(screen.queryByRole('alert')).toBeNull();
  });

it('records a return without losing an unfinished issue, and keeps the date after a failure', async () => {
  let attempts = 0; const save = deferred();
  call.mockImplementation((_url, options) => !options?.method ? Promise.resolve(listing([laptop, phone]))
    : ++attempts === 1 ? Promise.reject(null) : save.promise);
  render(<Equipment employeeId={7} />); const start = await screen.findByRole('button', { name: 'Record return of Laptop LT-1' });
  change('Equipment name', 'Monitor'); fireEvent.click(start);
  expect(screen.getByText('Record return of Laptop (LT-1)')).toBeTruthy(); expect(button('Remove entry for Phone PH-1').disabled).toBe(true);
  change('Returned on', '2026-12-20'); fireEvent.click(button('Save return'));
  expect((await screen.findByRole('alert')).textContent).toContain('Unable to record the return.');
  expect(input('Returned on').value).toBe('2026-12-20');
  fireEvent.click(button('Save return')); expect(button('Saving…')).toBeTruthy();
  await act(async () => save.resolve(laptop)); await screen.findByText('Return recorded.');
  expect(writes()[1]).toEqual([`${path}/1/return`, { method: 'PUT', body: JSON.stringify({ returnedOn: '2026-12-20' }) }]);
  expect(input('Equipment name').value).toBe('Monitor');
});

it('removes only after confirmation, once, and reports a failed removal', async () => {
  const removal = deferred(); let attempts = 0;
  call.mockImplementation((_url, options) => !options?.method ? Promise.resolve(listing([laptop]))
    : ++attempts === 1 ? Promise.reject(null) : removal.promise);
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false); render(<Equipment employeeId={7} />);
  const remove = await screen.findByRole('button', { name: 'Remove entry for Laptop LT-1' });
  fireEvent.click(remove); expect(writes()).toHaveLength(0);
  confirm.mockReturnValue(true); fireEvent.click(remove);
  expect((await screen.findByRole('alert')).textContent).toContain('Unable to remove the equipment entry.');
  // Both clicks arrive before React commits the disabled state.
  act(() => { remove.click(); remove.click(); }); expect(writes()).toHaveLength(2);
  await act(async () => removal.resolve(undefined)); await screen.findByText('Equipment entry removed.');
  expect(writes()[1]).toEqual([`${path}/1`, { method: 'DELETE' }]);
});

it('pages through entries and steps back when the last page empties', async () => {
  let removed = false;
  call.mockImplementation((url, options) => {
    if (options?.method) { removed = true; return Promise.resolve(undefined); }
    if (url.endsWith('page=0')) return Promise.resolve(listing([laptop], 0, removed ? 1 : 2));
    return Promise.resolve(removed ? listing([], 1, 1) : listing([phone], 1, 2));
  });
  vi.spyOn(window, 'confirm').mockReturnValue(true); render(<Equipment employeeId={7} />);
  await screen.findByText('Page 1 of 2'); expect(button('Previous equipment').disabled).toBe(true);
  await userEvent.click(button('Next equipment')); await screen.findByText('Page 2 of 2');
  expect(screen.getByText('0 items to be returned')).toBeTruthy(); expect(button('Next equipment').disabled).toBe(true);
  await userEvent.click(button('Previous equipment')); await screen.findByText('Page 1 of 2');
  await userEvent.click(button('Next equipment'));
  await userEvent.click(await screen.findByRole('button', { name: 'Remove entry for Phone PH-1' }));
  await screen.findByText('Laptop'); expect(screen.queryByRole('navigation')).toBeNull();
  expect(reads().slice(-2)).toEqual([`${path}?page=1`, `${path}?page=0`]);
});

it.each([[new Error('Server offline'), 'Server offline'], [null, 'Unable to load equipment.']])(
  'hides the old list when a read fails and recovers: %s', async (cause, message) => {
    call.mockResolvedValueOnce(listing([laptop], 0, 2)).mockRejectedValueOnce(cause).mockResolvedValue(listing([phone], 1, 2));
    render(<Equipment employeeId={7} />); await userEvent.click(await screen.findByRole('button', { name: 'Next equipment' }));
    expect((await screen.findByRole('alert')).textContent).toContain(message); expect(screen.queryByText('Laptop')).toBeNull();
    await userEvent.click(button('Refresh equipment')); await screen.findByText('Phone'); expect(screen.queryByRole('alert')).toBeNull();
    expect(reads()).toEqual([`${path}?page=0`, `${path}?page=1`, `${path}?page=1`]);
  });

it('ignores responses for an employee that is no longer shown', async () => {
  const first = deferred(), second = deferred();
  call.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockResolvedValue(listing([phone]));
  const view = render(<Equipment employeeId={7} />);
  view.rerender(<Equipment employeeId={8} />); view.rerender(<Equipment employeeId={9} />);
  await screen.findByText('Phone');
  await act(async () => { first.resolve(listing([laptop])); second.reject(new Error('late')); });
  expect(screen.queryByText('Laptop')).toBeNull(); expect(screen.queryByRole('alert')).toBeNull();
});
