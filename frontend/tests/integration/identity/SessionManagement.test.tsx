import {afterEach,expect,it,vi} from 'vitest';
import {cleanup,render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AuthShell from '../../../src/features/identity/AuthShell';
import {setCsrfToken} from '../../../src/lib/api';
afterEach(()=>{cleanup();setCsrfToken(undefined);vi.unstubAllGlobals();vi.restoreAllMocks();});
it('uses CSRF for self revocation and removes the authenticated workspace after success',async()=>{
 vi.spyOn(window,'confirm').mockReturnValue(true);
 vi.stubGlobal('fetch',vi.fn(async(url:string,options?:RequestInit)=>{
  if(url.endsWith('/csrf'))return Response.json({headerName:'X-CSRF-TOKEN',token:'synthetic'});
  if(url.endsWith('/session'))return Response.json({login:'synthetic-user',authorities:['ROLE_EMPLOYEE']});
  expect(url).toBe('/api/v1/auth/sessions/revoke-all');expect(options?.method).toBe('POST');expect(options?.headers).toEqual(expect.objectContaining({'X-CSRF-TOKEN':'synthetic'}));return new Response(null,{status:204});
 }));render(<AuthShell/>);await userEvent.setup().click(await screen.findByRole('button',{name:'Sign out all sessions'}));await screen.findByRole('heading',{name:'Sign in'});expect(screen.queryByRole('region',{name:'Session management'})).toBeNull();
});
