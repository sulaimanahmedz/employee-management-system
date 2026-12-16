import {cleanup,render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,expect,it,vi} from 'vitest';
import AccountManagement from '../../../src/features/identity/AccountManagement';
import {setCsrfToken} from '../../../src/lib/api';
afterEach(()=>{cleanup();setCsrfToken(undefined);vi.restoreAllMocks();vi.unstubAllGlobals();});
it('sends no request on cancellation and uses the CSRF-aware client on confirmed issuance',async()=>{
 const confirm=vi.spyOn(window,'confirm').mockReturnValue(false);setCsrfToken({headerName:'X-CSRF-TOKEN',token:'synthetic'});let writes=0;
 vi.stubGlobal('fetch',vi.fn(async(url:string,options?:RequestInit)=>{
  if(url.endsWith('/scope'))return Response.json({employeeId:null,teamEmployeeIds:[]});
  if(!url.endsWith('/reset'))return Response.json({id:7,login:'target',role:'EMPLOYEE',enabled:true});
  writes++;expect(options?.method).toBe('POST');expect(options?.headers).toEqual(expect.objectContaining({'X-CSRF-TOKEN':'synthetic'}));return Response.json({token:'synthetic-ticket',expiresAt:'2026-12-15T10:00:00Z'});
 }));
 render(<AccountManagement/>);const user=userEvent.setup();await user.type(screen.getByLabelText('Account to manage'),'7');await user.click(screen.getByRole('button',{name:'Load account'}));await screen.findByText('Managing target');
 await user.click(screen.getByRole('button',{name:'Issue reset token'}));expect(writes).toBe(0);expect(screen.queryByLabelText('Issued reset token')).toBeNull();
 confirm.mockReturnValue(true);await user.click(screen.getByRole('button',{name:'Issue reset token'}));await screen.findByLabelText('Issued reset token');expect(writes).toBe(1);
});
