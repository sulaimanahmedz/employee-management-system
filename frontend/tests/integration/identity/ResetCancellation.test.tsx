import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AccountManagement from '../../../src/features/identity/AccountManagement';
import {setCsrfToken} from '../../../src/lib/api';
afterEach(()=>{cleanup();setCsrfToken(undefined);vi.unstubAllGlobals();vi.restoreAllMocks();});
it('uses the CSRF client to cancel the loaded account recovery and preserves the workspace',async()=>{
 vi.spyOn(window,'confirm').mockReturnValue(true);setCsrfToken({headerName:'X-CSRF-TOKEN',token:'synthetic'});
 vi.stubGlobal('fetch',vi.fn(async(url:string,options?:RequestInit)=>{
  if(url.endsWith('/scope'))return Response.json({employeeId:null,teamEmployeeIds:[]});
  if(url==='/api/v1/admin/accounts/7')return Response.json({id:7,login:'target',role:'EMPLOYEE',enabled:true});
  expect(url).toBe('/api/v1/admin/accounts/7/reset/cancellation');expect(options?.method).toBe('POST');expect(options?.headers).toEqual(expect.objectContaining({'X-CSRF-TOKEN':'synthetic'}));return new Response(null,{status:204});
 }));render(<AccountManagement/>);const user=userEvent.setup();await user.type(screen.getByLabelText('Account to manage'),'7');await user.click(screen.getByRole('button',{name:'Load account'}));await user.click(await screen.findByRole('button',{name:'Cancel issued reset token'}));await screen.findByText('Reset token cancellation completed. Existing sessions and password are unchanged.');expect(screen.getByText('Managing target')).toBeTruthy();
});
