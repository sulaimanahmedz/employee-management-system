import { useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { localDate } from './DocumentExpirySummary';

interface Summary { asOf: string; dueBy: string; overdue: number; dueSoon: number; later: number; noDueDate: number; open: number; completed: number; total: number }
const tasks = (value: number) => `${value} task${value === 1 ? '' : 's'}`;

/** Onboarding deadline counts. Independent of checklist filters; refreshKey reloads after task changes. */
export default function OnboardingDeadlineSummary({ employeeId, refreshKey }: { employeeId: number; refreshKey: number }) {
  const [summary, setSummary] = useState<Summary | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setSummary(null); setError('');
    api<Summary>(`/api/v1/employees/${employeeId}/onboarding-tasks/summary?asOf=${localDate(new Date())}`, { signal: controller.signal })
      .then(result => { if (!controller.signal.aborted) setSummary(result); })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load onboarding deadlines.');
      });
    return () => controller.abort();
  }, [employeeId, refreshKey, retry]);
  return <section aria-labelledby="onboarding-deadlines-heading">
    <h3 id="onboarding-deadlines-heading">Onboarding deadlines</h3>
    {error ? <p role="alert" className="error">Onboarding deadlines could not be loaded: {error}{' '}
      <button type="button" onClick={() => setRetry(value => value + 1)}>Retry onboarding deadlines</button></p>
      : !summary ? <p role="status">Loading onboarding deadlines…</p>
      : <>
        <p className="muted">All onboarding tasks for this employee as of <time dateTime={summary.asOf}>{summary.asOf}</time>, regardless
          of the filters below. Only open tasks are grouped by deadline; due soon means due from that date
          through <time dateTime={summary.dueBy}>{summary.dueBy}</time>.</p>
        <ul aria-label="Onboarding tasks by deadline">
          <li><strong>Overdue:</strong> {tasks(summary.overdue)}</li>
          <li><strong>Due within 7 days:</strong> {tasks(summary.dueSoon)}</li>
          <li><strong>Due later:</strong> {tasks(summary.later)}</li>
          <li><strong>Open without due date:</strong> {tasks(summary.noDueDate)}</li>
          <li><strong>All open:</strong> {tasks(summary.open)}</li>
          <li><strong>Completed:</strong> {tasks(summary.completed)}</li>
          <li><strong>All onboarding tasks:</strong> {tasks(summary.total)}</li>
        </ul>
        {summary.overdue > 0 && <p className="error">{tasks(summary.overdue)} overdue. Complete them or update their due dates.</p>}
      </>}
  </section>;
}
