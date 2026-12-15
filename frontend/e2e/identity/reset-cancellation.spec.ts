import {test,expect,type Page} from '@playwright/test';
async function signIn(page:Page,login:string){
 await page.goto('/');await page.getByLabel('Login',{exact:true}).fill(login);await page.getByLabel('Password',{exact:true}).fill(process.env.EMS_E2E_PASSWORD!);await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
}
test.describe('Withdraw password recovery',()=>{
 test('confirms cancellation, recovers from failure, rejects the withdrawn token and keeps the current session usable',async({page,browser},info)=>{
  await signIn(page,'synthetic-admin');const csrf=await(await page.context().request.get('/api/v1/auth/csrf')).json();const login=`cancel-reset-${info.project.name}`;
  const created=await page.context().request.post('/api/v1/admin/accounts',{headers:{[csrf.headerName]:csrf.token},data:{login,password:process.env.EMS_E2E_PASSWORD,role:'EMPLOYEE'}});expect(created.status()).toBe(201);const account=await created.json();const actor=await(await page.context().request.get('/api/v1/auth/profile')).json();
  const target=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});const recovery=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});
  try {
   const employee=await target.newPage();await signIn(employee,login);await expect(employee.getByRole('button',{name:'Cancel issued reset token'})).toHaveCount(0);
   await page.getByLabel('Account to manage').fill(String(account.id));await page.getByRole('button',{name:'Load account'}).click();page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Issue reset token'}).click();const token=await page.getByLabel('Issued reset token').inputValue();
   const action=page.getByRole('button',{name:'Cancel issued reset token'});page.once('dialog',dialog=>dialog.dismiss());await action.click();await expect(page.getByLabel('Issued reset token')).toHaveValue(token);
   await page.context().setOffline(true);page.once('dialog',dialog=>dialog.accept());try{await action.click();await expect(page.getByText(/Account operation failed/)).toBeVisible();}finally{await page.context().setOffline(false);}
   await expect(page.getByLabel('Issued reset token')).toHaveCount(0);expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect((await action.boundingBox())!.height).toBeGreaterThanOrEqual(44);
   page.once('dialog',dialog=>dialog.accept());await action.click();await expect(page.getByText('Reset token cancellation completed. Existing sessions and password are unchanged.')).toBeVisible();
   await employee.getByRole('button',{name:'View my account'}).click();await expect(employee.getByRole('region',{name:'My account'})).toContainText(login);
   const reset=await recovery.newPage();await reset.goto('/');await reset.getByLabel('Reset token',{exact:true}).fill(token);await reset.getByLabel('Replacement password').fill(process.env.EMS_E2E_PASSWORD!+'new');await reset.getByRole('button',{name:'Reset password',exact:true}).click();await expect(reset.getByText(/Unable to reset/)).toBeVisible();
   const review=page.getByRole('region',{name:'Security event review'});await review.getByLabel('Subject account ID').fill(String(account.id));await review.getByRole('button',{name:'Apply subject filter'}).click();await expect(review.getByRole('listitem').first()).toBeVisible();await review.getByLabel('Security event action').selectOption('RESET_CANCELLED');await expect(review.getByRole('listitem')).toHaveCount(1);await expect(review.getByRole('listitem')).toContainText(`actor ${actor.id} — subject ${account.id}`);
   page.once('dialog',dialog=>dialog.accept());await page.getByRole('button',{name:'Issue reset token'}).click();const next=await page.getByLabel('Issued reset token').inputValue();await reset.getByLabel('Reset token',{exact:true}).fill(next);await reset.getByLabel('Replacement password').fill(process.env.EMS_E2E_PASSWORD!);await reset.getByRole('button',{name:'Reset password',exact:true}).click();await expect(reset.getByText(/Password reset\./)).toBeVisible();
   await signIn(reset,login);
  } finally {await target.close();await recovery.close();}
 });
});
