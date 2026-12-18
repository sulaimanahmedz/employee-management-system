import {cleanup,fireEvent,render,screen} from '@testing-library/react';
import {afterEach,expect,it,vi} from 'vitest';
import PasswordReset from '../../../src/features/identity/PasswordReset';
import {setCsrfToken} from '../../../src/lib/api';
afterEach(()=>{cleanup();setCsrfToken(undefined);vi.unstubAllGlobals();});
it('retains invalid recovery drafts without HTTP and submits an exact corrected Unicode password with CSRF',async()=>{
 const password='😀'.repeat(18);const fetcher=vi.fn(async(url:string,options?:RequestInit)=>{
  if(url.endsWith('/csrf'))return Response.json({headerName:'X-CSRF-TOKEN',token:'synthetic'});
  expect(url).toBe('/api/v1/auth/reset');expect(options?.headers).toEqual(expect.objectContaining({'X-CSRF-TOKEN':'synthetic'}));expect(JSON.parse(String(options?.body))).toEqual({token:'synthetic-ticket',newPassword:password});return new Response(null,{status:204});
 });vi.stubGlobal('fetch',fetcher);render(<PasswordReset/>);
 const token=screen.getByLabelText('Reset token');const replacement=screen.getByLabelText('Replacement password');const submit=screen.getByRole('button',{name:'Reset password'});
 fireEvent.change(token,{target:{value:'synthetic-ticket'}});
 for(const invalid of ['short','😀'.repeat(19),' '.repeat(15)]){
  fireEvent.change(replacement,{target:{value:invalid}});fireEvent.click(submit);expect(screen.getByRole('status').textContent).toContain('has not been submitted');expect(fetcher).not.toHaveBeenCalled();expect((token as HTMLInputElement).value).toBe('synthetic-ticket');expect((replacement as HTMLInputElement).value).toBe(invalid);
 }
 fireEvent.change(replacement,{target:{value:password}});fireEvent.click(submit);await screen.findByText('Password reset. Sign in with your new password.');expect(fetcher).toHaveBeenCalledTimes(2);expect((token as HTMLInputElement).value).toBe('');expect((replacement as HTMLInputElement).value).toBe('');
});
