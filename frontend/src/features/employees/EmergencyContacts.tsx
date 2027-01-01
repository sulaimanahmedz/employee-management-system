import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../../lib/api';

interface Contact { id: number; name: string; relationship: string; phone: string }
interface ContactList { items: Contact[]; limit: number }
const blank = { name: '', relationship: '', phone: '' };
const draftOf = ({ name, relationship, phone }: Contact) => ({ name, relationship, phone });
const same = (left: typeof blank, right: typeof blank) => JSON.stringify(left) === JSON.stringify(right);

export default function EmergencyContacts({ employeeId }: { employeeId: number }) {
  const [data, setData] = useState<ContactList | null>(null);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [draft, setDraft] = useState(blank);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reload, setReload] = useState(0);
  const submitting = useRef(false);
  const path = `/api/v1/employees/${employeeId}/emergency-contacts`;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    api<ContactList>(path, { signal: controller.signal }).then(value => {
      if (!controller.signal.aborted) setData(value);
    }).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      // Never leave possibly outdated numbers on screen after a failed read.
      setData(null);
      setError(cause instanceof Error ? cause.message : 'Unable to load emergency contacts.');
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [path, reload]);

  async function change(request: () => Promise<unknown>, done: string, failed: string) {
    let succeeded = false;
    submitting.current = true; setBusy(true); setError(''); setNotice('');
    try {
      await request();
      setReload(value => value + 1);
      setNotice(done);
      succeeded = true;
    } catch (cause) { setError(cause instanceof Error ? cause.message : failed); }
    finally { submitting.current = false; setBusy(false); }
    return succeeded;
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const body = JSON.stringify({ name: draft.name.trim(), relationship: draft.relationship.trim(), phone: draft.phone.trim() });
    const saved = await change(() => api<Contact>(editing ? `${path}/${editing.id}` : path, { method: editing ? 'PUT' : 'POST', body }),
      editing ? 'Emergency contact updated.' : 'Emergency contact added.', 'Unable to save emergency contact.');
    if (saved) { setEditing(null); setDraft(blank); }
  }
  async function remove(contact: Contact) {
    if (submitting.current || !window.confirm(`Remove emergency contact "${contact.name}"?`)) return;
    await change(() => api<void>(`${path}/${contact.id}`, { method: 'DELETE' }),
      'Emergency contact removed.', 'Unable to remove emergency contact.');
  }
  function show(contact: Contact | null) {
    if (!same(draft, editing ? draftOf(editing) : blank) && !window.confirm('Discard the unsaved emergency contact?')) return;
    setEditing(contact); setDraft(contact ? draftOf(contact) : blank); setError(''); setNotice('');
  }
  const field = (name: keyof typeof blank) => ({ required: true, value: draft[name],
    onChange: (event: { target: { value: string } }) => setDraft({ ...draft, [name]: event.target.value }) });
  const complete = Object.values(draft).every(value => value.trim());
  const full = data !== null && data.items.length >= data.limit;

  return <section className="panel" aria-labelledby="emergency-contacts-heading">
    <h2 id="emergency-contacts-heading">Emergency contacts</h2>
    <p className="muted">People to call in an emergency, in the order they were added. Ask each person before recording their details.</p>
    {error && <p role="alert" className="error">{error} <button type="button" disabled={busy || loading}
      onClick={() => setReload(value => value + 1)}>Refresh contacts</button></p>}
    {notice && <p role="status">{notice}</p>}
    {loading && <p role="status">Loading emergency contacts…</p>}
    {!loading && data && (data.items.length === 0 ? <p>No emergency contacts recorded.</p> : <ul className="document-list">
      {data.items.map(contact => <li className="document-item" key={contact.id}>
        <strong className="document-name">{contact.name}</strong>
        <div className="document-meta">{contact.relationship} — <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}>{contact.phone}</a></div>
        <div className="document-actions">
          <button type="button" disabled={busy} onClick={() => show(contact)} aria-label={`Edit emergency contact ${contact.name}`}>Edit</button>
          <button type="button" disabled={busy || editing !== null} onClick={() => remove(contact)}
            aria-label={`Remove emergency contact ${contact.name}`}>Remove</button>
        </div>
      </li>)}
    </ul>)}
    {full && !editing ? <p>The limit of {data.limit} emergency contacts is reached. Remove one to add another.</p> :
      <form onSubmit={save} aria-label={editing ? 'Edit emergency contact' : 'Add emergency contact'}>
        <fieldset disabled={busy || loading} className="profile-fieldset">
          <legend>{editing ? 'Edit emergency contact' : 'Add emergency contact'}</legend>
          <div className="form-grid">
            <label>Contact name<input maxLength={150} {...field('name')} /></label>
            <label>Relationship<input maxLength={50} {...field('relationship')} /></label>
            <label>Contact phone<input type="tel" maxLength={30} {...field('phone')} aria-describedby="emergency-phone-hint" /></label>
          </div>
          <p id="emergency-phone-hint" className="muted">Use 5 to 15 digits. Spaces, hyphens, dots, parentheses and a leading + are allowed.</p>
          <div className="profile-actions">
            <button type="submit" disabled={!complete}>{busy ? 'Saving…' : editing ? 'Save emergency contact' : 'Add contact'}</button>
            {editing && <button type="button" onClick={() => show(null)}>Cancel contact edit</button>}
          </div>
        </fieldset>
      </form>}
  </section>;
}
