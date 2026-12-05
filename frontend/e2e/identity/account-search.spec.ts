import {test,expect} from '@playwright/test';
test.describe('Account login search',()=>{
 test('combines literal search with role/status and preserves applied search through recovery',async({page,context},info)=>{
  await page.goto('/');await page.getByLabel('Login',{exact:true}).fill('synthetic-admin');await page.getByLabel('Password',{exact:true}).fill(process.env.EMS_E2E_PASSWORD!);await page.getByRole('button',{name:'Sign in',exact:true}).click();
  const directory=page.getByRole('region',{name:'Account directory'});await expect(directory).toBeVisible();
  const csrf=await(await context.request.get('/api/v1/auth/csrf')).json();const prefix=`lookup_${info.project.name}`;
  for(let i=0;i<11;i++){
   const response=await context.request.post('/api/v1/admin/accounts',{headers:{[csrf.headerName]:csrf.token},data:{login:`${prefix}-${i}`,password:process.env.EMS_E2E_PASSWORD!,role:'EMPLOYEE'}});expect(response.status()).toBe(201);
  }
  expect((await context.request.get('/api/v1/admin/accounts?q='+ 'x'.repeat(65))).status()).toBe(400);
  await directory.getByLabel('Filter accounts by role').selectOption('EMPLOYEE');await expect(directory.getByRole('button',{name:'View accounts'})).toBeEnabled();
  await directory.getByLabel('Filter accounts by status').selectOption('true');await expect(directory.getByRole('button',{name:'View accounts'})).toBeEnabled();
  const input=directory.getByLabel('Search account logins');await input.fill(prefix.toUpperCase());await directory.getByRole('button',{name:'Search accounts',exact:true}).click();
  await expect(directory.getByText('11 accounts · Page 1 of 2')).toBeVisible();await expect(directory.getByRole('listitem')).toHaveCount(10);
  for(const text of await directory.getByRole('listitem').allTextContents())expect(text).toContain(prefix);
  await directory.getByRole('button',{name:'Next accounts'}).click();await expect(directory.getByText('11 accounts · Page 2 of 2')).toBeVisible();await expect(directory.getByRole('listitem')).toHaveCount(1);
  await context.setOffline(true);try{await directory.getByRole('button',{name:'View accounts'}).click();await expect(directory.getByRole('alert')).toBeVisible();await expect(directory.getByRole('listitem')).toHaveCount(0);}finally{await context.setOffline(false);}
  await directory.getByRole('button',{name:'View accounts'}).click();await expect(directory.getByText('11 accounts · Page 1 of 2')).toBeVisible();await expect(input).toHaveValue(prefix.toUpperCase());
  await input.fill('%');await directory.getByRole('button',{name:'Search accounts',exact:true}).click();await expect(directory.getByText('0 accounts · Page 1 of 1')).toBeVisible();
  await directory.getByRole('button',{name:'Clear account search'}).click();await expect(input).toHaveValue('');await expect(directory.getByLabel('Filter accounts by role')).toHaveValue('EMPLOYEE');await expect(directory.getByLabel('Filter accounts by status')).toHaveValue('true');await expect(directory.getByRole('listitem')).toHaveCount(10);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button',{name: 'Sign out', exact: true }).click();await expect(page.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();expect((await context.request.get('/api/v1/admin/accounts?q=lookup')).status()).toBe(401);
 });
});
