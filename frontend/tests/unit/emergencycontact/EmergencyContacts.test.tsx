import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import EmergencyContacts from '../../../src/features/employees/EmergencyContacts';
import { api } from '../../../src/lib/api';
vi.mock('../../../src/lib/api', () => ({ api: vi.fn() }));
const call = vi.mocked(api);
const path = '/api/v1/employees/7/emergency-contacts';
const alex = { id: 1, name: 'Alex Example', relationship: 'Sibling', phone: '+1 (555) 010-0199' };
const sam = { id: 2, name: 'Sam Example', relationship: 'Parent', phone: '555 0101' };
const listing = (...items: typeof alex[]) => ({ items, limit: 5 });
const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement;
const input = (name: string) => screen.getByLabelText(name) as HTMLInputElement;
const change = (name: string, value: string) => fireEvent.change(input(name), { target: { value } });
const fill = (name: string, relationship: string, phone: string) => {
  change('Contact name', name); change('Relationship', relationship); change('Contact phone', phone);
};
const writes = () => call.mock.calls.filter(([, options]) => options?.method);
function deferred() {
  let resolve!: (value: unknown) => void, reject!: (cause: unknown) => void;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
beforeEach(() => call.mockReset());
afterEach(cleanup);

it('lists contacts in server order with dialable links', async () => {
  call.mockResolvedValue(listing(alex, sam)); render(<EmergencyContacts employeeId={7} />);
  expect(screen.getByText('Loading emergency contacts…')).toBeTruthy();
  const link = await screen.findByRole('link', { name: '+1 (555) 010-0199' });
  expect(link.getAttribute('href')).toBe('tel:+15550100199');
  expect(screen.getAllByRole('listitem').map(item => item.querySelector('strong')!.textContent)).toEqual(['Alex Example', 'Sam Example']);
  expect(call).toHaveBeenCalledWith(path, expect.objectContaining({ signal: expect.any(AbortSignal) }));
});

it('requires every field, trims the new contact and ignores a second submission while saving', async () => {
  const save = deferred(); call.mockImplementation((_url, options) => options?.method ? save.promise : Promise.resolve(listing()));
  render(<EmergencyContacts employeeId={7} />); await screen.findByText('No emergency contacts recorded.');
  fill('Alex', ' ', '555 0100'); expect(button('Add contact').disabled).toBe(true);
  fill(' Alex Example ', ' Sibling ', ' 555 0100 '); expect(button('Add contact').disabled).toBe(false);
  const form = screen.getByRole('form', { name: 'Add emergency contact' });
  fireEvent.submit(form); fireEvent.submit(form);
  expect(writes()).toEqual([[path, { method: 'POST', body: JSON.stringify({ name: 'Alex Example', relationship: 'Sibling', phone: '555 0100' }) }]]);
  expect(button('Saving…').closest('fieldset')!.disabled).toBe(true);
  await act(async () => save.resolve(alex)); await screen.findByText('Emergency contact added.');
  expect([input('Contact name').value, input('Relationship').value, input('Contact phone').value]).toEqual(['', '', '']);
  expect(call.mock.calls.filter(([, options]) => !options?.method)).toHaveLength(2);
});

it('edits a contact and confirms before discarding a changed draft', async () => {
  call.mockResolvedValue(listing(alex, sam)); const confirm = vi.spyOn(window, 'confirm'); const user = userEvent.setup();
  render(<EmergencyContacts employeeId={7} />); await screen.findByText('Alex Example');
  change('Contact name', 'Draft'); confirm.mockReturnValueOnce(false);
  await user.click(button('Edit emergency contact Alex Example')); expect(input('Contact name').value).toBe('Draft');
  confirm.mockReturnValueOnce(true);
  await user.click(button('Edit emergency contact Alex Example')); expect(input('Contact name').value).toBe('Alex Example');
  expect(button('Remove emergency contact Sam Example').disabled).toBe(true);
  await user.click(button('Edit emergency contact Sam Example')); expect(input('Contact phone').value).toBe('555 0101');
  await user.click(button('Cancel contact edit')); expect(confirm).toHaveBeenCalledTimes(2);
  await user.click(button('Edit emergency contact Alex Example')); change('Relationship', 'Partner');
  await user.click(button('Save emergency contact')); await screen.findByText('Emergency contact updated.');
  expect(writes()).toEqual([[`${path}/1`, { method: 'PUT', body: JSON.stringify({ name: 'Alex Example', relationship: 'Partner', phone: '+1 (555) 010-0199' }) }]]);
  expect(screen.getByRole('form', { name: 'Add emergency contact' })).toBeTruthy();
});

it.each([[new Error('Phone rejected'), 'Phone rejected'], [null, 'Unable to save emergency contact.']])(
  'keeps the draft after a failed save and supports retry: %s', async (cause, message) => {
    let failed = false;
    call.mockImplementation((_url, options) => {
      if (!options?.method) return Promise.resolve(listing());
      if (failed) return Promise.resolve(alex);
      failed = true; return Promise.reject(cause);
    });
    const user = userEvent.setup(); render(<EmergencyContacts employeeId={7} />); await screen.findByText('No emergency contacts recorded.');
    fill('Alex', 'Sibling', '555 0100'); await user.click(button('Add contact'));
    expect((await screen.findByRole('alert')).textContent).toContain(message); expect(input('Contact phone').value).toBe('555 0100');
    await user.click(button('Add contact')); await screen.findByText('Emergency contact added.'); expect(screen.queryByRole('alert')).toBeNull();
  });

it('removes only after confirmation, once, and reports a failed removal', async () => {
  const removal = deferred(); let attempts = 0;
  call.mockImplementation((_url, options) => {
    if (!options?.method) return Promise.resolve(listing(alex));
    return ++attempts === 1 ? Promise.reject(null) : removal.promise;
  });
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false); render(<EmergencyContacts employeeId={7} />);
  const remove = await screen.findByRole('button', { name: 'Remove emergency contact Alex Example' });
  fireEvent.click(remove); expect(writes()).toHaveLength(0);
  confirm.mockReturnValue(true); fireEvent.click(remove);
  expect((await screen.findByRole('alert')).textContent).toContain('Unable to remove emergency contact.');
  // Both clicks arrive before React commits the disabled state.
  act(() => { remove.click(); remove.click(); }); expect(writes()).toHaveLength(2);
  await act(async () => removal.resolve(undefined)); await screen.findByText('Emergency contact removed.');
  expect(writes()[1]).toEqual([`${path}/1`, { method: 'DELETE' }]);
});

