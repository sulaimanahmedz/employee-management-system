import {test,expect,type Page} from '@playwright/test';
async function signIn(page:Page,login:string){
 await page.goto('/');await page.getByLabel('Login',{exact:true}).fill(login);await page.getByLabel('Password',{exact:true}).fill(process.env.EMS_E2E_PASSWORD!);await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
}
test.describe('Administrator session revocation',()=>{
 test('confirms the target, recovers after failure and revokes two sessions with attributed audit',async({page,browser},info)=>{
  await signIn(page,'synthetic-admin');const csrf=await(await page.context().request.get('/api/v1/auth/csrf')).json();const login=`admin-revoke-${info.project.name}`;
  const created=await page.context().request.post('/api/v1/admin/accounts',{headers:{[csrf.headerName]:csrf.token},data:{login,password:process.env.EMS_E2E_PASSWORD,role:'EMPLOYEE'}});expect(created.status()).toBe(201);const account=await created.json();
  const actor=await(await page.context().request.get('/api/v1/auth/profile')).json();
  const first=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});const second=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});
  try {
   const one=await first.newPage();const two=await second.newPage();await signIn(one,login);await signIn(two,login);await expect(one.getByRole('button',{name:'Revoke account sessions'})).toHaveCount(0);
   await page.getByLabel('Account to manage').fill(String(account.id));await page.getByRole('button',{name:'Load account'}).click();const action=page.getByRole('button',{name:'Revoke account sessions'});await expect(action).toBeVisible();
   page.once('dialog',dialog=>dialog.dismiss());await action.click();expect((await first.request.get('/api/v1/auth/profile')).status()).toBe(200);
   await page.context().setOffline(true);page.once('dialog',dialog=>dialog.accept());try{await action.click();await expect(page.getByRole('region',{name:'Revoke account sessions'}).getByRole('status')).toContainText('Unable to confirm');}finally{await page.context().setOffline(false);}
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
   page.once('dialog',dialog=>dialog.accept());await action.click();await expect(page.getByRole('region',{name:'Revoke account sessions'}).getByRole('status')).toContainText(`Sessions revoked for ${login}`);
   for(const target of [one,two]) {await target.getByRole('button',{name:'View my account'}).click();await expect(target.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();}
   expect((await page.context().request.get('/api/v1/auth/profile')).status()).toBe(200);
   const review=page.getByRole('region',{name:'Security event review'});await review.getByLabel('Subject account ID').fill(String(account.id));await review.getByRole('button',{name:'Apply subject filter'}).click();await expect(review.getByRole('listitem').first()).toBeVisible();await review.getByLabel('Security event action').selectOption('SESSIONS_REVOKED');await expect(review.getByRole('listitem')).toHaveCount(1);await expect(review.getByRole('listitem')).toContainText(`actor ${actor.id} — subject ${account.id}`);
   await signIn(one,login);
  } finally {await first.close();await second.close();}
 });
});
