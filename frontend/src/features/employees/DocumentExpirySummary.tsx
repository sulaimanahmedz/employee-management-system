import { useEffect, useState } from 'react';
import { api } from '../../lib/api';

interface Summary { asOf: string; dueBy: string; expired: number; dueSoon: number; later: number; noExpiryDate: number; total: number }
const pad = (value: number, length: number) => String(value).padStart(length, '0');
/** The viewer's local calendar date (YYYY-MM-DD), so "expired" matches the date the user sees. */
export const localDate = (now: Date) => `${pad(now.getFullYear(), 4)}-${pad(now.getMonth() + 1, 2)}-${pad(now.getDate(), 2)}`;
const records = (value: number) => `${value} record${value === 1 ? '' : 's'}`;

/** Document expiry status counts. Independent of register filters; refreshKey reloads after document changes. */
export default function DocumentExpirySummary({ employeeId, refreshKey }: { employeeId: number; refreshKey: number }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setSummary(null); setError('');
    api<Summary>(`/api/v1/employees/${employeeId}/documents/summary?asOf=${localDate(new Date())}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setSummary(result); })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load document expiry status.');
      });
    return () => controller.abort();
  }, [employeeId, refreshKey, retry]);
  return <section aria-labelledby="document-expiry-heading">
    <h3 id="document-expiry-heading">Document expiry status</h3>
    {error ? <p role="alert" className="error">Document expiry status could not be loaded: {error}{' '}
      <button type="button" onClick={() => setRetry(value => value + 1)}>Retry expiry status</button></p>
      : !summary ? <p role="status">Loading document expiry status…</p>
      : <>
        <p className="muted">All document records for this employee as of <time dateTime={summary.asOf}>{summary.asOf}</time>, regardless
          of the filters below. Due soon means expiring from that date through <time dateTime={summary.dueBy}>{summary.dueBy}</time>.</p>
        <ul aria-label="Documents by expiry status">
          <li><strong>Expired:</strong> {records(summary.expired)}</li>
          <li><strong>Due within 30 days:</strong> {records(summary.dueSoon)}</li>
          <li><strong>Expiring later:</strong> {records(summary.later)}</li>
          <li><strong>No expiry date:</strong> {records(summary.noExpiryDate)}</li>
          <li><strong>All documents:</strong> {records(summary.total)}</li>
        </ul>
        {summary.expired > 0 && <p className="error">{records(summary.expired)} expired. Review and update or remove outdated metadata.</p>}
      </>}
  </section>;
}
