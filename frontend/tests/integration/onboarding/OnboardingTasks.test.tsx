import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import OnboardingTasks from '../../../src/features/employees/OnboardingTasks';

const requests: string[] = [];
const summaries: string[] = [];
const summary = { asOf: '2027-02-25', dueBy: '2027-03-04', overdue: 1, dueSoon: 0, later: 0, noDueDate: 0, open: 1, completed: 0, total: 1 };
/** Serves deadline-summary reads separately so the checklist request log only contains checklist reads. */
const withSummary = (handler: (input: string, options?: RequestInit) => Promise<Response>) => vi.fn(async (input: string, options?: RequestInit) => {
  if (input.includes('/onboarding-tasks/summary?')) { summaries.push(input); return Response.json(summary); }
  return handler(input, options);
});
beforeEach(() => { requests.length = 0; summaries.length = 0; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('integrates the checklist with the HTTP client and preserves global progress while filtering', async () => {
  vi.stubGlobal('fetch', withSummary(async (input: string) => {
    requests.push(input);
    const filtered = input.includes('completed=true');
    return new Response(JSON.stringify({
      items: filtered ? [] : [{ id: 1, title: 'Laptop', owner: 'IT team', dueOn: null, completed: false }],
      page: 0, totalPages: filtered ? 0 : 1, totalElements: filtered ? 0 : 1, totalTasks: 1, completedTasks: 0,
    }), { status: 200 });
  }));
  const user = userEvent.setup();
  render(<OnboardingTasks employeeId={7} />);
  await screen.findByText('Laptop');
  await user.selectOptions(screen.getByLabelText('Show onboarding tasks'), 'true');
  await screen.findByText('No tasks match these filters.');
  expect(requests.at(-1)).toContain('/api/v1/employees/7/onboarding-tasks?page=0&completed=true');
  expect(screen.getByText('0 of 1 tasks complete · 0 matching tasks')).toBeTruthy();
  expect(screen.getByText('Overdue:').closest('li')!.textContent).toBe('Overdue: 1 task'); expect(summaries).toHaveLength(1);
});

it('retains the task draft after a backend save error', async () => {
  vi.stubGlobal('fetch', withSummary(async (_input: string, options?: RequestInit) => {
    if (options?.method === 'POST') return new Response('{"detail":"Unable to save"}', { status: 409 });
    return new Response(JSON.stringify({ items: [], page: 0, totalPages: 0, totalElements: 0, totalTasks: 0, completedTasks: 0 }));
  }));
  const user = userEvent.setup();
  render(<OnboardingTasks employeeId={7} />);
  await screen.findByText('No onboarding tasks yet.');
  await user.type(screen.getByLabelText('Task title'), 'Laptop');
  await user.type(screen.getByLabelText('Owner label'), 'IT');
  await user.click(screen.getByRole('button', { name: /^Add task$/ }));
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('Unable to save'));
  expect((screen.getByLabelText('Task title') as HTMLInputElement).value).toBe('Laptop');
  expect((screen.getByLabelText('Owner label') as HTMLInputElement).value).toBe('IT');
});
it('retries a failed literal search through the HTTP client without losing the applied term',async()=>{
 let fail=true;
 vi.stubGlobal('fetch',withSummary(async(input:string)=>{
  requests.push(input);
  if(input.includes('&q=')&&fail)return Response.json({detail:'Synthetic search unavailable'},{status:503});
  return Response.json({items:[],page:0,totalPages:0,totalElements:0,totalTasks:3,completedTasks:1});
 }));
 render(<OnboardingTasks employeeId={7}/>);const user=userEvent.setup();await screen.findByText('No onboarding tasks yet.');
 await user.type(screen.getByLabelText('Search task title or owner'),'People & IT');await user.click(screen.getByRole('button',{name:'Search tasks'}));await screen.findByRole('alert');
 expect(requests.at(-1)).toContain('&q=People%20%26%20IT');fail=false;await user.click(screen.getByRole('button',{name:'Refresh checklist'}));await screen.findByText('No tasks match these filters.');expect(screen.getByText('1 of 3 tasks complete · 0 matching tasks')).toBeTruthy();expect(requests.at(-1)).toContain('&q=People%20%26%20IT');
 await waitFor(()=>expect(summaries).toHaveLength(2));await screen.findByText('Overdue:');
});
