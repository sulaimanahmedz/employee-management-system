import { api, apiFile } from '../../lib/api';
import type { Employee, EmployeeInput, EmployeeDirectory, DirectoryFilters, DepartmentHeadcount, DueOnboardingTasksPage, ExpiringDocumentsPage, UpcomingLeavePage } from './types';

export const listEmployees = (signal?: AbortSignal) => api<Employee[]>('/api/v1/employees', { signal });
export const createEmployee = (employee: EmployeeInput) => api<Employee>('/api/v1/employees', {
  method: 'POST', body: JSON.stringify(employee),
});

export const getEmployee = (id: number, signal?: AbortSignal) =>
  api<Employee>(`/api/v1/employees/${id}`, { signal });

export const updateEmployee = (id: number, employee: EmployeeInput) =>
  api<Employee>(`/api/v1/employees/${id}`, {
    method: 'PUT', body: JSON.stringify(employee),
  });

export function searchEmployees(filters: DirectoryFilters, page: number, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: filters.q, page: String(page), size: String(filters.size),
    sortBy: filters.sortBy, direction: filters.direction });
  if (filters.status) params.set('status', filters.status);
  if (filters.department) params.set('department', filters.department);
  return api<EmployeeDirectory>(`/api/v1/employees/directory?${params}`, { signal });
}

/** CSV of every employee matching the filters in the applied order; rows per page does not apply. */
export function exportEmployees(filters: DirectoryFilters, signal?: AbortSignal) {
  const params = new URLSearchParams({ q: filters.q, sortBy: filters.sortBy, direction: filters.direction });
  if (filters.status) params.set('status', filters.status);
  if (filters.department) params.set('department', filters.department);
  return apiFile(`/api/v1/employees/directory/export?${params}`, { signal });
}

export const getDepartmentHeadcounts = (signal?: AbortSignal) =>
  api<DepartmentHeadcount[]>('/api/v1/employees/departments', { signal });

export const getUpcomingLeave = (asOf: string, page: number, signal?: AbortSignal) =>
  api<UpcomingLeavePage>(`/api/v1/employees/leave-requests/upcoming?asOf=${asOf}&page=${page}`, { signal });

export const getExpiringDocuments = (asOf: string, page: number, signal?: AbortSignal) =>
  api<ExpiringDocumentsPage>(`/api/v1/employees/documents/expiring?asOf=${asOf}&page=${page}`, { signal });

export const getDueOnboardingTasks = (asOf: string, page: number, signal?: AbortSignal) =>
  api<DueOnboardingTasksPage>(`/api/v1/employees/onboarding-tasks/due?asOf=${asOf}&page=${page}`, { signal });

export const getEmploymentHistory = (id: number, page: number, signal?: AbortSignal,
  kind: '' | import('./types').EmploymentHistoryPage['items'][number]['kind'] = '') =>
  api<import('./types').EmploymentHistoryPage>(`/api/v1/employees/${id}/history?page=${page}&size=10${kind ? `&kind=${kind}` : ''}`, { signal });