it('explains the limit, and still allows editing at the limit', async () => {
  const five = [1, 2, 3, 4, 5].map(id => ({ ...sam, id, name: `Contact ${id}` }));
  call.mockResolvedValue(listing(...five)); render(<EmergencyContacts employeeId={7} />);
  await screen.findByText('The limit of 5 emergency contacts is reached. Remove one to add another.');
  expect(screen.queryByRole('form')).toBeNull();
  await userEvent.click(button('Edit emergency contact Contact 3'));
  expect(screen.getByRole('form', { name: 'Edit emergency contact' })).toBeTruthy();
});

it.each([[new Error('Server offline'), 'Server offline'], [null, 'Unable to load emergency contacts.']])(
  'hides old numbers when a refresh fails and recovers: %s', async (cause, message) => {
    call.mockResolvedValueOnce(listing(alex)).mockResolvedValueOnce(undefined).mockRejectedValueOnce(cause).mockResolvedValue(listing(sam));
    vi.spyOn(window, 'confirm').mockReturnValue(true); render(<EmergencyContacts employeeId={7} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove emergency contact Alex Example' }));
    expect((await screen.findByRole('alert')).textContent).toContain(message); expect(screen.queryByText('Alex Example')).toBeNull();
    await userEvent.click(button('Refresh contacts')); await screen.findByText('Sam Example'); expect(screen.queryByRole('alert')).toBeNull();
  });

it('ignores responses for an employee that is no longer shown', async () => {
  const first = deferred(), second = deferred();
  call.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise).mockResolvedValue(listing(sam));
  const view = render(<EmergencyContacts employeeId={7} />);
  view.rerender(<EmergencyContacts employeeId={8} />); view.rerender(<EmergencyContacts employeeId={9} />);
  await screen.findByText('Sam Example');
  await act(async () => { first.resolve(listing(alex)); second.reject(new Error('late')); });
  expect(screen.queryByText('Alex Example')).toBeNull(); expect(screen.queryByRole('alert')).toBeNull();
});
