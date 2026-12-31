import { useEffect, useState } from 'react';
import { api } from '../../lib/api';

type LeaveType = 'ANNUAL' | 'PERSONAL' | 'UNPAID';
interface TypeTotal { type: LeaveType; pendingRequests: number; pendingCalendarDays: number }
interface Summary { types: TypeTotal[]; pendingRequests: number; pendingCalendarDays: number }
const labels: Record<LeaveType, string> = { ANNUAL: 'Annual', PERSONAL: 'Personal', UNPAID: 'Unpaid' };
const count = (value: number, singular: string) => `${value} ${singular}${value === 1 ? '' : 's'}`;
const describe = (requests: number, days: number) => `${count(requests, 'pending request')}, ${count(days, 'calendar day')}`;

/** Pending leave totals by type. Independent of list filters; refreshKey reloads after leave changes. */
export default function LeaveSummary({ employeeId, refreshKey }: { employeeId: number; refreshKey: number }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setSummary(null); setError('');
    api<Summary>(`/api/v1/employees/${employeeId}/leave-requests/summary`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setSummary(result); })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load pending leave totals.');
      });
    return () => controller.abort();
  }, [employeeId, refreshKey, retry]);
  return <section aria-labelledby="leave-summary-heading">
    <h3 id="leave-summary-heading">Pending leave totals</h3>
    <p className="muted">All pending requests for this employee, regardless of the filters below. Cancelled requests are excluded; calendar days include weekends and holidays.</p>
    {error ? <p role="alert" className="error">Pending leave totals could not be loaded: {error}{' '}
      <button type="button" onClick={() => setRetry(value => value + 1)}>Retry pending totals</button></p>
      : !summary ? <p role="status">Loading pending leave totals…</p>
      : <ul aria-label="Pending leave by type">
        {summary.types.map(total => <li key={total.type}><strong>{labels[total.type]}:</strong> {describe(total.pendingRequests, total.pendingCalendarDays)}</li>)}
        <li><strong>All pending leave:</strong> {describe(summary.pendingRequests, summary.pendingCalendarDays)}</li>
      </ul>}
  </section>;
}
