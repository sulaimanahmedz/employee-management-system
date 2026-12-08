import {useState} from 'react';
import {api} from '../../lib/api';
type Employee={id:number;firstName:string;lastName:string;email:string;department:string;jobTitle:string;status:string};
export default function ScopedEmployees() {
  const [entries,setEntries]=useState<Omit<Employee,'email'|'status'>[]>([]);const [record,setRecord]=useState<Employee|null>(null);
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  async function run(action:()=>Promise<void>) {
    setBusy(true);setError('');setRecord(null);
    try {await action();} catch {setError('Unable to load assigned employee data. Please retry.');}
    finally {setBusy(false);}
  }
  return <main className="auth-panel"><h1>{entries.length?'My employee access':'Access denied'}</h1>
    <p>Only explicitly assigned employee profiles can be viewed. All employee changes and related documents remain restricted to HR.</p>
    <button disabled={busy} onClick={()=>void run(async()=>{setEntries([]);setEntries(await api<Omit<Employee,'email'|'status'>[]>('/api/v1/self/employees/directory'));})}>View assigned employees</button>
    {entries.map(employee=><section key={employee.id} aria-label={`Employee ${employee.id}`}><p><strong>{employee.firstName} {employee.lastName}</strong></p><p>{employee.department} — {employee.jobTitle}</p><button disabled={busy} onClick={()=>void run(async()=>setRecord(await api<Employee>(`/api/v1/self/employees/${employee.id}`)))}>View employee {employee.id}</button></section>)}
    {record&&<section aria-label="Assigned employee"><h2>{record.firstName} {record.lastName}</h2><p>{record.email}</p><p>{record.department} — {record.jobTitle} — {record.status}</p></section>}
    {error&&<p role="alert">{error}</p>}
  </main>;
}
