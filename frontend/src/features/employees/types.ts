export interface Employee {
  id: number;
  firstName: string;
  lastName: string;
  email: string;
  department: string;
  jobTitle: string;
  status: 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE';
}

export type EmployeeInput = Omit<Employee, 'id'>;

export interface EmployeeDirectory {
  items: Employee[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  totalEmployees: number;
  activeEmployees: number;
  departments: number;
}

/** Organization-wide employee counts for one stored department name; total = active + onLeave + inactive. */
export interface DepartmentHeadcount {
  department: string;
  total: number;
  active: number;
  onLeave: number;
  inactive: number;
}

/** Pending leave across all employees overlapping asOf through "through" (inclusive); started means under way on asOf. */
export interface UpcomingLeavePage {
  asOf: string;
  through: string;
  items: { requestId: number; employeeId: number; firstName: string; lastName: string; department: string;
    type: 'ANNUAL' | 'PERSONAL' | 'UNPAID'; startOn: string; endOn: string; calendarDays: number; started: boolean }[];
  page: number; totalPages: number; totalElements: number;
}

/** Document records expiring on or before dueBy for employees who are not inactive; expired means before asOf. */
export interface ExpiringDocumentsPage {
  asOf: string;
  dueBy: string;
  items: { documentId: number; employeeId: number; firstName: string; lastName: string; department: string;
    name: string; category: 'CONTRACT' | 'CERTIFICATE' | 'OTHER'; expiresOn: string; expired: boolean }[];
  page: number; totalPages: number; totalElements: number;
}

/** Open onboarding tasks due on or before dueBy for employees who are not inactive; overdue means before asOf. */
export interface DueOnboardingTasksPage {
  asOf: string;
  dueBy: string;
  items: { taskId: number; employeeId: number; firstName: string; lastName: string; department: string;
    title: string; owner: string; dueOn: string; overdue: boolean }[];
  page: number; totalPages: number; totalElements: number;
}

export type DirectorySort = 'id' | 'name' | 'department' | 'jobTitle';

export interface DirectoryFilters {
  q: string;
  status: '' | Employee['status'];
  /** One stored department name matched exactly; empty means every department. */
  department: string;
  size: number;
  sortBy: DirectorySort;
  direction: 'asc' | 'desc';
}

export interface EmploymentHistoryPage {
  items: { id: number; recordedAt: string; kind: 'CREATED' | 'BASELINE' | 'CHANGED';
    department: string; jobTitle: string; status: Employee['status'] }[];
  page: number; size: number; totalElements: number; totalPages: number;
}
