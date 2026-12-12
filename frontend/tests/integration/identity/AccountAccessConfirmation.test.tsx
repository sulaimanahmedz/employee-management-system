import {cleanup,render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,expect,it,vi} from 'vitest';
import AccountManagement from '../../../src/features/identity/AccountManagement';
import {setCsrfToken} from '../../../src/lib/api';
afterEach(()=>{cleanup();setCsrfToken(undefined);vi.restoreAllMocks();vi.unstubAllGlobals();});
it('sends no cancelled mutation, then sends confirmed access with CSRF through the shared client',async()=>{
 const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);setCsrfToken({headerName:'X-CSRF-TOKEN',token:'synthetic'});let writes=0;
 vi.stubGlobal('fetch',vi.fn(async(url:string,options?:RequestInit)=>{
  if(url.endsWith('/scope'))return Response.json({employeeId:null,teamEmployeeIds:[]});
  expect(url).toBe('/api/v1/admin/accounts/7');
  if(options?.method!=='PUT')return Response.json({id:7,login:'target',role:'MANAGER',enabled:true});
  writes++;expect(options.headers).toEqual(expect.objectContaining({'X-CSRF-TOKEN':'synthetic'}));expect(JSON.parse(String(options.body))).toEqual({role:'EMPLOYEE',enabled:false});
  return Response.json({id:7,login:'target',role:'EMPLOYEE',enabled:false});
 }));
 render(<AccountManagement/>);const user=userEvent.setup();await user.type(screen.getByLabelText('Account to manage'),'7');await user.click(screen.getByRole('button',{name:'Load account'}));await screen.findByText('Managing target');
 await user.selectOptions(screen.getByLabelText('Assigned role'),'EMPLOYEE');await user.click(screen.getByLabelText('Account active'));await user.click(screen.getByRole('button',{name:'Save account access'}));expect(writes).toBe(0);
 confirm.mockReturnValue(true);await user.click(screen.getByRole('button',{name:'Save account access'}));await screen.findByText('Account access saved. Existing sessions are revoked.');expect(writes).toBe(1);
});
