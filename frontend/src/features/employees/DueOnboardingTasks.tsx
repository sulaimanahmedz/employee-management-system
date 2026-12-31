import { useEffect, useState } from 'react';
import { getDueOnboardingTasks } from './api';
import { localDate } from './DocumentExpirySummary';
import type { DueOnboardingTasksPage } from './types';

interface Props {
  refreshKey: number;
  disabled: boolean;
  onSelect: (employeeId: number) => void;
}

/** Open onboarding tasks of active and on-leave employees that are overdue or due within 7 days. refreshKey reloads after directory changes. */
export default function DueOnboardingTasks({ refreshKey, disabled, onSelect }: Props) {
  const [result, setResult] = useState<DueOnboardingTasksPage | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setResult(null); setError('');
    getDueOnboardingTasks(localDate(new Date()), page, controller.signal)
      .then(value => {
        if (controller.signal.aborted) return;
        // Completed, rescheduled or removed tasks may have emptied the requested last page.
        const lastPage = Math.max(0, value.totalPages - 1);
        if (page > lastPage) setPage(lastPage);
        else setResult(value);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load due onboarding tasks.');
      });
    return () => controller.abort();
  }, [refreshKey, page, retry]);
  return <section className="panel" aria-labelledby="due-onboarding-heading">
    <h2 id="due-onboarding-heading">Onboarding tasks due</h2>
    {error ? <p role="alert" className="error">Due onboarding tasks could not be loaded: {error}{' '}
      <button type="button" className="secondary" onClick={() => setRetry(value => value + 1)}>Retry due onboarding tasks</button></p>
      : !result ? <p role="status">Loading due onboarding tasks…</p>
      : <>
        <p className="muted">Open onboarding tasks of active and on-leave employees that were due before <time dateTime={result.asOf}>{result.asOf}</time> or
          are due by <time dateTime={result.dueBy}>{result.dueBy}</time>, regardless of the directory filters below. No reminders are sent.</p>
        {result.items.length === 0 ? <p className="muted">No overdue or soon-due onboarding tasks.</p> : <div className="table-wrap"><table aria-label="Due onboarding task list">
          <thead><tr><th scope="col">Employee</th><th scope="col">Department</th><th scope="col">Task</th><th scope="col">Owner</th><th scope="col">Due on</th><th scope="col">Status</th></tr></thead>
          <tbody>{result.items.map(task => <tr key={task.taskId}>
            <th scope="row"><button type="button" className="profile-link" disabled={disabled}
              aria-label={`${task.firstName} ${task.lastName}: open profile from due onboarding tasks`}
              onClick={() => onSelect(task.employeeId)}>{task.firstName} {task.lastName}</button></th>
            <td>{task.department}</td>
            <td>{task.title}</td>
            <td>{task.owner}</td>
            <td>{task.dueOn}</td>
            <td>{task.overdue ? 'Overdue' : 'Due soon'}</td>
          </tr>)}</tbody>
        </table></div>}
        {result.totalPages > 1 && <div className="directory-pagination">
          <p>{result.totalElements} tasks</p>
          <div className="profile-actions" role="group" aria-label="Due onboarding tasks pages">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page + 1} of {result.totalPages}</span>
            <button type="button" disabled={page + 1 >= result.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>}
      </>}
  </section>;
}
