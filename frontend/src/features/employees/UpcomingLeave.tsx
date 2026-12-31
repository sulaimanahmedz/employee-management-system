import { useEffect, useState } from 'react';
import { getUpcomingLeave } from './api';
import { localDate } from './DocumentExpirySummary';
import type { UpcomingLeavePage } from './types';

interface Props {
  refreshKey: number;
  disabled: boolean;
  onSelect: (employeeId: number) => void;
}

const typeLabels = { ANNUAL: 'Annual', PERSONAL: 'Personal', UNPAID: 'Unpaid' };
const days = (value: number) => `${value} calendar day${value === 1 ? '' : 's'}`;

/** Pending leave across the organization from today through 14 days later. refreshKey reloads after directory changes. */
export default function UpcomingLeave({ refreshKey, disabled, onSelect }: Props) {
  const [result, setResult] = useState<UpcomingLeavePage | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setResult(null); setError('');
    getUpcomingLeave(localDate(new Date()), page, controller.signal)
      .then(value => {
        if (controller.signal.aborted) return;
        // Cancelled or edited leave may have emptied the requested last page.
        const lastPage = Math.max(0, value.totalPages - 1);
        if (page > lastPage) setPage(lastPage);
        else setResult(value);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load upcoming leave.');
      });
    return () => controller.abort();
  }, [refreshKey, page, retry]);
  return <section className="panel" aria-labelledby="upcoming-leave-heading">
    <h2 id="upcoming-leave-heading">Upcoming leave</h2>
    {error ? <p role="alert" className="error">Upcoming leave could not be loaded: {error}{' '}
      <button type="button" className="secondary" onClick={() => setRetry(value => value + 1)}>Retry upcoming leave</button></p>
      : !result ? <p role="status">Loading upcoming leave…</p>
      : <>
        <p className="muted">Pending leave requests for all employees that fall between <time dateTime={result.asOf}>{result.asOf}</time> and{' '}
          <time dateTime={result.through}>{result.through}</time>, regardless of the directory filters below. Requests are recorded, not approved.</p>
        {result.items.length === 0 ? <p className="muted">No pending leave in this period.</p> : <div className="table-wrap"><table aria-label="Upcoming leave requests">
          <thead><tr><th scope="col">Employee</th><th scope="col">Department</th><th scope="col">Leave type</th><th scope="col">Dates</th><th scope="col">Timing</th></tr></thead>
          <tbody>{result.items.map(leave => <tr key={leave.requestId}>
            <th scope="row"><button type="button" className="profile-link" disabled={disabled}
              aria-label={`${leave.firstName} ${leave.lastName}: open profile from upcoming leave`}
              onClick={() => onSelect(leave.employeeId)}>{leave.firstName} {leave.lastName}</button></th>
            <td>{leave.department}</td>
            <td>{typeLabels[leave.type]}</td>
            <td>{leave.startOn} to {leave.endOn} ({days(leave.calendarDays)})</td>
            <td>{leave.started ? 'Under way' : 'Starts later'}</td>
          </tr>)}</tbody>
        </table></div>}
        {result.totalPages > 1 && <div className="directory-pagination">
          <p>{result.totalElements} requests</p>
          <div className="profile-actions" role="group" aria-label="Upcoming leave pages">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page + 1} of {result.totalPages}</span>
            <button type="button" disabled={page + 1 >= result.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>}
      </>}
  </section>;
}
