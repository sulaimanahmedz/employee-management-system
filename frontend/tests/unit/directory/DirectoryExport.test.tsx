import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import DirectoryExport from '../../../src/features/employees/DirectoryExport';
import { exportEmployees } from '../../../src/features/employees/api';
import type { DirectoryFilters } from '../../../src/features/employees/types';
vi.mock('../../../src/features/employees/api', () => ({ exportEmployees: vi.fn() }));
const load = vi.mocked(exportEmployees);
const filters: DirectoryFilters = { q: 'lead', status: 'ACTIVE', department: 'IT', size: 25, sortBy: 'name', direction: 'desc' };
const createUrl = vi.fn(() => 'blob:synthetic'), revokeUrl = vi.fn();
let clicked: { href: string; download: string }[];
const button = () => screen.getByRole<HTMLButtonElement>('button');
const press = async () => { await act(async () => { fireEvent.click(button()); }); };

beforeEach(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 30, 9) });
  load.mockReset(); createUrl.mockClear(); revokeUrl.mockClear(); clicked = [];
  Object.assign(URL, { createObjectURL: createUrl, revokeObjectURL: revokeUrl });
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push({ href: this.href, download: this.download });
  });
});
afterEach(() => {
  cleanup(); vi.useRealTimers();
  Reflect.deleteProperty(URL, 'createObjectURL'); Reflect.deleteProperty(URL, 'revokeObjectURL');
});

it('exports the applied filters once, saves a dated file and releases it later', async () => {
  let finish!: (file: Blob) => void;
  load.mockReturnValue(new Promise(resolve => { finish = resolve; }));
  render(<DirectoryExport filters={filters} disabled={false} />);
  await press();
  expect(button().textContent).toBe('Exporting…');
  expect(button().disabled).toBe(true);
  await press();
  expect(load).toHaveBeenCalledOnce();
  expect(load).toHaveBeenCalledWith(filters, expect.any(AbortSignal));
  const file = new Blob(['synthetic']);
  await act(async () => finish(file));
  expect(createUrl).toHaveBeenCalledWith(file);
  expect(clicked).toEqual([{ href: 'blob:synthetic', download: 'employee-directory-2026-12-30.csv' }]);
  expect(screen.getByRole('status').textContent).toBe('Exported employee-directory-2026-12-30.csv.');
  expect(button().disabled).toBe(false);
  expect(revokeUrl).not.toHaveBeenCalled();
  vi.runAllTimers();
  expect(revokeUrl).toHaveBeenCalledWith('blob:synthetic');
});

it('reports failures without saving a file and clears the message on the next attempt', async () => {
  load.mockRejectedValueOnce(new Error('Too many employees')).mockRejectedValueOnce('unknown').mockResolvedValueOnce(new Blob());
  render(<DirectoryExport filters={filters} disabled={false} />);
  await press();
  expect(screen.getByRole('alert').textContent).toBe('Directory could not be exported: Too many employees');
  await press();
  expect(screen.getByRole('alert').textContent).toContain('Unable to export the directory.');
  expect(clicked).toEqual([]);
  await press();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(clicked).toHaveLength(1);
});

it('clears an outcome that no longer describes the applied filters', async () => {
  load.mockRejectedValueOnce(new Error('Too many employees')).mockResolvedValueOnce(new Blob());
  const view = render(<DirectoryExport filters={filters} disabled={false} />);
  await press();
  view.rerender(<DirectoryExport filters={{ ...filters, q: '' }} disabled={false} />);
  expect(screen.queryByRole('alert')).toBeNull();
  await press();
  expect(screen.getByRole('status')).toBeTruthy();
  view.rerender(<DirectoryExport filters={filters} disabled={false} />);
  expect(screen.queryByRole('status')).toBeNull();
});

it.each(['resolves', 'rejects'])('cancels an export when filters change and ignores it when it later %s', async outcome => {
  let resolve!: (file: Blob) => void, reject!: (cause: Error) => void;
  load.mockReturnValueOnce(new Promise((ok, fail) => { resolve = ok; reject = fail; })).mockReturnValueOnce(new Promise(() => {}));
  const view = render(<DirectoryExport filters={filters} disabled={false} />);
  await press();
  view.rerender(<DirectoryExport filters={{ ...filters, status: '' }} disabled={false} />);
  expect(load.mock.calls[0][1]!.aborted).toBe(true);
  expect(button().disabled).toBe(false);
  await press();
  await act(async () => { if (outcome === 'resolves') resolve(new Blob()); else reject(new Error('aborted')); });
  expect(clicked).toEqual([]);
  expect(screen.queryByRole('alert')).toBeNull();
  expect(button().textContent).toBe('Exporting…');
  view.unmount();
  expect(load.mock.calls[1][1]!.aborted).toBe(true);
});

it('is unavailable while the directory disables it', async () => {
  render(<DirectoryExport filters={filters} disabled />);
  await press();
  expect(load).not.toHaveBeenCalled();
});
