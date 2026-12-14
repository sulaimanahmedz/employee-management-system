import {cleanup,render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,expect,it,vi} from 'vitest';
import AccountManagement from '../../../src/features/identity/AccountManagement';
import {setCsrfToken} from '../../../src/lib/api';
afterEach(()=>{cleanup();setCsrfToken(undefined);vi.restoreAllMocks();vi.unstubAllGlobals();});
it('cancels without HTTP mutation and sends confirmed scope through the CSRF-aware client',async()=>{
 const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);setCsrfToken({headerName:'X-CSRF-TOKEN',token:'synthetic'});let writes=0;
 vi.stubGlobal('fetch',vi.fn(async(url:string,options?:RequestInit)=>{
  if(!url.endsWith('/scope'))return Response.json({id:7,login:'target',role:'MANAGER',enabled:true});
  if(options?.method!=='PUT')return Response.json({employeeId:null,teamEmployeeIds:[]});
  writes++;expect(url).toBe('/api/v1/admin/accounts/7/scope');expect(options.headers).toEqual(expect.objectContaining({'X-CSRF-TOKEN':'synthetic'}));expect(JSON.parse(String(options.body))).toEqual({employeeId:12,teamEmployeeIds:[13]});
  return Response.json({employeeId:12,teamEmployeeIds:[13]});
 }));
 render(<AccountManagement/>);const user=userEvent.setup();await user.type(screen.getByLabelText('Account to manage'),'7');await user.click(screen.getByRole('button',{name:'Load account'}));await screen.findByText('Managing target');
 await user.type(screen.getByLabelText('Linked employee ID'),'9007199254740993');await user.click(screen.getByRole('button',{name:'Save employee scope'}));
 await screen.findByText(/Employee IDs must be positive decimal/);expect(writes).toBe(0);expect(confirm).not.toHaveBeenCalled();
 expect((screen.getByLabelText('Linked employee ID') as HTMLInputElement).value).toBe('9007199254740993');await user.clear(screen.getByLabelText('Linked employee ID'));
 await user.type(screen.getByLabelText('Linked employee ID'),'12');await user.type(screen.getByLabelText('Team employee IDs'),'13');await user.click(screen.getByRole('button',{name:'Save employee scope'}));expect(writes).toBe(0);
 confirm.mockReturnValue(true);await user.click(screen.getByRole('button',{name:'Save employee scope'}));await screen.findByText('Employee scope saved. Existing sessions are revoked.');expect(writes).toBe(1);
});
