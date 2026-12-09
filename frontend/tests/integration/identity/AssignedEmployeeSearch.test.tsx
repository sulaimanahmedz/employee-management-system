import {cleanup,render,screen} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {afterEach,expect,it,vi} from 'vitest';
import ScopedEmployees from '../../../src/features/identity/ScopedEmployees';
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('sends literal search through the HTTP client and preserves it after server validation errors',async()=>{
 let failed=true;
 const fetcher=vi.fn(async(url:string,options?:RequestInit)=>{
  expect(options?.headers).toEqual(expect.objectContaining({'Content-Type':'application/json'}));
  expect(url).toBe('/api/v1/self/employees/directory?q=Research%20%26%20QA');
  if(failed)return Response.json({detail:'Unavailable'},{status:400});
  return Response.json([{id:12,firstName:'Synthetic',lastName:'Search',department:'Research & QA',jobTitle:'Analyst'}]);
 });vi.stubGlobal('fetch',fetcher);
 render(<ScopedEmployees/>);const user=userEvent.setup();
 await user.type(screen.getByLabelText('Search assigned employees'),'Research & QA');
 await user.click(screen.getByRole('button',{name:'View assigned employees'}));
 await screen.findByRole('alert');expect(screen.queryByRole('status')).toBeNull();
 failed=false;await user.click(screen.getByRole('button',{name:'View assigned employees'}));
 expect((await screen.findByRole('region',{name:'Employee 12'})).textContent).toContain('Synthetic Search');
 expect(screen.getByRole('status').textContent).toContain('Search: Research & QA');expect(fetcher).toHaveBeenCalledTimes(2);
});
