import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminSessionRevocation from '../../../src/features/identity/AdminSessionRevocation';
import {api} from '../../../src/lib/api';
vi.mock('../../../src/lib/api',()=>({api:vi.fn()}));
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.resetAllMocks();});
it('confirms the selected account, sends no request on cancel and disables pending action',async()=>{
 const confirm=vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValue(true);
 let resolve!:(value:unknown)=>void;vi.mocked(api).mockReturnValue(new Promise(yes=>{resolve=yes;}));render(<AdminSessionRevocation accountId={7} login="synthetic-target"/>);const user=userEvent.setup();
 await user.click(screen.getByRole('button'));expect(api).not.toHaveBeenCalled();expect(confirm).toHaveBeenCalledWith(expect.stringContaining('synthetic-target (account 7)'));
 await user.click(screen.getByRole('button'));expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);expect(screen.queryByRole('status')).toBeNull();
 expect(api).toHaveBeenCalledWith('/api/v1/admin/accounts/7/sessions/revoke-all',{method:'POST'});
 await act(async()=>resolve(undefined));expect(screen.getByRole('status').textContent).toContain('Sessions revoked for synthetic-target');
});
it('shows failure without success and allows retry',async()=>{
 vi.spyOn(window,'confirm').mockReturnValue(true);vi.mocked(api).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
 render(<AdminSessionRevocation accountId={7} login="synthetic-target"/>);const user=userEvent.setup();await user.click(screen.getByRole('button'));expect((await screen.findByRole('status')).textContent).toContain('Unable to confirm');
 await user.click(screen.getByRole('button'));expect(screen.getByRole('status').textContent).toContain('Sessions revoked');
});
