import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../../lib/api';

interface Item { id: number; name: string; assetTag: string; issuedOn: string; returnedOn: string | null }
interface ItemPage { items: Item[]; page: number; totalPages: number; totalElements: number; outstanding: number }

/** The user's calendar date, which can differ from the UTC date. */
function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}
const blank = () => ({ name: '', assetTag: '', issuedOn: today() });

export default function Equipment({ employeeId }: { employeeId: number }) {
  const [data, setData] = useState<ItemPage | null>(null);
  const [query, setQuery] = useState({ page: 0 });
  const [draft, setDraft] = useState(blank);
  const [returning, setReturning] = useState<Item | null>(null);
  const [returnedOn, setReturnedOn] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const submitting = useRef(false);
  const path = `/api/v1/employees/${employeeId}/equipment`;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    api<ItemPage>(`${path}?page=${query.page}`, { signal: controller.signal }).then(value => {
      if (controller.signal.aborted) return;
      // Removing the last entry of the last page leaves that page empty.
      if (value.items.length === 0 && query.page > 0) setQuery({ page: Math.max(0, value.totalPages - 1) });
      else setData(value);
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setData(null);
      setError(cause instanceof Error ? cause.message : 'Unable to load equipment.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, query]);

  async function change(request: () => Promise<unknown>, page: number, done: string, failed: string) {
    if (submitting.current) return false;
    let succeeded = false;
    submitting.current = true; setBusy(true); setError(''); setNotice('');
    try {
      await request();
      setQuery({ page }); setNotice(done);
      succeeded = true;
    } catch (cause) { setError(cause instanceof Error ? cause.message : failed); }
    finally { submitting.current = false; setBusy(false); }
    return succeeded;
  }
  async function issue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = JSON.stringify({ ...draft, name: draft.name.trim(), assetTag: draft.assetTag.trim() });
    if (await change(() => api<Item>(path, { method: 'POST', body }), 0,
      'Equipment issued.', 'Unable to issue equipment.')) setDraft(blank());
  }
  async function recordReturn(event: FormEvent<HTMLFormElement>, item: Item) {
    event.preventDefault();
    if (await change(() => api<Item>(`${path}/${item.id}/return`, { method: 'PUT', body: JSON.stringify({ returnedOn }) }), 0,
      'Return recorded.', 'Unable to record the return.')) setReturning(null);
  }
  async function remove(item: Item) {
    if (!window.confirm(`Remove the entry for "${item.name}" (${item.assetTag})? Use this only to correct a mistake.`)) return;
    await change(() => api<void>(`${path}/${item.id}`, { method: 'DELETE' }), query.page,
      'Equipment entry removed.', 'Unable to remove the equipment entry.');
  }
  function startReturn(item: Item) {
    setReturning(item); setReturnedOn(today()); setError(''); setNotice('');
  }
  const locked = busy || loading;

  return <section className="panel" aria-labelledby="equipment-heading">
    <h2 id="equipment-heading">Equipment</h2>
    <p className="muted">Company equipment issued to this employee. Items still to be returned are listed first.</p>
    {error && <p role="alert" className="error">{error} <button type="button" disabled={locked}
      onClick={() => setQuery({ ...query })}>Refresh equipment</button></p>}
    {notice && <p role="status">{notice}</p>}
    {loading && <p role="status">Loading equipment…</p>}
    {!loading && data && (data.items.length === 0 ? <p>No equipment recorded.</p> : <>
      <p><strong>{data.outstanding === 1 ? '1 item' : `${data.outstanding} items`} to be returned</strong></p>
      <ul className="document-list">
        {data.items.map(item => <li className="document-item" key={item.id}>
          <strong className="document-name">{item.name}</strong>
          <div className="document-meta">Asset tag {item.assetTag} — issued {item.issuedOn}{item.returnedOn && `, returned ${item.returnedOn}`}</div>
          <div className="document-actions">
            {!item.returnedOn && <button type="button" disabled={busy} onClick={() => startReturn(item)}
              aria-label={`Record return of ${item.name} ${item.assetTag}`}>Record return</button>}
            <button type="button" disabled={busy || returning !== null} onClick={() => remove(item)}
              aria-label={`Remove entry for ${item.name} ${item.assetTag}`}>Remove entry</button>
          </div>
        </li>)}
      </ul>
      {data.totalPages > 1 && <nav aria-label="Equipment pages">
        <button type="button" disabled={busy || data.page === 0} onClick={() => setQuery({ page: data.page - 1 })}>Previous equipment</button>
        <span>Page {data.page + 1} of {data.totalPages}</span>
        <button type="button" disabled={busy || data.page + 1 >= data.totalPages} onClick={() => setQuery({ page: data.page + 1 })}>Next equipment</button>
      </nav>}
    </>)}
    {returning ? <form onSubmit={event => recordReturn(event, returning)} aria-label="Record equipment return">
      <fieldset disabled={locked} className="profile-fieldset">
        <legend>Record return of {returning.name} ({returning.assetTag})</legend>
        <label>Returned on<input type="date" required min={returning.issuedOn} value={returnedOn}
          onChange={event => setReturnedOn(event.target.value)} /></label>
        <div className="profile-actions">
          <button type="submit">{busy ? 'Saving…' : 'Save return'}</button>
          <button type="button" onClick={() => setReturning(null)}>Cancel return</button>
        </div>
      </fieldset>
    </form> : <form onSubmit={issue} aria-label="Issue equipment">
      <fieldset disabled={locked} className="profile-fieldset">
        <legend>Issue equipment</legend>
        <div className="form-grid">
          <label>Equipment name<input required maxLength={100} value={draft.name}
            onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
          <label>Asset tag<input required maxLength={50} value={draft.assetTag} aria-describedby="equipment-tag-hint"
            onChange={event => setDraft({ ...draft, assetTag: event.target.value })} /></label>
          <label>Issued on<input type="date" required value={draft.issuedOn}
            onChange={event => setDraft({ ...draft, issuedOn: event.target.value })} /></label>
        </div>
        <p id="equipment-tag-hint" className="muted">Start the tag with a letter or digit. Letters, digits, spaces and . _ / # - are allowed.</p>
        <div className="profile-actions">
          <button type="submit" disabled={!draft.name.trim() || !draft.assetTag.trim()}>{busy ? 'Saving…' : 'Issue item'}</button>
        </div>
      </fieldset>
    </form>}
  </section>;
}
