import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen,within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AccountManagement from '../../../src/features/identity/AccountManagement';
import {setCsrfToken} from '../../../src/lib/api';
afterEach(()=>{cleanup();setCsrfToken(undefined);vi.unstubAllGlobals();vi.restoreAllMocks();});
it('revokes only the loaded account through the CSRF client and clears the result when selection changes',async()=>{
 vi.spyOn(window,'confirm').mockReturnValue(true);setCsrfToken({headerName:'X-CSRF-TOKEN',token:'synthetic'});
 vi.stubGlobal('fetch',vi.fn(async(url:string,options?:RequestInit)=>{
  if(url.includes('/audit'))return Response.json([]);
  if(url.endsWith('/scope'))return Response.json({employeeId:null,teamEmployeeIds:[]});
  if(url==='/api/v1/admin/accounts/7')return Response.json({id:7,login:'target',role:'EMPLOYEE',enabled:true});
  expect(url).toBe('/api/v1/admin/accounts/7/sessions/revoke-all');expect(options?.method).toBe('POST');expect(options?.headers).toEqual(expect.objectContaining({'X-CSRF-TOKEN':'synthetic'}));return new Response(null,{status:204});
 }));render(<AccountManagement/>);const user=userEvent.setup();await user.type(screen.getByLabelText('Account to manage'),'7');await user.click(screen.getByRole('button',{name:'Load account'}));await user.click(await screen.findByRole('button',{name:'Revoke account sessions'}));expect((await within(screen.getByRole('region',{name:'Revoke account sessions'})).findByRole('status')).textContent).toContain('Sessions revoked for target');await user.clear(screen.getByLabelText('Account to manage'));expect(screen.queryByRole('region',{name:'Revoke account sessions'})).toBeNull();
});
