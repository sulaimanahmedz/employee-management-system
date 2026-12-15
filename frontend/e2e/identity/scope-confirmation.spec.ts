import {test,expect,type Page} from '@playwright/test';
async function signIn(page:Page,login:string,password:string) {
 await page.goto('/');await page.getByLabel('Login',{exact:true}).fill(login);await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
}
async function save(page:Page,accept:boolean,expected:string) {
 const waiting=page.waitForEvent('dialog');const click=page.getByRole('button',{name:'Save employee scope'}).click();const dialog=await waiting;
 expect(dialog.message()).toContain(expected);expect(dialog.message()).toContain('Existing sessions will be revoked and issued reset tokens cancelled');
 if(accept)await dialog.accept();else await dialog.dismiss();await click;
}
test.describe('Confirm employee scope replacement',()=>{
 test('validates exact IDs, cancels, rejects missing assignments, retries grants and removes all scope with session revocation',async({page,browser},info)=>{
  const password=process.env.EMS_E2E_PASSWORD!;const login=`scope-confirm-${info.project.name}`;
  const hr=await browser.newContext({baseURL:'http://127.0.0.1:5173'});const member=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});
  const ids:number[]=[];let hrHeaders:Record<string,string>={};
  try {
   const hrPage=await hr.newPage();await signIn(hrPage,'synthetic-hr',password);const hc=await(await hr.request.get('/api/v1/auth/csrf')).json();hrHeaders={[hc.headerName]:hc.token};
   for(const lastName of ['Linked','Team']) {
    const response=await hr.request.post('/api/v1/employees',{headers:hrHeaders,data:{firstName:'Synthetic',lastName,email:`${login}-${lastName}@example.com`,department:'QA',jobTitle:'Analyst',status:'ACTIVE'}});
    expect(response.status()).toBe(201);ids.push((await response.json()).id);
   }
   await signIn(page,'synthetic-admin',password);const csrf=await(await page.request.get('/api/v1/auth/csrf')).json();const actor=await(await page.request.get('/api/v1/auth/profile')).json();
   const created=await page.request.post('/api/v1/admin/accounts',{headers:{[csrf.headerName]:csrf.token},data:{login,password,role:'MANAGER'}});expect(created.status()).toBe(201);const account=await created.json();
   const user=await member.newPage();await signIn(user,login,password);
   await page.getByLabel('Account to manage').fill(String(account.id));await page.getByRole('button',{name:'Load account'}).click();await expect(page.getByText(`Managing ${login}`)).toBeVisible();
   page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Issue reset token'}).click();await expect(page.getByLabel('Issued reset token')).toHaveValue(/^[0-9a-f]{64}$/);
   let scopeWrites=0;page.on('request',request=>{if(request.method()==='PUT'&&request.url().endsWith(`/accounts/${account.id}/scope`))scopeWrites++;});
   await page.getByLabel('Linked employee ID').fill('9007199254740993');await page.getByRole('button',{name:'Save employee scope'}).click();await expect(page.getByRole('status')).toContainText('Employee IDs must be positive decimal');await expect(page.getByLabel('Linked employee ID')).toHaveValue('9007199254740993');await expect(page.getByLabel('Issued reset token')).toBeVisible();expect(scopeWrites).toBe(0);
   await page.getByLabel('Linked employee ID').fill('');await page.getByLabel('Team employee IDs').fill(`${ids[0]},,${ids[1]}`);await page.getByRole('button',{name:'Save employee scope'}).click();await expect(page.getByRole('status')).toContainText('do not leave empty entries');expect(scopeWrites).toBe(0);
   await page.getByLabel('Team employee IDs').fill(Array(101).fill(String(ids[0])).join(','));await page.getByRole('button',{name:'Save employee scope'}).click();await expect(page.getByRole('status')).toContainText('at most 100');expect(scopeWrites).toBe(0);
   await page.getByLabel('Linked employee ID').fill(String(ids[0]));await page.getByLabel('Team employee IDs').fill(String(ids[1]));
   const target=`Replace employee scope for ${login} (account ${account.id})? Linked employee: ${ids[0]}. Team employee IDs: ${ids[1]}.`;
   await save(page,false,target);await expect(page.getByLabel('Issued reset token')).toBeVisible();
   expect(await(await page.request.get(`/api/v1/admin/accounts/${account.id}/scope`)).json()).toEqual({employeeId:null,teamEmployeeIds:[]});expect((await member.request.get('/api/v1/auth/profile')).status()).toBe(200);
   await page.getByLabel('Team employee IDs').fill('999999999');await save(page,true,'Team employee IDs: 999999999.');await expect(page.getByRole('status')).toContainText('Account operation failed');await expect(page.getByLabel('Issued reset token')).toHaveCount(0);
   expect(await(await page.request.get(`/api/v1/admin/accounts/${account.id}/scope`)).json()).toEqual({employeeId:null,teamEmployeeIds:[]});expect((await member.request.get('/api/v1/auth/profile')).status()).toBe(200);
   await page.getByLabel('Team employee IDs').fill(String(ids[1]));await save(page,true,target);await expect(page.getByRole('status')).toContainText('Employee scope saved.');
   await user.getByRole('button',{name:'View my account'}).click();await expect(user.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();await signIn(user,login,password);
   await user.getByRole('button',{name:'View assigned employees'}).click();await expect(user.getByRole('region',{name:`Employee ${ids[0]}`,exact:true})).toBeVisible();await expect(user.getByRole('region',{name:`Employee ${ids[1]}`,exact:true})).toBeVisible();
   await page.getByLabel('Linked employee ID').fill('');await page.getByLabel('Team employee IDs').fill('');await save(page,true,'Linked employee: none. Team employee IDs: none.');await expect(page.getByRole('status')).toContainText('Employee scope saved.');
   expect((await member.request.get('/api/v1/auth/profile')).status()).toBe(401);await signIn(user,login,password);expect((await member.request.get(`/api/v1/self/employees/${ids[0]}`)).status()).toBe(403);expect((await member.request.get(`/api/v1/self/employees/${ids[1]}`)).status()).toBe(403);
   for(const action of ['LINK_CHANGED','TEAM_CHANGED']) {
    const events=await(await page.request.get(`/api/v1/admin/audit?action=${action}&subjectId=${account.id}`)).json();expect(events).toHaveLength(2);for(const event of events)expect(event).toMatchObject({action,actorId:actor.id,subjectId:account.id});
   }
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect(await user.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  } finally {
   try {for(const id of ids)expect((await hr.request.delete(`/api/v1/employees/${id}`,{headers:hrHeaders})).status()).toBe(204);}
   finally {await member.close();await hr.close();}
  }
 });
});
