import {useState} from 'react';
import {api} from '../../lib/api';
import AdminSessionRevocation from './AdminSessionRevocation';
import SecurityEventReview from './SecurityEventReview';
import {parseScopeDraft} from './scopeDraft';
type Access={id:number;login:string;role:string;enabled:boolean};
type Scope={employeeId:number|null;teamEmployeeIds:number[]};
export default function AccountManagement() {
  const [id,setId]=useState('');const [account,setAccount]=useState<Access|null>(null);
  const [role,setRole]=useState('EMPLOYEE');const [enabled,setEnabled]=useState(true);
  const [employee,setEmployee]=useState('');const [team,setTeam]=useState('');
  const [ticket,setTicket]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
  async function run(action:()=>Promise<void>) {
    setBusy(true);setMessage('');setTicket('');
    try {await action();} catch {setMessage('Account operation failed. Check the account, permissions and submitted values.');}
    finally {setBusy(false);}
  }
  function saveScope(target:Access) {
    const draft=parseScopeDraft(employee,team);
    if (!draft.ok) {setMessage(draft.error);return;}
    if(window.confirm(`Replace employee scope for ${target.login} (account ${target.id})? Linked employee: ${employee||'none'}. Team employee IDs: ${team||'none'}. Existing sessions will be revoked and issued reset tokens cancelled.`)) void run(async()=>{await api(`/api/v1/admin/accounts/${target.id}/scope`,{method:'PUT',body:JSON.stringify(draft.value)});setMessage('Employee scope saved. Existing sessions are revoked.');});
  }
  async function load() {
    setAccount(null);
    const value=await api<Access>(`/api/v1/admin/accounts/${id}`);
    const scope=await api<Scope>(`/api/v1/admin/accounts/${id}/scope`);
    setAccount(value);setRole(value.role);setEnabled(value.enabled);
    setEmployee(scope.employeeId===null?'':String(scope.employeeId));setTeam(scope.teamEmployeeIds.join(','));
  }
  return <section className="auth-panel" aria-label="Manage account"><h2>Manage existing account</h2>
    <label>Account to manage<input type="number" min="1" value={id} disabled={busy} onChange={e=>{setId(e.target.value);setAccount(null);setTicket('');}}/></label>
    <button disabled={busy||!id} onClick={()=>void run(load)}>Load account</button>
    {account&&<><p>Managing {account.login}</p><AdminSessionRevocation key={account.id} accountId={account.id} login={account.login}/>
      <label>Assigned role<select disabled={busy} value={role} onChange={e=>setRole(e.target.value)}>{['ADMIN','HR','MANAGER','EMPLOYEE'].map(r=><option key={r}>{r}</option>)}</select></label>
      <label><input type="checkbox" disabled={busy} checked={enabled} onChange={e=>setEnabled(e.target.checked)}/>Account active</label>
      <p>Saving access revokes existing sessions and cancels issued reset tokens, even if the settings are unchanged. Non-manager roles lose team assignments.</p>
      <button disabled={busy} onClick={()=>{if(window.confirm(`Save role ${role} and ${enabled?'active':'deactivated'} status for ${account.login} (account ${account.id})? Existing sessions will be revoked and issued reset tokens cancelled. Non-manager roles lose team assignments.`)) void run(async()=>{await api(`/api/v1/admin/accounts/${account.id}`,{method:'PUT',body:JSON.stringify({role,enabled})});setMessage('Account access saved. Existing sessions are revoked.');});}}>Save account access</button>
      <p>Use positive decimal whole-number IDs up to 9007199254740991. Enter at most 100 team IDs separated by commas, without empty entries.</p>
      <label>Linked employee ID<input type="text" inputMode="numeric" disabled={busy} value={employee} onChange={e=>setEmployee(e.target.value)}/></label>
      <label>Team employee IDs<input disabled={busy} value={team} onChange={e=>setTeam(e.target.value)} placeholder="Comma-separated IDs; managers only"/></label>
      <p>Saving scope replaces the linked employee and all team assignments, revokes existing sessions and cancels issued reset tokens, even if assignments are unchanged. Blank fields remove assignments. Team assignments require a saved MANAGER role.</p>
      <button disabled={busy} onClick={()=>saveScope(account)}>Save employee scope</button>
      <p>Issuing a reset token replaces any previous recovery token. Existing sessions and password stay unchanged until a reset succeeds. Verify the recipient before manual handoff.</p>
      <button disabled={busy} onClick={()=>{if(window.confirm(`Issue a new reset token for ${account.login} (account ${account.id})? Any previous recovery token will stop working. Existing sessions and password remain unchanged until reset.`)) void run(async()=>{const result=await api<{token:string;expiresAt:string}>(`/api/v1/admin/accounts/${account.id}/reset`,{method:'POST'});setTicket(result.token);setMessage(`Single-use reset token expires at ${result.expiresAt}. Verify the recipient before manual handoff.`);});}}>Issue reset token</button>
      <p>Cancel the current recovery token if it should no longer be used. This keeps existing sessions and the password unchanged.</p>
      <button disabled={busy} onClick={()=>{if(window.confirm(`Cancel the current reset token for ${account.login} (account ${account.id})?`)) void run(async()=>{await api(`/api/v1/admin/accounts/${account.id}/reset/cancellation`,{method:'POST'});setMessage('Reset token cancellation completed. Existing sessions and password are unchanged.');});}}>Cancel issued reset token</button>
    </>}
    {ticket&&<div><label>Issued reset token<input readOnly value={ticket}/></label><button onClick={()=>setTicket('')}>Dismiss reset token</button></div>}
    <SecurityEventReview/>
    {message&&<p role="status">{message}</p>}
  </section>;
}
