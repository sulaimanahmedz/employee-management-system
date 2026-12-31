import { useEffect, useRef, useState } from 'react';
import { exportEmployees } from './api';
import { localDate } from './DocumentExpirySummary';
import type { DirectoryFilters } from './types';

interface Props {
  /** The applied directory filters, not the unsaved form values. */
  filters: DirectoryFilters;
  disabled: boolean;
}

function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The browser reads the URL after the click returns, so release it later.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Downloads every employee matching the applied directory filters as a CSV file. */
export default function DirectoryExport({ filters, disabled }: Props) {
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const controller = useRef<AbortController | null>(null);
  // Changed filters or leaving the directory (including sign-out) cancel the export and clear its outcome.
  useEffect(() => () => {
    controller.current?.abort();
    setExporting(false); setError(''); setNotice('');
  }, [filters]);

  async function exportDirectory() {
    const current = new AbortController();
    controller.current = current;
    setExporting(true); setError(''); setNotice('');
    try {
      const file = await exportEmployees(filters, current.signal);
      if (current.signal.aborted) return;
      const name = `employee-directory-${localDate(new Date())}.csv`;
      saveFile(file, name);
      setNotice(`Exported ${name}.`);
    } catch (cause) {
      if (!current.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to export the directory.');
    } finally { if (!current.signal.aborted) setExporting(false); }
  }

  return <div>
    <button type="button" disabled={disabled || exporting} onClick={exportDirectory}>{exporting ? 'Exporting…' : 'Export to CSV'}</button>
    <p className="muted">Downloads every employee matching the applied filters, on all pages. The file contains personal data; store and share it accordingly.</p>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <p className="error" role="alert">Directory could not be exported: {error}</p>}
  </div>;
}
