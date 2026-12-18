import {test,expect,type Page} from '@playwright/test';
async function signIn(page:Page,login:string,password=process.env.EMS_E2E_PASSWORD!){
 await page.goto('/');await page.getByLabel('Login',{exact:true}).fill(login);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
}
test.describe('Confirm password recovery issuance',()=>{
 test('cancels replacement, retries failed issuance, rejects the superseded token and audits successful issues',async({page,browser},info)=>{
  test.setTimeout(150_000);
  await signIn(page,'synthetic-admin');const csrf=await(await page.context().request.get('/api/v1/auth/csrf')).json();const login=`issue-reset-${info.project.name}`;
  const created=await page.context().request.post('/api/v1/admin/accounts',{headers:{[csrf.headerName]:csrf.token},data:{login,password:process.env.EMS_E2E_PASSWORD,role:'EMPLOYEE'}});expect(created.status()).toBe(201);const account=await created.json();const actor=await(await page.context().request.get('/api/v1/auth/profile')).json();
  const target=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});const recovery=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});
  try {
   const employee=await target.newPage();await signIn(employee,login);await expect(employee.getByRole('button',{name:'Cancel issued reset token'})).toHaveCount(0);
   await page.getByLabel('Account to manage').fill(String(account.id));await page.getByRole('button',{name:'Load account'}).click();page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Issue reset token'}).click();const token=await page.getByLabel('Issued reset token').inputValue();
   const action=page.getByRole('button',{name:'Issue reset token'});page.once('dialog',async dialog=>{expect(dialog.message()).toContain(`Issue a new reset token for ${login} (account ${account.id})?`);expect(dialog.message()).toContain('Any previous recovery token will stop working');await dialog.dismiss();});await action.click();await expect(page.getByLabel('Issued reset token')).toHaveValue(token);
   await page.context().setOffline(true);page.once('dialog',dialog=>dialog.accept());try{await action.click();await expect(page.getByText(/Account operation failed/)).toBeVisible();}finally{await page.context().setOffline(false);}
   await expect(page.getByLabel('Issued reset token')).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
   page.once('dialog',dialog=>dialog.accept());await action.click();await expect(page.getByLabel('Issued reset token')).toBeVisible();const next=await page.getByLabel('Issued reset token').inputValue();expect(next).not.toBe(token);
   await employee.getByRole('button',{name:'View my account'}).click();await expect(employee.getByRole('region',{name:'My account'})).toContainText(login);
   const reset=await recovery.newPage();await reset.goto('/');await reset.getByLabel('Reset token',{exact:true}).fill(token);await reset.getByLabel('Replacement password').fill(process.env.EMS_E2E_PASSWORD!+'new');await reset.getByRole('button',{name:'Reset password',exact:true}).click();await expect(reset.getByText(/Unable to reset/)).toBeVisible();
   const review=page.getByRole('region',{name:'Security event review'});await review.getByLabel('Subject account ID').fill(String(account.id));await review.getByRole('button',{name:'Apply subject filter'}).click();await expect(review.getByRole('listitem').first()).toBeVisible();await review.getByLabel('Security event action').selectOption('RESET_ISSUED');await expect(review.getByRole('listitem')).toHaveCount(2);await expect(review.getByRole('listitem').first()).toContainText(`actor ${actor.id} — subject ${account.id}`);
   await reset.getByLabel('Reset token',{exact:true}).fill(next);
   let resetWrites=0;reset.on('request',request=>{if(request.method()==='POST'&&request.url().endsWith('/auth/reset'))resetWrites++;});
   for(const invalid of ['short','😀'.repeat(19)]) {
    await reset.getByLabel('Replacement password').fill(invalid);await reset.getByRole('button',{name:'Reset password',exact:true}).click();await expect(reset.getByRole('status')).toContainText('Your reset token has not been submitted');await expect(reset.getByLabel('Reset token',{exact:true})).toHaveValue(next);expect(resetWrites).toBe(0);
   }
   expect(await reset.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
   // All recovery suites share one server admission bucket for /auth/reset (5 attempts per 60 s, see LoginAttemptService).
   // A throttled attempt is refused before the token is looked up, so it stays valid: resubmit until admitted, then require success.
   const replacement='😀'.repeat(18);
   await expect(async()=>{
    await reset.getByLabel('Reset token',{exact:true}).fill(next);await reset.getByLabel('Replacement password').fill(replacement);
    const [submitted]=await Promise.all([reset.waitForResponse(response=>response.request().method()==='POST'&&response.url().endsWith('/auth/reset')),reset.getByRole('button',{name:'Reset password',exact:true}).click()]);
    expect(submitted.status()).toBe(204);
   }).toPass({intervals:[5_000],timeout:75_000});
   await expect(reset.getByText(/Password reset\./)).toBeVisible();
   await signIn(reset,login,replacement);
  } finally {await target.close();await recovery.close();}
 });
});
