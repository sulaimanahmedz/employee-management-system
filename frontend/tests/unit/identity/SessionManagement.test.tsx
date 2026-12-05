import {afterEach,expect,it,vi} from 'vitest';
import {act,cleanup,render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SessionManagement from '../../../src/features/identity/SessionManagement';
import {api} from '../../../src/lib/api';
import {announceSignOut} from '../../../src/features/identity/sessionEvents';
vi.mock('../../../src/lib/api',()=>({api:vi.fn()}));
vi.mock('../../../src/features/identity/sessionEvents',()=>({announceSignOut:vi.fn()}));
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.resetAllMocks();});
it('cancels without a request and confirms revocation before announcing sign out',async()=>{
 vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValue(true);const expired=vi.spyOn(window,'dispatchEvent');
 let resolve!:(value:unknown)=>void;vi.mocked(api).mockReturnValue(new Promise(yes=>{resolve=yes;}));render(<SessionManagement/>);const user=userEvent.setup();
 await user.click(screen.getByRole('button',{name:'Sign out all sessions'}));expect(api).not.toHaveBeenCalled();
 await user.click(screen.getByRole('button',{name:'Sign out all sessions'}));expect((screen.getByRole('button') as HTMLButtonElement).disabled).toBe(true);expect(announceSignOut).not.toHaveBeenCalled();
 expect(api).toHaveBeenCalledWith('/api/v1/auth/sessions/revoke-all',{method:'POST'});
 await act(async()=>resolve(undefined));expect(announceSignOut).toHaveBeenCalledTimes(1);expect(expired.mock.calls.some(([event])=>event.type==='session-expired')).toBe(true);
});
it('reports ambiguous failure and permits retry without claiming success',async()=>{
 vi.spyOn(window,'confirm').mockReturnValue(true);vi.mocked(api).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(undefined);
 render(<SessionManagement/>);const user=userEvent.setup();await user.click(screen.getByRole('button'));await screen.findByRole('alert');expect(announceSignOut).not.toHaveBeenCalled();
 await user.click(screen.getByRole('button'));expect(screen.queryByRole('alert')).toBeNull();expect(announceSignOut).toHaveBeenCalledTimes(1);
});
