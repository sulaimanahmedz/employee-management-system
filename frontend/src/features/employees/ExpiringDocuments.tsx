import { useEffect, useState } from 'react';
import { getExpiringDocuments } from './api';
import { localDate } from './DocumentExpirySummary';
import type { ExpiringDocumentsPage } from './types';

interface Props {
  refreshKey: number;
  disabled: boolean;
  onSelect: (employeeId: number) => void;
}

const categoryLabels = { CONTRACT: 'Contract', CERTIFICATE: 'Certificate', OTHER: 'Other' };

/** Documents of active and on-leave employees that expired or expire within 30 days. refreshKey reloads after directory changes. */
export default function ExpiringDocuments({ refreshKey, disabled, onSelect }: Props) {
  const [result, setResult] = useState<ExpiringDocumentsPage | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setResult(null); setError('');
    getExpiringDocuments(localDate(new Date()), page, controller.signal)
      .then(value => {
        if (controller.signal.aborted) return;
        // Renewed or removed documents may have emptied the requested last page.
        const lastPage = Math.max(0, value.totalPages - 1);
        if (page > lastPage) setPage(lastPage);
        else setResult(value);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Unable to load expiring documents.');
      });
    return () => controller.abort();
  }, [refreshKey, page, retry]);
  return <section className="panel" aria-labelledby="expiring-documents-heading">
    <h2 id="expiring-documents-heading">Expiring documents</h2>
    {error ? <p role="alert" className="error">Expiring documents could not be loaded: {error}{' '}
      <button type="button" className="secondary" onClick={() => setRetry(value => value + 1)}>Retry expiring documents</button></p>
      : !result ? <p role="status">Loading expiring documents…</p>
      : <>
        <p className="muted">Document records of active and on-leave employees that expired before <time dateTime={result.asOf}>{result.asOf}</time> or
          expire by <time dateTime={result.dueBy}>{result.dueBy}</time>, regardless of the directory filters below. No reminders are sent.</p>
        {result.items.length === 0 ? <p className="muted">No expired or soon-to-expire documents.</p> : <div className="table-wrap"><table aria-label="Expiring document records">
          <thead><tr><th scope="col">Employee</th><th scope="col">Department</th><th scope="col">Document</th><th scope="col">Category</th><th scope="col">Expires on</th><th scope="col">Status</th></tr></thead>
          <tbody>{result.items.map(document => <tr key={document.documentId}>
            <th scope="row"><button type="button" className="profile-link" disabled={disabled}
              aria-label={`${document.firstName} ${document.lastName}: open profile from expiring documents`}
              onClick={() => onSelect(document.employeeId)}>{document.firstName} {document.lastName}</button></th>
            <td>{document.department}</td>
            <td>{document.name}</td>
            <td>{categoryLabels[document.category]}</td>
            <td>{document.expiresOn}</td>
            <td>{document.expired ? 'Expired' : 'Due soon'}</td>
          </tr>)}</tbody>
        </table></div>}
        {result.totalPages > 1 && <div className="directory-pagination">
          <p>{result.totalElements} records</p>
          <div className="profile-actions" role="group" aria-label="Expiring documents pages">
            <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</button>
            <span>Page {page + 1} of {result.totalPages}</span>
            <button type="button" disabled={page + 1 >= result.totalPages} onClick={() => setPage(page + 1)}>Next</button>
          </div>
        </div>}
      </>}
  </section>;
}
