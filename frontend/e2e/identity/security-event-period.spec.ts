import {test,expect} from '@playwright/test';
test.describe('Security event UTC period investigation',()=>{
 test('combines period and action, rejects reversed bounds and recovers from transport failure',async({page,context})=>{
  await page.goto('/');await page.getByLabel('Login',{exact:true}).fill('synthetic-admin');await page.getByLabel('Password',{exact:true}).fill(process.env.EMS_E2E_PASSWORD!);await page.getByRole('button',{name:'Sign in',exact:true}).click();
  const review=page.getByRole('region',{name:'Security event review'});await expect(review).toBeVisible();
  await review.getByLabel('Security event action').selectOption('SESSION_ESTABLISHED');await expect(review.getByRole('listitem').first()).toBeVisible();
  await review.getByLabel('Events from (UTC, inclusive)').fill('2000-01-01');await review.getByLabel('Events before (UTC, exclusive)').fill('2099-01-01');await review.getByRole('button',{name:'Apply event period'}).click();
  await expect(review.getByRole('listitem').first()).toContainText('SESSION_ESTABLISHED');
  await review.getByLabel('Events before (UTC, exclusive)').fill('1999-01-01');await review.getByRole('button',{name:'Apply event period'}).click();await expect(review.getByRole('alert')).toBeVisible();await expect(review.getByRole('listitem')).toHaveCount(0);
  await review.getByLabel('Events before (UTC, exclusive)').fill('2099-01-01');await review.getByRole('button',{name:'Apply event period'}).click();await expect(review.getByRole('listitem').first()).toBeVisible();
  await context.setOffline(true);try{await review.getByRole('button',{name:'View recent security events'}).click();await expect(review.getByRole('alert')).toBeVisible();await expect(review.getByRole('listitem')).toHaveCount(0);}finally{await context.setOffline(false);}
  await review.getByRole('button',{name:'Retry security events'}).click();await expect(review.getByRole('listitem').first()).toBeVisible();
  await review.getByLabel('Events from (UTC, inclusive)').fill('2098-01-01');await review.getByRole('button',{name:'Apply event period'}).click();await expect(review.getByText('No security events on this page.')).toBeVisible();
  await review.getByRole('button',{name:'Clear event period'}).click();await expect(review.getByRole('listitem').first()).toContainText('SESSION_ESTABLISHED');await expect(review.getByLabel('Security event action')).toHaveValue('SESSION_ESTABLISHED');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();expect((await review.getByRole('button',{name:'Apply event period'}).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.getByRole('button',{name: 'Sign out', exact: true }).click();await expect(page.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();expect((await context.request.get('/api/v1/admin/audit?from=2000-01-01T00:00:00Z')).status()).toBe(401);
 });
});
