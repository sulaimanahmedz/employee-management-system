import {useState} from 'react';
import {api} from '../../lib/api';
export default function AdminSessionRevocation({accountId,login}:{accountId:number;login:string}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  async function revoke() {
    if (!window.confirm(`Revoke every session for ${login} (account ${accountId})? Unused recovery tokens will also be cancelled.`)) return;
    setBusy(true);setMessage('');
    try {
      await api(`/api/v1/admin/accounts/${accountId}/sessions/revoke-all`,{method:'POST'});
      setMessage(`Sessions revoked for ${login}. They will be rejected on their next request.`);
    } catch {setMessage('Unable to confirm session revocation. Reload the account or retry.');}
    finally {setBusy(false);}
  }
  return <section aria-label="Revoke account sessions">
    <p>Revoke this account’s sessions without changing its password, role or active status. Unused recovery tokens are cancelled. If this is your own account, your next request will require sign-in.</p>
    <button disabled={busy} onClick={()=>void revoke()}>Revoke account sessions</button>
    {message&&<p role="status">{message}</p>}
  </section>;
}
