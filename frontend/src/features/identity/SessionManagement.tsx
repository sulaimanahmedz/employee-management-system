import {useState} from 'react';
import {api} from '../../lib/api';
import {announceSignOut} from './sessionEvents';

export default function SessionManagement() {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function revoke() {
    if (!window.confirm('Sign out all sessions for your account, including this one?')) return;
    setBusy(true);setError('');
    try {
      await api('/api/v1/auth/sessions/revoke-all',{method:'POST'});
      announceSignOut();window.dispatchEvent(new Event('session-expired'));
    } catch {setError('Unable to confirm sign out of all sessions. Retry or sign in again.');}
    finally {setBusy(false);}
  }
  return <section className="auth-panel" aria-label="Session management">
    <h2>Session management</h2>
    <p>Sign out this account on every browser. Existing sessions are rejected on their next request. Your password stays unchanged; unused recovery tokens are cancelled.</p>
    <button disabled={busy} onClick={()=>void revoke()}>Sign out all sessions</button>
    {error&&<p role="alert">{error}</p>}
  </section>;
}
