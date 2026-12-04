import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import SecurityEventReview from '../../../src/features/identity/SecurityEventReview';
import { api } from '../../../src/lib/api';
vi.mock('../../../src/lib/api', () => ({ api: vi.fn() }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });
const events=Array.from({length:20},(_,i)=>({id:40-i,occurredAt:'2026-11-19T00:00:00Z',action:'ACCOUNT_ACCESS_CHANGED',actorId:i===0?null:1,subjectId:i===0?null:2}));
it('loads on demand, navigates older/newer pages, identifies empty pages and refreshes',async()=>{
 vi.mocked(api).mockResolvedValueOnce(events).mockResolvedValueOnce([]).mockResolvedValueOnce(events).mockResolvedValueOnce(events.slice(0,1));
 render(<SecurityEventReview/>);const user=userEvent.setup();expect(api).not.toHaveBeenCalled();
 await user.click(screen.getByRole('button',{name:'View recent security events'}));
 await screen.findByText(/Event 40:/);expect(screen.getByText(/actor unattributed — subject unattributed/)).toBeTruthy();
 expect((screen.getByRole('button',{name:'Newer security events'}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.getAllByRole('listitem')).toHaveLength(20);
 await user.click(screen.getByRole('button',{name:'Older security events'}));await screen.findByText('No security events on this page.');
 expect(screen.getByRole('status').textContent).toContain('Page 2');expect((screen.getByRole('button',{name:'Older security events'}) as HTMLButtonElement).disabled).toBe(true);
 await user.click(screen.getByRole('button',{name:'Newer security events'}));await screen.findByText(/Event 40:/);
 await user.click(screen.getByRole('button',{name:'View recent security events'}));await screen.findByText(/Event 40:/);expect(screen.getAllByRole('listitem')).toHaveLength(1);
 expect(vi.mocked(api).mock.calls.map(c=>c[0])).toEqual([0,1,0,0].map(p=>`/api/v1/admin/audit?page=${p}`));
});
it('clears stale records, disables loading and retries the failed page',async()=>{
 let reject!:(e:Error)=>void;
 vi.mocked(api).mockResolvedValueOnce(events).mockReturnValueOnce(new Promise((_yes,no)=>{reject=no;})).mockResolvedValueOnce(events.slice(0,1));
 render(<SecurityEventReview/>);const user=userEvent.setup();await user.click(screen.getByRole('button',{name:'View recent security events'}));await screen.findByText(/Event 40:/);
 await user.click(screen.getByRole('button',{name:'Older security events'}));expect(screen.queryByRole('listitem')).toBeNull();
 expect(screen.getByRole('status').textContent).toBe('Loading security events…');expect((screen.getByRole('button',{name:'View recent security events'}) as HTMLButtonElement).disabled).toBe(true);
 await act(async()=>reject(new Error('network')));expect(screen.getByRole('alert').textContent).toContain('Unable to load');
 await user.click(screen.getByRole('button',{name:'Retry security events'}));await screen.findByText(/Event 40:/);expect(screen.getByRole('status').textContent).toContain('Page 2');expect(screen.queryByRole('alert')).toBeNull();
 expect(vi.mocked(api).mock.calls[2][0]).toBe('/api/v1/admin/audit?page=1');
});
it.each([true,false])('aborts on unmount and ignores late completion (success=%s)',async success=>{
 let resolve!:(v:unknown)=>void;let reject!:(e:Error)=>void;
 vi.mocked(api).mockReturnValue(new Promise((yes,no)=>{resolve=yes;reject=no;}));
 const view=render(<SecurityEventReview/>);await userEvent.setup().click(screen.getByRole('button',{name:'View recent security events'}));
 const signal=vi.mocked(api).mock.calls[0][1]!.signal!;view.unmount();expect(signal.aborted).toBe(true);
 await act(async()=>{if(success)resolve(events);else reject(new Error('aborted'));});expect(screen.queryByRole('listitem')).toBeNull();expect(screen.queryByRole('alert')).toBeNull();
});
it('applies an action at page zero, retains it through paging and retry, then clears it',async()=>{
 const user=userEvent.setup();vi.mocked(api).mockResolvedValue(events);render(<SecurityEventReview/>);
 await user.click(screen.getByRole('button',{name:'View recent security events'}));await screen.findByText(/Event 40:/);
 await user.click(screen.getByRole('button',{name:'Older security events'}));await screen.findByText('Security events · Page 2');
 await user.selectOptions(screen.getByLabelText('Security event action'),'PASSWORD_RESET');await screen.findByText('Security events · Page 1');
 expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=0&action=PASSWORD_RESET');
 vi.mocked(api).mockRejectedValueOnce(new Error('offline'));await user.click(screen.getByRole('button',{name:'Older security events'}));await screen.findByRole('alert');
 await user.click(screen.getByRole('button',{name:'Retry security events'}));await screen.findByText('Security events · Page 2');expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=1&action=PASSWORD_RESET');
 await user.click(screen.getByRole('button',{name:'View recent security events'}));await screen.findByText('Security events · Page 1');expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=0&action=PASSWORD_RESET');
 await user.selectOptions(screen.getByLabelText('Security event action'),'');await screen.findByText(/Event 40:/);expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=0');
});
it('applies subject explicitly, resets paging and clears it without losing action',async()=>{
 vi.mocked(api).mockResolvedValue(events);render(<SecurityEventReview/>);const user=userEvent.setup();
 await user.selectOptions(screen.getByLabelText('Security event action'),'PASSWORD_RESET');await screen.findByText(/Event 40:/);
 await user.click(screen.getByRole('button',{name:'Older security events'}));await screen.findByText('Security events · Page 2');
 const count=vi.mocked(api).mock.calls.length;
 await user.type(screen.getByLabelText('Subject account ID'),'9223372036854775807');expect(api).toHaveBeenCalledTimes(count);
 await user.click(screen.getByRole('button',{name:'Apply subject filter'}));await screen.findByText('Security events · Page 1');
 expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=0&action=PASSWORD_RESET&subjectId=9223372036854775807');
 await user.click(screen.getByRole('button',{name:'Older security events'}));await screen.findByText('Security events · Page 2');
 expect(vi.mocked(api).mock.lastCall![0]).toContain('page=1&action=PASSWORD_RESET&subjectId=9223372036854775807');
 await user.click(screen.getByRole('button',{name:'Clear subject filter'}));await screen.findByText('Security events · Page 1');
 expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=0&action=PASSWORD_RESET');
 expect((screen.getByLabelText('Subject account ID') as HTMLInputElement).value).toBe('');
 expect(screen.getByText(/Subject filter: All subjects/)).toBeTruthy();
});
it('applies actor explicitly, resets paging and clears only actor',async()=>{
 vi.mocked(api).mockResolvedValue(events);render(<SecurityEventReview/>);const user=userEvent.setup();
 await user.selectOptions(screen.getByLabelText('Security event action'),'PASSWORD_RESET');await screen.findByText(/Event 40:/);
 await user.type(screen.getByLabelText('Subject account ID'),'9');await user.click(screen.getByRole('button',{name:'Apply subject filter'}));await screen.findByText(/Event 40:/);
 await user.click(screen.getByRole('button',{name:'Older security events'}));await screen.findByText('Security events · Page 2');
 const count=vi.mocked(api).mock.calls.length;await user.type(screen.getByLabelText('Actor account ID'),'9223372036854775807');expect(api).toHaveBeenCalledTimes(count);
 await user.click(screen.getByRole('button',{name:'Apply actor filter'}));await screen.findByText('Security events · Page 1');
 expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=0&action=PASSWORD_RESET&subjectId=9&actorId=9223372036854775807');
 await user.click(screen.getByRole('button',{name:'Older security events'}));await screen.findByText('Security events · Page 2');expect(vi.mocked(api).mock.lastCall![0]).toContain('page=1&action=PASSWORD_RESET&subjectId=9&actorId=9223372036854775807');
 await user.click(screen.getByRole('button',{name:'Clear actor filter'}));await screen.findByText('Security events · Page 1');expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=0&action=PASSWORD_RESET&subjectId=9');
 expect((screen.getByLabelText('Actor account ID') as HTMLInputElement).value).toBe('');expect(screen.getByText(/Actor filter: All actors/)).toBeTruthy();
});

it('offers account creation review with actor and subject attribution',async()=>{
 vi.mocked(api).mockResolvedValue([{id:81,occurredAt:'2026-11-30T00:00:00Z',action:'ACCOUNT_CREATED',actorId:7,subjectId:9}]);
 render(<SecurityEventReview/>);const user=userEvent.setup();
 await user.selectOptions(screen.getByLabelText('Security event action'),'ACCOUNT_CREATED');
 await screen.findByText(/Event 81:/);expect(screen.getByRole('listitem').textContent).toContain('ACCOUNT_CREATED — actor 7 — subject 9');
 expect(vi.mocked(api).mock.calls.at(-1)![0]).toBe('/api/v1/admin/audit?page=0&action=ACCOUNT_CREATED');
});

it('applies UTC periods explicitly and retains them through paging before clearing only the period',async()=>{
 vi.mocked(api).mockResolvedValue(events);render(<SecurityEventReview/>);const user=userEvent.setup();
 await user.selectOptions(screen.getByLabelText('Security event action'),'PASSWORD_RESET');await screen.findByText(/Event 40:/);
 await user.click(screen.getByRole('button',{name:'Older security events'}));await screen.findByText('Security events · Page 2');
 const calls=vi.mocked(api).mock.calls.length;
 fireEvent.change(screen.getByLabelText('Events from (UTC, inclusive)'),{target:{value:'2026-12-01'}});
 fireEvent.change(screen.getByLabelText('Events before (UTC, exclusive)'),{target:{value:'2026-12-05'}});
 expect(api).toHaveBeenCalledTimes(calls);
 await user.click(screen.getByRole('button',{name:'Apply event period'}));await screen.findByText('Security events · Page 1');
 expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=0&action=PASSWORD_RESET&from=2026-12-01T00:00:00Z&before=2026-12-05T00:00:00Z');
 expect(screen.getByText(/Event period \(UTC\): 2026-12-01 inclusive to 2026-12-05 exclusive/)).toBeTruthy();
 await user.click(screen.getByRole('button',{name:'Older security events'}));await screen.findByText('Security events · Page 2');
 expect(vi.mocked(api).mock.lastCall![0]).toContain('page=1&action=PASSWORD_RESET&from=2026-12-01T00:00:00Z&before=2026-12-05T00:00:00Z');
 fireEvent.change(screen.getByLabelText('Events before (UTC, exclusive)'),{target:{value:''}});
 await user.click(screen.getByRole('button',{name:'Apply event period'}));await screen.findByText('Security events · Page 1');
 expect(vi.mocked(api).mock.lastCall![0]).toContain('&from=2026-12-01T00:00:00Z');expect(vi.mocked(api).mock.lastCall![0]).not.toContain('&before=');
 fireEvent.change(screen.getByLabelText('Events from (UTC, inclusive)'),{target:{value:''}});
 fireEvent.change(screen.getByLabelText('Events before (UTC, exclusive)'),{target:{value:'2026-12-05'}});
 await user.click(screen.getByRole('button',{name:'Apply event period'}));await screen.findByText(/Event 40:/);
 expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=0&action=PASSWORD_RESET&before=2026-12-05T00:00:00Z');
 await user.click(screen.getByRole('button',{name:'Clear event period'}));await screen.findByText(/Event 40:/);
 expect(vi.mocked(api).mock.lastCall![0]).toBe('/api/v1/admin/audit?page=0&action=PASSWORD_RESET');
 expect((screen.getByLabelText('Events before (UTC, exclusive)') as HTMLInputElement).value).toBe('');
});
