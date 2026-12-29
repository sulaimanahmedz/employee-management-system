import { useEffect, useState } from 'react';
import { getDepartmentHeadcounts } from './api';
import type { DepartmentHeadcount } from './types';

const employees = (value: number) => `${value} employee${value === 1 ? '' : 's'}`;

interface Props {
  refreshKey: number;
  disabled: boolean;
  onSelect: (department: string) => void;
}

/** Organization-wide headcount per department. Independent of directory filters; refreshKey reloads after changes. Selecting a row filters the directory. */
export default function DepartmentHeadcounts({ refreshKey, disabled, onSelect }: Props) {
  const [rows, setRows] = useState<DepartmentHeadcount[] | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setRows(null); setError('');
    getDepartmentHeadcounts(controller.signal)
      .then(result => { if (!controller.signal.aborted) setRows(result); })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load department headcount.');
      });
    return () => controller.abort();
  }, [refreshKey, retry]);
  return <section className="panel" aria-labelledby="department-headcount-heading">
    <h2 id="department-headcount-heading">Department headcount</h2>
    {error ? <p role="alert" className="error">Department headcount could not be loaded: {error}{' '}
      <button type="button" className="secondary" onClick={() => setRetry(value => value + 1)}>Retry department headcount</button></p>
      : !rows ? <p role="status">Loading department headcount…</p>
      : rows.length === 0 ? <p className="muted">No departments yet. Departments appear when employees are added.</p>
      : <>
        <p className="muted">Every employee in the organization grouped by department name exactly as stored, regardless of the
          directory filters below. Names that differ only by capitalization are counted separately.</p>
        <p className="muted" id="department-headcount-hint">Select a department to list its employees in the directory below.</p>
        <div className="table-wrap"><table aria-label="Employees by department">
          <thead><tr><th scope="col">Department</th><th scope="col">Total</th><th scope="col">Active</th><th scope="col">On leave</th><th scope="col">Inactive</th></tr></thead>
          <tbody>{rows.map(row => <tr key={row.department}>
            <th scope="row"><button type="button" className="profile-link" disabled={disabled}
              aria-describedby="department-headcount-hint"
              onClick={() => onSelect(row.department)}>{row.department}</button></th>
            <td aria-label={`${row.department} total: ${employees(row.total)}`}>{row.total}</td>
            <td aria-label={`${row.department} active: ${employees(row.active)}`}>{row.active}</td>
            <td aria-label={`${row.department} on leave: ${employees(row.onLeave)}`}>{row.onLeave}</td>
            <td aria-label={`${row.department} inactive: ${employees(row.inactive)}`}>{row.inactive}</td>
          </tr>)}</tbody>
        </table></div>
      </>}
  </section>;
}
