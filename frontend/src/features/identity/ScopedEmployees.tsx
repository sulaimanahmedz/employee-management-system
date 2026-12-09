import {useState} from 'react';
import {api} from '../../lib/api';
type Employee={id:number;firstName:string;lastName:string;email:string;department:string;jobTitle:string;status:string};
export default function ScopedEmployees() {
  const [entries,setEntries]=useState<Omit<Employee,'email'|'status'>[]>([]);const [record,setRecord]=useState<Employee|null>(null);
  const [search,setSearch]=useState('');const [applied,setApplied]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  async function run(action:()=>Promise<void>) {
    setBusy(true);setError('');setRecord(null);
    try {await action();} catch {setError('Unable to load assigned employee data. Please retry.');}
    finally {setBusy(false);}
  }
  async function load(query:string) {
    setEntries([]);setApplied(null);
    await run(async()=>{
      const result=await api<Omit<Employee,'email'|'status'>[]>(`/api/v1/self/employees/directory?q=${encodeURIComponent(query)}`);
      setEntries(result);setApplied(query);
    });
  }
  return <main className="auth-panel"><h1>{entries.length || applied?'My employee access':'Access denied'}</h1>
    <p>Only explicitly assigned employee profiles can be viewed. All employee changes and related documents remain restricted to HR.</p>
    <form onSubmit={event=>{event.preventDefault();void load(search);}}>
      <label>Search assigned employees<input value={search} maxLength={100} disabled={busy} onChange={event=>setSearch(event.target.value)} placeholder="Name, department or job title"/></label>
      <button disabled={busy}>View assigned employees</button>
      <button type="button" disabled={busy} onClick={()=>{setSearch('');void load('');}}>Clear search</button>
    </form>
    {applied!==null&&<p role="status">Matching assigned employees: {entries.length}. Search: {applied || 'All assignments'}</p>}
    {entries.map(employee=><section key={employee.id} aria-label={`Employee ${employee.id}`}><p><strong>{employee.firstName} {employee.lastName}</strong></p><p>{employee.department} — {employee.jobTitle}</p><button disabled={busy} onClick={()=>void run(async()=>setRecord(await api<Employee>(`/api/v1/self/employees/${employee.id}`)))}>View employee {employee.id}</button></section>)}
    {record&&<section aria-label="Assigned employee"><h2>{record.firstName} {record.lastName}</h2><p>{record.email}</p><p>{record.department} — {record.jobTitle} — {record.status}</p></section>}
    {error&&<p role="alert">{error}</p>}
  </main>;
}
