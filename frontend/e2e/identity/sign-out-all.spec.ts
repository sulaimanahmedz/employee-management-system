import {test,expect,type Page} from '@playwright/test';
async function signIn(page:Page,login:string){
 await page.goto('/');await page.getByLabel('Login',{exact:true}).fill(login);await page.getByLabel('Password',{exact:true}).fill(process.env.EMS_E2E_PASSWORD!);await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
}
test.describe('Self-service sign out all sessions',()=>{
 test('confirms, recovers from failure, revokes two browsers and allows fresh login without changing password',async({page,browser},info)=>{
  await signIn(page,'synthetic-admin');const csrf=await(await page.context().request.get('/api/v1/auth/csrf')).json();const login=`signout-all-${info.project.name}`;
  const created=await page.context().request.post('/api/v1/admin/accounts',{headers:{[csrf.headerName]:csrf.token},data:{login,password:process.env.EMS_E2E_PASSWORD,role:'EMPLOYEE'}});expect(created.status()).toBe(201);const account=await created.json();
  const first=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});const second=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});
  try {
   const one=await first.newPage();const two=await second.newPage();await signIn(one,login);await signIn(two,login);
   one.once('dialog',dialog=>dialog.dismiss());await one.getByRole('button',{name:'Sign out all sessions'}).click();expect((await first.request.get('/api/v1/auth/profile')).status()).toBe(200);
   await first.setOffline(true);one.once('dialog',dialog=>dialog.accept());try{await one.getByRole('button',{name:'Sign out all sessions'}).click();await expect(one.getByRole('region',{name:'Session management'}).getByRole('alert')).toBeVisible();}finally{await first.setOffline(false);}
   expect(await one.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect((await one.getByRole('button',{name:'Sign out all sessions'}).boundingBox())!.height).toBeGreaterThanOrEqual(44);
   one.once('dialog',dialog=>dialog.accept());await one.getByRole('button',{name:'Sign out all sessions'}).click();await expect(one.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();
   await two.getByRole('button',{name:'View my account'}).click();await expect(two.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();
   expect((await page.context().request.get('/api/v1/auth/profile')).status()).toBe(200);
   const review=page.getByRole('region',{name:'Security event review'});await review.getByLabel('Subject account ID').fill(String(account.id));await review.getByRole('button',{name:'Apply subject filter'}).click();await expect(review.getByRole('listitem').first()).toBeVisible();await review.getByLabel('Security event action').selectOption('SESSIONS_REVOKED');await expect(review.getByRole('listitem')).toHaveCount(1);await expect(review.getByRole('listitem')).toContainText(`actor ${account.id} — subject ${account.id}`);
   await signIn(one,login);
  } finally {await first.close();await second.close();}
 });
});
