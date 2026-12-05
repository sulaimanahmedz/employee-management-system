import {test,expect} from '@playwright/test';
test.describe('Administrator account creation audit',()=>{
 test('reviews an attributed creation and does not record duplicate failures as creations',async({page,context},info)=>{
  await page.goto('/');await page.getByLabel('Login',{exact:true}).fill('synthetic-admin');await page.getByLabel('Password',{exact:true}).fill(process.env.EMS_E2E_PASSWORD!);await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Create account'})).toBeVisible();
  const actor=await(await context.request.get('/api/v1/auth/profile')).json();const login=`creation-audit-${info.project.name}`;
  await page.getByLabel('Account login',{exact:true}).fill(login);await page.getByLabel('Initial password').fill(process.env.EMS_E2E_PASSWORD!);await page.getByRole('button',{name:'Create account',exact:true}).click();
  await expect(page.getByText(`Created ${login} with role EMPLOYEE.`)).toBeVisible();
  const directory=await(await context.request.get(`/api/v1/admin/accounts?q=${login}`)).json();expect(directory.items).toHaveLength(1);const target=directory.items[0].id;
  const review=page.getByRole('region',{name:'Security event review'});
  await review.getByLabel('Subject account ID').fill(String(target));await review.getByRole('button',{name:'Apply subject filter'}).click();await expect(review.getByRole('listitem')).toHaveCount(1);
  await review.getByLabel('Security event action').selectOption('ACCOUNT_CREATED');await expect(review.getByRole('listitem')).toHaveCount(1);
  await expect(review.getByRole('listitem')).toContainText(`ACCOUNT_CREATED — actor ${actor.id} — subject ${target}`);
  expect(await review.textContent()).not.toContain(process.env.EMS_E2E_PASSWORD!);
  await page.getByLabel('Account login',{exact:true}).fill(login);await page.getByLabel('Initial password').fill(process.env.EMS_E2E_PASSWORD!);await page.getByRole('button',{name:'Create account',exact:true}).click();
  await expect(page.getByText('Account login is unavailable')).toBeVisible();
  await review.getByRole('button',{name:'View recent security events'}).click();await expect(review.getByRole('listitem')).toHaveCount(1);
  await context.setOffline(true);try{await review.getByRole('button',{name:'View recent security events'}).click();await expect(review.getByRole('alert')).toBeVisible();await expect(review.getByRole('listitem')).toHaveCount(0);}finally{await context.setOffline(false);}
  await review.getByRole('button',{name:'Retry security events'}).click();await expect(review.getByRole('listitem')).toHaveCount(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect((await review.getByLabel('Security event action').boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button',{name: 'Sign out', exact: true }).click();await expect(page.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();expect((await context.request.get('/api/v1/admin/audit?action=ACCOUNT_CREATED')).status()).toBe(401);
 });
});
