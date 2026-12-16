import {act,cleanup,render,screen} from '@testing-library/react';
import {afterEach,it,expect,vi} from 'vitest';
import userEvent from '@testing-library/user-event';
import AccountManagement from '../../../src/features/identity/AccountManagement';
import {api} from '../../../src/lib/api';
vi.mock('../../../src/lib/api',()=>({api:vi.fn()}));
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.resetAllMocks();});
it('confirms loaded target, keeps the displayed token on cancel, clears it on attempt and retries failure',async()=>{
 const request=vi.mocked(api);const confirm=vi.spyOn(window,'confirm').mockReturnValue(true);render(<AccountManagement/>);const user=userEvent.setup();
 request.mockResolvedValueOnce({id:7,login:'target',role:'EMPLOYEE',enabled:true}).mockResolvedValueOnce({employeeId:null,teamEmployeeIds:[]});await user.type(screen.getByLabelText('Account to manage'),'7');await user.click(screen.getByRole('button',{name:'Load account'}));await screen.findByText('Managing target');
 request.mockResolvedValueOnce({token:'synthetic-token',expiresAt:'2026-12-07T00:00:00Z'});await user.click(screen.getByRole('button',{name:'Issue reset token'}));await screen.findByLabelText('Issued reset token');confirm.mockClear();confirm.mockReturnValueOnce(false);request.mockClear();
 await user.click(screen.getByRole('button',{name:'Cancel issued reset token'}));expect(request).not.toHaveBeenCalled();expect(screen.getByLabelText('Issued reset token')).toBeTruthy();expect(confirm).toHaveBeenCalledWith('Cancel the current reset token for target (account 7)?');
 let reject!:(e:Error)=>void;request.mockReturnValueOnce(new Promise((_,no)=>{reject=no;}));await user.click(screen.getByRole('button',{name:'Cancel issued reset token'}));expect(screen.queryByLabelText('Issued reset token')).toBeNull();expect((screen.getByRole('button',{name:'Cancel issued reset token'}) as HTMLButtonElement).disabled).toBe(true);
 await act(async()=>reject(new Error('offline')));await screen.findByText(/Account operation failed/);request.mockResolvedValueOnce(undefined);await user.click(screen.getByRole('button',{name:'Cancel issued reset token'}));await screen.findByText('Reset token cancellation completed. Existing sessions and password are unchanged.');expect(request).toHaveBeenLastCalledWith('/api/v1/admin/accounts/7/reset/cancellation',{method:'POST'});
});
