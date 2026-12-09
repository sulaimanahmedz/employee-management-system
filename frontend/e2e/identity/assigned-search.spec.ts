import {test,expect,type Page} from '@playwright/test';
async function signIn(page:Page,login:string,password:string) {
 await page.goto('/');await page.getByLabel('Login',{exact:true}).fill(login);await page.getByLabel('Password',{exact:true}).fill(password);
 await page.getByRole('button',{name:'Sign in',exact:true}).click();await expect(page.getByRole('button',{name:'Sign out',exact:true})).toBeVisible();
}
test.describe('Assigned employee search',()=>{
 test('searches only granted profiles, clears filters and recovers from failed reads',async({page,browser},info)=>{
  const password=process.env.EMS_E2E_PASSWORD!;const login=`assigned-search-${info.project.name}`;
  const hr=await browser.newContext({baseURL:'http://127.0.0.1:5173'});
  const member=await browser.newContext({baseURL:'http://127.0.0.1:5173',viewport:page.viewportSize()!});
  const ids:number[]=[];let hrHeaders:Record<string,string>={};
  try {
   const hrPage=await hr.newPage();await signIn(hrPage,'synthetic-hr',password);
   const hcsrf=await(await hr.request.get('/api/v1/auth/csrf')).json();
   hrHeaders={[hcsrf.headerName]:hcsrf.token};
   for(const [lastName,department,jobTitle] of [['One','Research%_','Engineer'],['Two','QA','Analyst'],['Outside','Research%_','Engineer']]) {
    const result=await hr.request.post('/api/v1/employees',{headers:{[hcsrf.headerName]:hcsrf.token},data:{firstName:'Synthetic',lastName,email:`${login}-${lastName}@example.com`,department,jobTitle,status:'ACTIVE'}});
    expect(result.status()).toBe(201);ids.push((await result.json()).id);
   }
   await signIn(page,'synthetic-admin',password);const csrf=await(await page.request.get('/api/v1/auth/csrf')).json();
   const response=await page.request.post('/api/v1/admin/accounts',{headers:{[csrf.headerName]:csrf.token},data:{login,password,role:'MANAGER'}});
   expect(response.status()).toBe(201);const account=await response.json();
   expect((await page.request.put(`/api/v1/admin/accounts/${account.id}/scope`,{headers:{[csrf.headerName]:csrf.token},data:{employeeId:null,teamEmployeeIds:ids.slice(0,2)}})).status()).toBe(200);
   const user=await member.newPage();await signIn(user,login,password);
   const search=user.getByLabel('Search assigned employees');const apply=user.getByRole('button',{name:'View assigned employees'});
   await search.fill('  ENGINEER  ');await apply.click();
   await expect(user.getByRole('status')).toContainText('Matching assigned employees: 1');
   await expect(user.getByRole('region',{name:`Employee ${ids[0]}`,exact:true})).toContainText('Synthetic One');
   await expect(user.getByRole('region',{name:`Employee ${ids[1]}`,exact:true})).toHaveCount(0);
   await expect(user.getByText('Synthetic Outside',{exact:true})).toHaveCount(0);
   expect((await member.request.get(`/api/v1/self/employees/${ids[2]}`)).status()).toBe(403);
   expect((await member.request.get('/api/v1/self/employees/directory',{params:{q:'x'.repeat(101)}})).status()).toBe(400);
   await search.fill('Synthetic Two');await search.press('Enter');await expect(user.getByRole('region',{name:`Employee ${ids[1]}`,exact:true})).toBeVisible();
   await user.getByRole('button',{name:`View employee ${ids[1]}`,exact:true}).click();await expect(user.getByRole('heading',{name:'Synthetic Two'})).toBeVisible();
   await search.fill('%_');await apply.click();await expect(user.getByRole('status')).toContainText('Matching assigned employees: 1');
   await search.fill('does-not-match');await apply.click();await expect(user.getByRole('status')).toContainText('Matching assigned employees: 0');
   await expect(user.getByRole('heading',{name:'My employee access'})).toBeVisible();
   await user.getByRole('button',{name:'Clear search',exact:true}).click();await expect(search).toHaveValue('');await expect(user.getByRole('status')).toContainText('Matching assigned employees: 2');
   await search.fill('QA');await member.setOffline(true);
   try {await apply.click();await expect(user.getByRole('alert')).toContainText('Unable to load');await expect(user.getByRole('region',{name:`Employee ${ids[0]}`,exact:true})).toHaveCount(0);}
   finally {await member.setOffline(false);}
   await expect(search).toHaveValue('QA');await apply.click();await expect(user.getByRole('region',{name:`Employee ${ids[1]}`,exact:true})).toBeVisible();
   expect(await user.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
  } finally {
   try {
    for(const id of ids) expect((await hr.request.delete(`/api/v1/employees/${id}`,{headers:hrHeaders})).status()).toBe(204);
   } finally {await member.close();await hr.close();}
  }
 });
});
