import {test,expect,type Page} from '@playwright/test';
async function signIn(page:Page,login:string,password:string) {
 await page.goto('/');await page.getByLabel('Login',{exact:true}).fill(login);await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
}
async function save(page:Page,accept:boolean,expected:string) {
 const waiting=page.waitForEvent('dialog');const click=page.getByRole('button',{name:'Save account access'}).click();const dialog=await waiting;
 expect(dialog.message()).toContain(expected);expect(dialog.message()).toContain('Existing sessions will be revoked and issued reset tokens cancelled');
 if(accept)await dialog.accept();else await dialog.dismiss();await click;
}
test.describe('Account access change confirmation',()=>{
 test('cancels without mutation, recovers from failure and confirms deactivation and reactivation',async({page,browser},info)=>{
  const password=process.env.EMS_E2E_PASSWORD!;const login=`access-confirm-${info.project.name}`;
  const member=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});
  try {
   await signIn(page,'synthetic-admin',password);const csrf=await(await page.request.get('/api/v1/auth/csrf')).json();
   const actor=await(await page.request.get('/api/v1/auth/profile')).json();
   const created=await page.request.post('/api/v1/admin/accounts',{headers:{[csrf.headerName]:csrf.token},data:{login,password,role:'MANAGER'}});expect(created.status()).toBe(201);const account=await created.json();
   const user=await member.newPage();await signIn(user,login,password);
   await page.getByLabel('Account to manage').fill(String(account.id));await page.getByRole('button',{name:'Load account'}).click();await expect(page.getByText(`Managing ${login}`)).toBeVisible();
   page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Issue reset token'}).click();await expect(page.getByLabel('Issued reset token')).toHaveValue(/^[0-9a-f]{64}$/);
   await page.getByLabel('Assigned role').selectOption('EMPLOYEE');await page.getByLabel('Account active').uncheck();
   const deactivation=`Save role EMPLOYEE and deactivated status for ${login} (account ${account.id})`;
   await save(page,false,deactivation);await expect(page.getByLabel('Issued reset token')).toBeVisible();
   expect(await(await page.request.get(`/api/v1/admin/accounts/${account.id}`)).json()).toMatchObject({role:'MANAGER',enabled:true});expect((await member.request.get('/api/v1/auth/profile')).status()).toBe(200);
   await page.context().setOffline(true);
   try {await save(page,true,deactivation);await expect(page.getByRole('status')).toContainText('Account operation failed');await expect(page.getByLabel('Issued reset token')).toHaveCount(0);}
   finally {await page.context().setOffline(false);}
   await expect(page.getByLabel('Assigned role')).toHaveValue('EMPLOYEE');await expect(page.getByLabel('Account active')).not.toBeChecked();
   await save(page,true,deactivation);await expect(page.getByRole('status')).toContainText('Account access saved.');
   expect(await(await page.request.get(`/api/v1/admin/accounts/${account.id}`)).json()).toMatchObject({role:'EMPLOYEE',enabled:false});
   await user.getByRole('button',{name:'View my account'}).click();await expect(user.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();
   expect((await page.request.get('/api/v1/auth/profile')).status()).toBe(200);
   await page.getByLabel('Account active').check();await save(page,true,`Save role EMPLOYEE and active status for ${login} (account ${account.id})`);await expect(page.getByRole('status')).toContainText('Account access saved.');
   await signIn(user,login,password);expect(await(await member.request.get('/api/v1/auth/profile')).json()).toMatchObject({login,role:'EMPLOYEE'});
   const audit=await(await page.request.get(`/api/v1/admin/audit?action=ACCOUNT_ACCESS_CHANGED&subjectId=${account.id}`)).json();expect(audit).toHaveLength(2);
   for(const event of audit)expect(event).toMatchObject({actorId:actor.id,subjectId:account.id,action:'ACCOUNT_ACCESS_CHANGED'});
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect(await user.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  } finally {await member.close();}
 });
});
