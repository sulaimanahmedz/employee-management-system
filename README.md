# Employee Management System

> Current status (November 19, 2026): authentication lifecycle and scoped authorization merged in PR #22 on November 18 (`38c83dc7d4487bdd6e8c9c1b6cf257d533047674`). Dated entries below describe historical development states, not current merge blockers. MFA/SSO and production operational readiness remain roadmap work.


A foundation for a full employee management application: employee profiles, organization structure, onboarding, attendance, leave, and administrative workflows.

## Technology

- **UI:** React 19, TypeScript, Vite 7, responsive CSS.
- **API:** Java 17, Spring Boot 3.5, Spring MVC, Jakarta Validation, Spring Data JPA.
- **Local database:** H2 stored on disk; no database installation required.
- **Build checks:** GitHub Actions for the frontend build and backend integration tests.

## Start locally

Prerequisites: Node.js 22.12+ with npm, Java 17+, Maven 3.6.3+.

Terminal 1:

```bash
cd backend
mvn spring-boot:run
```

Terminal 2:

```bash
cd frontend
npm ci
npm run dev
```

Before starting the backend, supply explicit bootstrap credentials and loopback HTTP settings as described in **Authentication: local setup and limitations** below. Open http://localhost:5173 and sign in. Vite forwards `/api` requests to http://localhost:8080. An ADMIN provisions an HR account; HR can add employees. The directory starts empty and retains records across backend restarts in `backend/data/`.

## Project structure

```text
frontend/
  src/
    features/employees/   # Employee types and API calls
    lib/                 # Shared HTTP client
    App.tsx              # Directory, search, summary and profile navigation
    styles.css           # Responsive application styling
backend/
  src/main/java/com/ems/
    employee/            # Profile and directory
    document/            # Document metadata
    leave/               # Leave requests
    onboarding/          # Checklist tasks
    employmenthistory/   # Recorded employment snapshots
    # Each feature owns controller/, service/, repository/, entity/, dto/
    common/exception/    # Shared error handling
  src/main/resources/    # Runtime configuration
  src/test/              # API integration tests
  pom.xml
docs/
  architecture.md
  roadmap.md
.github/workflows/ci.yml
```

## Initial functionality

The UI lists, searches and adds employees, displays directory totals, and handles loading, empty, validation and connection-error states. Select an employee name to load their full profile, then use **Edit profile** to update their name, work email, department, job title or status. Saving refreshes both the profile and directory totals. Cancel or Back to directory asks before discarding edited fields; failed saves retain the draft for correction. The REST API also supports deletion. The database enforces unique, case-normalized email addresses. No demo employee or credentials are inserted.

| Method | Endpoint | Behavior |
| --- | --- | --- |
| GET | `/api/v1/employees` | Legacy unpaginated list |
| GET | `/api/v1/employees/directory` | Search/filter a page of employees with organization totals |
| GET | `/api/v1/employees/{id}` | Get one employee |
| POST | `/api/v1/employees` | Create employee; returns 201 and Location |
| PUT | `/api/v1/employees/{id}` | Replace employee details |
| DELETE | `/api/v1/employees/{id}` | Delete employee; returns 204 |
| GET | `/actuator/health` | Backend health |

Example request for POST or PUT:

```json
{
  "firstName": "Aisha",
  "lastName": "Khan",
  "email": "aisha@example.com",
  "department": "Engineering",
  "jobTitle": "Developer",
  "status": "ACTIVE"
}
```

All fields are required. Status is `ACTIVE`, `ON_LEAVE`, or `INACTIVE`. Invalid input returns 400, missing employees return 404, and duplicate email addresses return 409 using problem-detail responses.

## Configuration

Backend environment variables: `PORT` (8080), `DB_URL` (`jdbc:h2:file:./data/employees`), `DB_USERNAME` (`sa`), `DB_PASSWORD` (empty). This scaffold includes the H2 driver only; changing database vendors also requires adding the corresponding JDBC dependency and migration configuration.

Frontend: optionally copy `frontend/.env.example` to `frontend/.env.local`. `VITE_API_BASE_URL` is empty by default. For a separate API origin, configure CORS on the backend or use a same-origin reverse proxy. Vite's API proxy applies only to the development server; production hosting must route `/api` to the backend.

## Build and verify

```bash
cd frontend
npm ci
npm run build
```

```bash
cd backend
mvn verify
java -jar target/employee-management-api-*.jar
```

Backend test source covers the employee lifecycle, full profile updates, invalid input, duplicate-email rollback, retaining an employee's own email, missing profiles and health. GitHub Actions provides these checks through manual dispatch only. Commits and pull requests do not trigger builds; dependency downloads and application validation now run after each completed feature before merge.

## Next development

See [architecture](docs/architecture.md) and [roadmap](docs/roadmap.md). This initial codebase is for local development: authentication and role authorization are implemented, but production migrations, MFA/SSO decisions and operational readiness remain required before deployment.

## Profile feature validation

Profile viewing/editing was added on October 21, 2026. Only static source review was performed for this change; compilation, automated tests and browser execution remain pending the weekly maintenance check. See [profile acceptance checks](docs/profile-validation.md). Existing GET/PUT endpoints are reused without a schema or dependency change.

## Search and pagination

The directory now searches on the server. Enter a full or partial name, email, department or job title, optionally select a status and rows per page, then select **Apply filters** (or press Enter). **Clear filters** restores all employees and 10 rows per page. Previous/Next navigate matching results; the overview cards always show organization-wide totals. Profile changes refresh the directory when you return, preserving the applied filters and page where possible.

Example: `GET /api/v1/employees/directory?q=engineering&status=ACTIVE&page=0&size=10`.

- `q`: optional, at most 200 characters; trimmed, case-insensitive literal substring search. Percent and underscore are ordinary characters.
- `status`: optional `ACTIVE`, `ON_LEAVE` or `INACTIVE`.
- `page`: zero-based, defaults to 0; non-negative.
- `size`: 1–100, defaults to 10. The page offset must fit a signed 32-bit integer.
- Response: `items`, `page`, `size`, `totalElements`, `totalPages`, `totalEmployees`, `activeEmployees`, `departments`. Matching counts apply to filters; the final three counts cover all employees. Department counts use distinct stored department names.
- Default ordering is ascending employee ID; optional directory sorting is described below. Out-of-range pages return empty items and matching counts; the UI moves back to the last available page.
- Existing `GET /api/v1/employees` keeps its array response for compatibility.

Added October 24, 2026 with static review initially. Subsequent feature PRs record executed builds, API regression tests and runtime proxy checks. Browser acceptance checks remain separate. See [directory acceptance checks](docs/directory-validation.md).

## Document register

Each employee profile includes a document register for names (1–150 characters), categories (`CONTRACT`, `CERTIFICATE`, `OTHER`) and optional ISO expiry dates. Add metadata or remove an entry with confirmation. This does not upload files, store document numbers, or provide access control. Historical expiry dates are allowed. Entries are newest first and are removed when their employee is deleted.

`GET` and `POST /api/v1/employees/{employeeId}/documents` list/create metadata; `GET` and `DELETE /api/v1/employees/{employeeId}/documents/{documentId}` retrieve/remove one entry. Missing employees or a document belonging to another employee return 404. Invalid metadata returns 400. No dependencies were added.

Development follows the [branching and versioning strategy](docs/branching-strategy.md): validated `feature/vX.Y.0-<short-name>` branches merge into the monthly `release/vX.Y.0` branch, and the repository owner merges that release into main at month end. Released changes are listed in the [changelog](CHANGELOG.md). GitHub Actions remains manual-only.

## Employment history

Profiles show a read-only, paginated employment timeline, newest first. Creating an employee records their initial department, job title and status. Saving a change to any of these fields appends a snapshot in the same transaction; name/email-only or unchanged saves do not add events. Existing employees get a `BASELINE` of their previous details on their next successful save, followed by a `CHANGED` event if applicable. No past dates are invented.

`GET /api/v1/employees/{id}/history?page=0&size=10` returns `items`, `page`, `size`, `totalElements` and `totalPages`. Page must be nonnegative, size 1–100, and offset must fit a signed integer. Entries include `id`, `recordedAt` (UTC instant), `kind` (`CREATED`, `BASELINE`, `CHANGED`), `department`, `jobTitle` and `status`. Missing employees return 404. Entries are snapshots at save time, not effective-dated employment records or a compliance audit log. The UI formats timestamps in the viewer's local timezone. History is deleted with its employee. Actor attribution and retention controls require future identity/audit work.

## Onboarding checklist

Each profile has a checklist with a required task title (up to 150 characters), required owner label (up to 100), and optional ISO due date. Add tasks, mark them complete, reopen them or remove them with confirmation. Completion totals include all pages; lists show 10 tasks per page, newest first. Owner labels are descriptive text, not authenticated assignments, and no notification is sent. Past due dates are allowed. Checklist completion does not change employee status. Tasks are deleted with their employee.

- `GET /api/v1/employees/{id}/onboarding-tasks?page=0`: returns `items`, `page`, `totalPages`, `totalElements`, `completedTasks`. Nonnegative page and signed-integer offset required.
- `POST` to the collection: `{ "title": "Prepare laptop", "owner": "IT team", "dueOn": "2026-12-01" }`; creates a pending task and returns 201/Location.
- `GET` or `DELETE /api/v1/employees/{id}/onboarding-tasks/{taskId}`: retrieve/remove an employee-scoped task.
- `PUT /api/v1/employees/{id}/onboarding-tasks/{taskId}/completion`: `{ "completed": true }` or `false`; idempotently sets completion. Missing completion is invalid.

Missing employees or tasks (including another employee's task) return 404. Invalid input returns 400. Templates, identity-based assignment, reminders, edit-conflict detection and offboarding workflows remain future work.

Checklist tasks can also be edited using **Edit**: correct the title, owner label or due date and choose **Save task changes**. Cancel asks before discarding changed fields; failed saves retain the draft. Clearing the date removes it. Completion is preserved. `PUT /api/v1/employees/{id}/onboarding-tasks/{taskId}` accepts the same detail fields as creation and returns the saved task. Detail and completion updates lock the task row so they do not overwrite each other's fields; edits to the same details remain last-write-wins.

Use **Show onboarding tasks** to view all, pending or completed tasks. Filtering happens before pagination and changing the filter resets to the first page. Completing, reopening or removing tasks refreshes the active filter and moves back from an empty last page. A newly added pending task will not appear under the Completed filter; switch to Pending or All to see it. Overall completion totals remain independent of the filter.

The checklist GET endpoint accepts optional `completed=true` or `completed=false`; omit it for all tasks. `totalElements`/`totalPages` describe matches, while the added `totalTasks` and existing `completedTasks` describe the employee's entire checklist. Invalid boolean values return 400. Other endpoints and default list behavior remain compatible.

## Leave requests

Profiles now record annual, personal or unpaid full-day leave requests with start/end dates and a paginated history (10 per page, newest first). Requests begin **Pending** and can be cancelled with confirmation; cancellation is idempotent and retains the record. Failed submissions retain entered dates. Dates are inclusive calendar days, including weekends and holidays, not deducted entitlement. Historical dates and single-day requests are allowed. End dates before start dates return 400; dates overlapping another pending request for the same employee return 409, including shared boundary dates. Creation, editing and cancellation serialize on the employee row to protect overlap checks. Cancelled requests do not block new requests.

- `GET /api/v1/employees/{id}/leave-requests?page=0`: `items`, `page`, `totalPages`, `totalElements`; page must be nonnegative with a signed-integer offset.
- `POST` to the collection: `{ "type": "ANNUAL", "startOn": "2026-12-01", "endOn": "2026-12-03" }`. Types: `ANNUAL`, `PERSONAL`, `UNPAID`. Returns 201 and Location.
- `GET /api/v1/employees/{id}/leave-requests/{requestId}`: retrieve one scoped request, including `calendarDays` and `status` (`PENDING`/`CANCELLED`).
- `PUT /api/v1/employees/{id}/leave-requests/{requestId}/cancellation`: cancel, no body required.

Missing employees or another employee's request return 404. Records are deleted with their employee. This is a request register, not approval or entitlement processing: there are no approval actions, authenticated requesters, balances, half-days, holiday rules, notifications or automatic employee-status changes. Those require future policy/identity work. No reasons or medical details are collected. Execution validation is recorded against the exact feature commit in its PR before merge.

### Find leave requests

Use the leave register's **Request status**, **Period from** and **Period to** controls, then **Apply leave filters**. Clear restores all requests. The applied-filter summary identifies the results currently shown even while changing draft filter fields. Filters combine with AND and apply before pagination. Period matching is inclusive overlap, so a request starting before the selected period is included if it ends within or after it. Either date may be omitted. Cancelling or adding refreshes the current filter and returns from an empty last page; new requests outside the filter remain hidden until filters are cleared.

The collection GET accepts optional `status=PENDING|CANCELLED`, `from=YYYY-MM-DD`, and `to=YYYY-MM-DD`. Invalid status/date values or a reversed period return 400. Page totals describe matching requests only. Defaults and all mutation endpoints remain unchanged. Feature PR records build, test and runtime validation against the exact commit.

### Edit document metadata

Choose **Edit** beside a document, correct its name, category or expiry date, then **Save metadata changes**. Clearing the date removes the expiry. Cancel asks before discarding changed fields; failed saves retain the draft. Removal is disabled during editing. `PUT /api/v1/employees/{employeeId}/documents/{documentId}` accepts the same validated fields as creation and returns the updated record with its original ID. Missing or cross-employee records return 404. Concurrent detail edits remain last-write-wins; file contents and edit history are not included. Validation results are recorded in the feature PR before merge.

### Document register pages

The profile loads 10 document records at a time, newest first, with Previous/Next controls and a total count. Adding returns to the first page, editing preserves the page, and removal returns from an empty last page. Page navigation is disabled while editing. `GET /api/v1/employees/{id}/documents/page?page=0` returns `items`, `page`, `totalPages` and `totalElements`. Page must be nonnegative and its offset must fit a signed integer; invalid pages return 400 and missing employees return 404. Out-of-range pages return empty items with totals. The original collection GET retains its array response for compatibility. Execution validation is recorded in the feature PR.

### Document renewal review

Use **Expires on or before** and **Apply document filters** to find document metadata due by a chosen date, including already expired records. The cutoff is inclusive and records without expiry dates are excluded. Clear restores all records. Filters apply before pagination and stay applied after edits/removals; new or edited records outside the cutoff will be hidden. Filtering is disabled while editing. The page endpoint accepts optional `expiresBy=YYYY-MM-DD`; malformed dates return 400, and totals describe matches. This is a manual review aid, with no reminders, automatic status changes or assumptions about document validity. Validation results are recorded in the feature PR.

### Review onboarding deadlines

**Tasks due on or before** filters the checklist by an inclusive cutoff and combines with the pending/completed selector. Changing or clearing the cutoff resets to page one. Tasks without due dates are excluded when a cutoff is set. Overall completion totals still cover the whole checklist. Edits, completion and removal refresh the active filters; new tasks outside them remain hidden. Date filtering is disabled during editing. The checklist GET endpoint accepts optional `dueBy=YYYY-MM-DD`; malformed dates return 400. This is a manual deadline review, with no notifications or automatic status changes. Validation results are recorded in the feature PR.

### Document category filters

The document register now combines **Document category** and the optional expiry cutoff using **Apply document filters**; **Clear document filters** resets both. Applied categories are shown above results. Category-only filtering includes undated records; adding an expiry cutoff excludes them. The page endpoint accepts optional `category=CONTRACT|CERTIFICATE|OTHER`, combined with `expiresBy` before pagination. Invalid categories return 400. Totals describe matches. Editing a record's category refreshes the active filters, so it may disappear from results. Validation results are recorded in the feature PR.

### Review leave by type

The leave register's **Filter leave type** selector narrows results to annual, personal or unpaid requests and combines with status and period filters when **Apply leave filters** is selected. Clear resets every filter. The applied summary identifies the type currently shown; changing draft selections does not change results until applied. The collection GET accepts optional `type=ANNUAL|PERSONAL|UNPAID`, combined with the other filters before pagination. Invalid types return 400 and totals describe matches. Defaults and mutation behavior remain unchanged. Execution validation is recorded in the feature PR.

### Document expiry status

The document register shows **Document expiry status** above its filters: how many of the employee's document records are **Expired** (expiry date before today), **Due within 30 days** (today through 30 days later, inclusive), **Expiring later**, and have **No expiry date**, plus **All documents**. "Today" is the viewer's local calendar date and the covered period is printed with the counts. Counts cover every record regardless of the applied filters or page. A warning line appears when any record has expired. Adding, editing, removing and **Refresh list** reload the counts. A failed read hides stale counts and offers **Retry expiry status**. This is a review aid only: no reminders are sent and no document validity is inferred.

`GET /api/v1/employees/{id}/documents/summary?asOf=YYYY-MM-DD` (HR only, like other employee routes) returns `asOf`, `dueBy` (asOf + 30 days), `expired`, `dueSoon`, `later`, `noExpiryDate` and `total`. `asOf` is optional and defaults to the server's current UTC date; it must be a valid ISO date between 0001-01-01 and 9999-12-31 (otherwise 400). Missing employees return 404. Register filter/page parameters are ignored. Validation is recorded in the feature PR.

### Department headcount

The employee directory shows **Department headcount** between the overview cards and the directory: one row per department with **Total**, **Active**, **On leave** and **Inactive** employees. Rows cover every employee in the organization regardless of the applied directory search, status, sort and page, and are ordered by department name ignoring case. Departments are grouped by the name exactly as stored, matching the **Departments** overview card, so names that differ only by capitalization appear as separate rows. Adding an employee, **Retry directory** and returning from a profile reload the counts; applying filters and paging do not. A failed read hides stale rows and offers **Retry department headcount**. With no employees the panel says no departments exist yet.

`GET /api/v1/employees/departments` (HR only, like other employee routes) returns an array of `{ department, total, active, onLeave, inactive }`, where `total = active + onLeave + inactive`. Query parameters are ignored. There is no paging: the response has one entry per distinct stored department name. Validation is recorded in the feature PR.

### Filter the directory by department

Select a department name in **Department headcount** to list exactly its employees in the directory. The search text and status filter are cleared so the result count matches that department's **Total**; sort order and rows per page stay as applied, paging restarts and keyboard focus moves to the directory. Search and status can then narrow the list within the department. The applied department appears in the filter summary, is kept when returning from a profile, and is removed by **Show all departments** (keeps search and status) or **Clear filters** (resets everything). Department selection is disabled while an employee is being saved. An employee added to another department is not listed until the department filter is removed.

`GET /api/v1/employees/directory` accepts an optional `department` parameter (HR only, like the rest of the route). It matches one stored department name exactly, including capitalization, after trimming surrounding whitespace, and combines with `q` and `status`. A blank value applies no filter, an unknown name returns an empty page, and more than 100 characters returns 400. Overview totals still cover the whole organization. Validation is recorded in the feature PR.

### Export the employee directory

**Export to CSV** in the employee directory downloads every employee matching the applied search, status and department filters, on all pages, in the applied sort order. Filter changes that have not been applied yet are not used. The file is named `employee-directory-YYYY-MM-DD.csv` with the viewer's local date and contains employee ID, first name, last name, work email, department, job title and status (`ACTIVE`, `ON_LEAVE` or `INACTIVE`). The button is unavailable while the directory is loading, while an employee is being saved and when nothing matches. Applying or clearing filters, opening a profile or signing out cancels an export that is still running. A failed export shows the reason and can be started again. The file contains personal data: store and share it accordingly.

`GET /api/v1/employees/directory/export` (HR only, like other employee routes) accepts the directory's `q`, `status`, `department`, `sortBy` and `direction` parameters with the same rules and errors; `page` and `size` are ignored. It returns `text/csv` in UTF-8 with a byte order mark, a header row, quoted cells and CRLF line endings. A value starting with `=`, `+`, `-`, `@` (or their full-width forms), a tab or a carriage return is prefixed with an apostrophe so spreadsheet applications show it as text instead of running it as a formula; programs importing the file should expect that prefix. When more than 5,000 employees match, the request returns 400 and no partial file. Exports are not recorded in the security event log. Validation is recorded in the feature PR.

### Upcoming leave

The employee directory shows **Upcoming leave** below **Department headcount**: every pending leave request, across all employees, that falls between today and 14 days later (inclusive). Each row gives the employee, department, leave type, dates, length in calendar days, and whether the leave is **Under way** or **Starts later**. Rows are ordered by start date, 10 per page. "Today" is the viewer's local calendar date and the covered period is printed above the rows. Select a name to open that profile. Cancelled requests are excluded; directory search, status, sort and page have no effect. Adding an employee, **Retry directory** and returning from a profile reload the panel. A failed read hides stale rows and offers **Retry upcoming leave**. Requests are recorded, not approved, and employee status is not changed by them.

`GET /api/v1/employees/leave-requests/upcoming?asOf=YYYY-MM-DD&page=0` (HR only, like other employee routes) returns `asOf`, `through` (asOf + 14 days), `items`, `page`, `totalPages` and `totalElements`. Items contain `requestId`, `employeeId`, `firstName`, `lastName`, `department`, `type`, `startOn`, `endOn`, `calendarDays` (the whole request, not only the days in the window) and `started`. `asOf` defaults to the server's current UTC date and must be a valid ISO date between 0001-01-01 and 9999-12-31; `page` must be nonnegative with a signed-integer offset (otherwise 400). Validation is recorded in the feature PR.

### Expiring documents

The employee directory shows **Expiring documents** below **Upcoming leave**: every document record, across employees who are active or on leave, that has already expired or expires within 30 days (today through 30 days later, inclusive). Each row gives the employee, department, document name, category, expiry date and whether it is **Expired** or **Due soon**; a document expiring today is still due soon. Rows are ordered by expiry date, earliest first, 10 per page. "Today" is the viewer's local calendar date and is printed above the rows with the end of the period. Select a name to open that profile and update the record. Records without an expiry date and records of inactive employees are left out (they remain visible in each profile's document register); directory search, status, sort and page have no effect. Adding an employee, **Retry directory** and returning from a profile reload the panel. A failed read hides stale rows and offers **Retry expiring documents**. This is a review aid only: no reminders are sent and no files are stored.

`GET /api/v1/employees/documents/expiring?asOf=YYYY-MM-DD&page=0` (HR only, like other employee routes) returns `asOf`, `dueBy` (asOf + 30 days), `items`, `page`, `totalPages` and `totalElements`. Items contain `documentId`, `employeeId`, `firstName`, `lastName`, `department`, `name`, `category`, `expiresOn` and `expired`. `asOf` defaults to the server's current UTC date and must be a valid ISO date between 0001-01-01 and 9999-12-31; `page` must be nonnegative with a signed-integer offset (otherwise 400). Validation is recorded in the feature PR.

### Onboarding tasks due

The employee directory shows **Onboarding tasks due** below **Expiring documents**: every open onboarding task, across employees who are active or on leave, that is overdue or due within 7 days (today through 7 days later, inclusive). Each row gives the employee, department, task, owner label, due date and whether it is **Overdue** or **Due soon**; a task due today is still due soon. Rows are ordered by due date, earliest first, 10 per page. "Today" is the viewer's local calendar date and is printed above the rows with the end of the period. Select a name to open that profile and complete or reschedule the task. Completed tasks, open tasks without a due date and tasks of inactive employees are left out (they remain visible in each profile's checklist); directory search, status, sort and page have no effect. Adding an employee, **Retry directory** and returning from a profile reload the panel. A failed read hides stale rows and offers **Retry due onboarding tasks**. This is a review aid only: no reminders are sent and owner labels still grant no access.

`GET /api/v1/employees/onboarding-tasks/due?asOf=YYYY-MM-DD&page=0` (HR only, like other employee routes) returns `asOf`, `dueBy` (asOf + 7 days), `items`, `page`, `totalPages` and `totalElements`. Items contain `taskId`, `employeeId`, `firstName`, `lastName`, `department`, `title`, `owner`, `dueOn` and `overdue`. `asOf` defaults to the server's current UTC date and must be a valid ISO date between 0001-01-01 and 9999-12-31; `page` must be nonnegative with a signed-integer offset (otherwise 400). Validation is recorded in the feature PR.

### Onboarding deadlines

The onboarding checklist shows **Onboarding deadlines** above its search and filters. Open tasks are grouped as **Overdue** (due before today), **Due within 7 days** (today through 7 days later, inclusive), **Due later** and **Open without due date**, followed by **All open**, **Completed** and **All onboarding tasks**. Completed tasks are never counted as overdue. "Today" is the viewer's local calendar date and the covered period is printed with the counts. Counts cover every task regardless of the applied search, completion or due-date filters and page. A warning line appears when any open task is overdue. Adding, editing, completing, reopening and removing tasks and **Refresh checklist** reload the counts; filter and page changes do not. A failed read hides stale counts and offers **Retry onboarding deadlines**. This is a review aid only: no reminders are sent and owner labels still grant no access.

`GET /api/v1/employees/{id}/onboarding-tasks/summary?asOf=YYYY-MM-DD` (HR only, like other employee routes) returns `asOf`, `dueBy` (asOf + 7 days), `overdue`, `dueSoon`, `later`, `noDueDate`, `open`, `completed` and `total`. `asOf` is optional and defaults to the server's current UTC date; it must be a valid ISO date between 0001-01-01 and 9999-12-31 (otherwise 400). Missing employees return 404. Checklist filter/page parameters are ignored. Validation is recorded in the feature PR.

### Pending leave totals

The leave register shows **Pending leave totals** above its filters: pending request counts and inclusive calendar days for annual, personal and unpaid leave, plus an overall line. Totals cover every pending request for the employee regardless of the applied list filters or page, exclude cancelled requests, and count weekends and holidays (they are not entitlement balances). Recording, editing, cancelling and **Refresh leave requests** reload the totals. A failed read hides stale totals and offers **Retry pending totals**.

`GET /api/v1/employees/{id}/leave-requests/summary` (HR only, like other employee routes) returns `types` (every leave type in `ANNUAL`, `PERSONAL`, `UNPAID` order with `pendingRequests` and `pendingCalendarDays`, zero when absent) plus overall `pendingRequests` and `pendingCalendarDays`. Missing employees return 404. List query parameters are ignored. Validation is recorded in the feature PR.

### Correct pending leave requests

Choose **Edit request** on a pending entry to change its type or dates, then **Save leave changes**. The same record and pending status are retained. Failed saves preserve the draft; **Cancel editing** confirms before discarding changes. Filters, paging and cancellation are disabled during editing. Successful edits refresh the current filters and recover from an empty last page; changed dates/types may move a request outside the current results.

`PUT /api/v1/employees/{id}/leave-requests/{requestId}` accepts the same required type/startOn/endOn fields as creation. Invalid input returns 400, missing/cross-employee records return 404, cancelled records or overlaps with another pending request return 409. The current record is excluded from overlap checks; unchanged saves and overlaps with its own previous dates are valid. All leave mutations lock the same employee row before checking or changing data. Edits are last-write-wins, with no version conflict detection or edit audit trail. Execution validation is recorded in the feature PR.

### Sort the employee directory

Choose **Sort employees by** and **Sort direction**, then **Apply filters**. Supported fields are Employee ID, Last name/first name, Department and Job title. Changing applied sorting resets to page one; the selected sort is preserved across pages and profile editing. **Clear filters** restores employee ID ascending alongside the default search/status/page size. The applied summary shows the order currently displayed, independently of draft control changes.

The directory endpoint accepts `sortBy=id|name|department|jobTitle` (default `id`) and `direction=asc|desc` (default `asc`). Name ordering compares last name then first name; text sorts ignore case. Equal text values use employee ID ascending as a unique tie-breaker in both directions. Sorting applies before pagination and combines with search/status filters; overview totals remain global. Unsupported values return 400. Empty parameters use their defaults. Database collation determines accent/locale ordering; pages are not a snapshot during concurrent changes. The legacy list endpoint remains ID ascending. No dependency or schema changes are required. Execution results and exact commits are recorded in the feature PR.

### Filter employment history

Use **Show history events** to view all events, profile creation, existing-profile baselines or employment detail changes. Changing the selector resets to the first page. Counts and pages describe matching events, and the empty state distinguishes a filtered result from an employee without history. The history endpoint accepts optional `kind=CREATED|BASELINE|CHANGED`; filtering is employee-scoped and applied before pagination, newest first. Invalid kinds return 400. Omit kind to retain the original behavior. Snapshot creation and transactions are unchanged. Validation results are recorded in the feature PR.

### Search document names

Use **Search document names**, then **Apply document filters**, to find names by a case-insensitive literal substring. Search combines with category/expiry filters before pagination. **Clear document filters** resets all three; applied search text is shown above results. Edits and removals refresh the current search, so renamed records may leave the results. The page endpoint accepts optional `q` (at most 150 characters, trimmed; blank means all names). Percent and underscore are literal characters. Overlong queries return 400. The legacy list endpoint is unchanged. Validation is recorded in the feature PR.

## Test and coverage gates

Every feature requires unit, integration and real-browser E2E tests. No production code is excluded to inflate coverage. Full-project coverage is reported separately from coverage of changed code; inherited gaps remain work to complete, not permission to weaken a gate.

Backend: `mvn -f backend/pom.xml clean verify` compiles, packages, runs the JUnit unit/API integration/architecture suites, and generates JaCoCo HTML/XML at `backend/target/site/jacoco/`. Verification fails below 100% line or branch coverage. Surefire explicitly loads the pinned Mockito agent alongside JaCoCo for runtimes that prohibit dynamic attachment.

Frontend:
```bash
npm ci --prefix frontend
npm run build --prefix frontend
npm run test:coverage --prefix frontend
cd frontend
npx playwright install chromium
npm run test:e2e
```

Vitest runs focused unit tests and component/HTTP-client integration tests. HTML, JSON and LCOV reports are in `frontend/coverage/`; all source files are counted, with only test files and ambient declarations omitted. The coverage command fails below 100% thresholds.

Playwright launches the packaged backend with an isolated in-memory H2 database and the Vite proxy, refuses to reuse existing servers, and stops its servers on completion. Build the backend JAR first. The onboarding E2E exercises blank-title validation, task creation, editing, completion, filtering and persisted results through the real application. Synthetic employee records are removed after each test. Failure screenshots/traces are in `frontend/test-results/`. A failed coverage command still leaves reports and the packaged backend for diagnosis; it does not authorize merging.

Coverage/E2E results and exact source/base SHAs belong in the PR. No automatic GitHub Actions triggers were added. The application remains unhosted and is not yet enterprise-ready.

## Responsive layout and test suites

The mobile-layout feature branch places each document record's Edit/Remove controls on a separate row below its name and metadata. Document upload is not implemented; this is the existing metadata register. Forms and filters stack at narrow widths; long values wrap, controls have 44px minimum height, and wide tables scroll within their container.

Playwright has **4 distinct E2E scenarios in 4 named suites**, executed at 5 Chromium viewport profiles (320, 390, 412, 768 and 1440 pixels): **20 executions**. These cover directory form/filter fit, document action placement/edit/removal, profile-save section uniqueness, and onboarding lifecycle/validation. Browser emulation is not proof of compatibility with every physical device or browser.

See [test organization](docs/test-organization.md) for separate unit, API, integration, architecture and E2E locations. The profile duplicate-section bug is fixed with distinct feature component keys. Coverage gates remain unchanged; feature PRs stay unmerged until all required gates pass.

### Authentication: local setup and limitations

The `feature/auth-accounts` implementation includes login/logout, CSRF-protected server
sessions, HR employee administration, explicit manager/employee read scopes and ADMIN account
management. Validation and merge status are recorded in PR22. This is not an enterprise
deployment release; MFA/SSO, migrations and operational readiness remain roadmap work.

Supply explicit `EMS_BOOTSTRAP_LOGIN` and `EMS_BOOTSTRAP_PASSWORD` through your local
secret environment to initialize an ADMIN in an empty account store. There are no default
credentials. For local HTTP only, bind `SERVER_ADDRESS=127.0.0.1` and set
`SESSION_COOKIE_SECURE=false`; keep the default Secure cookies for HTTPS. Remove bootstrap
secrets after initial setup. Sign in through the UI; ADMIN cannot access the HR directory.
Use Create account to provision an HR account. View accounts provides IDs for Manage existing
account, where ADMIN can change role/active state, assign employee/team IDs or issue a reset
token after independently verifying the recipient. The last active ADMIN cannot be disabled
or demoted. See [the permission matrix and readiness requirements](docs/authentication-plan.md).

Presentation runs require explicit `PRESENTATION_LOGIN` and `PRESENTATION_PASSWORD`; the
launcher uses a disposable database and seeds through authenticated requests before the UI.

The authentication branch now limits login attempts per normalized login for one minute,
with bounded memory and concurrent password-check admission. Failed and limited attempts
use the same message. This initial limiter is process-local; distributed controls, security
monitoring and distributed enforcement remain operational readiness requirements.

### Authentication recovery validation (unmerged PR22)

A failed login transport clears the password; re-enter it after restoring connectivity.
Session expiry removes the workspace when the next API request returns 401. Successful logout now notifies other same-origin tabs using an opaque storage marker.
Those tabs immediately clear the workspace when the browser delivers the event. If storage
is disabled, server logout still succeeds and other tabs recover on the next API 401.
Identity integration tests exercise actual container inactivity expiry and stale CSRF rejection;
`e2e/identity/recovery.spec.ts` covers connection recovery and two-tab logout against the real API.

### Create an account (authentication branch, unmerged)

An ADMIN now sees **Create account** after sign-in. Enter the login, initial password and
explicit role; EMPLOYEE is selected by default. Validation/conflict errors preserve login
and role while clearing the password. The server enforces authorization and password rules.
No invitation or password is sent. Manage existing account provides role/deactivation and
explicit scope controls. Every authenticated user can change their own password using the
current password. Password, access and scope changes revoke previous sessions at the next
request. ADMIN has no HR-data bypass.

For recovery, ADMIN issues a token with a15-minute expiry and hands it to the verified
recipient outside the application. The recipient uses Reset password on the sign-in page.
Tokens work once, are invalidated by reissuance/password/access/scope changes, and are stored
only as hashes. Do not paste tokens into URLs, issue reports or logs. No email is sent.

### Review provisioned accounts (authentication branch, unmerged)
ADMIN can select **View accounts** to load a directory of account IDs, logins and roles.
Results use ten-row pages in ascending ID order. Previous/Next navigate; View accounts
refreshes page zero, including accounts created since the last read. Failed reads remove
stale results and permit retry. No passwords or password hashes are returned.
`GET /api/v1/admin/accounts?page=0` is ADMIN-only; page must be nonnegative with a
signed-integer ten-row offset. Other roles receive 403 and anonymous clients receive 401.
The directory is read-only; use Manage existing account for access changes, deactivation, employee/team scope and recovery.

### Credential verification audit records (authentication branch, unmerged)
The identity audit logger emits fixed credential accepted/rejected/unavailable event codes.
Only successful verification includes the stored numeric account ID; submitted logins,
passwords, tokens and exception details are omitted. HTTP login errors remain generic.
These application logs do not establish durable compliance auditing or session creation;
see docs/authentication-plan.md for event scope and production collection/retention gaps.

### November 14 — Read-only authenticated account profile (PR22, unmerged)
All four authenticated roles can select View my account to read their stored account ID,
login and assigned role. GET /api/v1/auth/profile resolves only the authenticated principal;
query parameters cannot select another account. Passwords/hashes are never returned.
Anonymous or no-longer-stored identities receive401. The UI clears stale data on failed
refresh, ignores late unmounted responses and removes the profile on session expiry/logout.
This account identity view does not expose employee records or enable scoped employee/team
access. The subsequent combined lifecycle implementation adds account mutation, password changes, revocation, reset and persisted security events; production audit operations remain roadmap work. Exact validation results and source/base SHAs are recorded in PR22.

### November 15 — Session lifecycle audit boundaries (PR22, unmerged)
Successful form-login handling now records AUTH_SESSION_ESTABLISHED after Spring Security
saves authentication and applies its session strategy. Completed logout handling records
AUTH_LOGOUT_PROCESSED after the default logout handlers run. Both events are fixed codes
with no identity, cookie, token, header or exception arguments. A CSRF-rejected logout
produces no completion event and leaves the session usable. A valid anonymous logout can
still complete idempotently, so LOGOUT_PROCESSED does not assert an authenticated actor.
These application-log records have no per-session correlation and do not cover inactivity
expiry, denied authorization or account mutations. Durable collection, retention/access
controls and volume/failure monitoring remain prerequisites. Unit/API and real-container
integration checks verify event boundaries; frontend tests and real-backend browser flows
verify rejected logout followed by successful cleanup. Full validation is recorded in PR22.

### November 16 — Access rejection audit boundary (PR22, unmerged)
Security-filter authentication entry points and access-denied handlers now emit fixed
ACCESS_AUTHENTICATION_REQUIRED and ACCESS_DENIED records through AccessAuditService.
The latter includes CSRF rejection, not only role denial. No URI, query, principal,
request header, cookie, password, token or exception enters this service. HTTP401/403
responses remain empty; successful requests emit neither event. Rejection does not
invalidate a valid session or expand role permissions. Unit/API, real-container and
frontend recovery tests plus a real-backend browser scenario verify these boundaries.
These records are application logs, without actor correlation, durable storage or
retention/access/volume controls. They do not cover controller-generated401 responses,
all application errors or account mutations. The subsequent combined lifecycle implementation adds identity lifecycle, explicit ownership and revocation/reset. Enterprise readiness remains separate. Validation is recorded in PR22.

### November 17 — Disable saved-request caching (PR22, unmerged)
The API-driven login uses204 responses and explicit React session loading, not redirects.
The security chain now explicitly uses NullRequestCache so rejected URLs/query strings
are not saved for later replay and anonymous rejected GETs do not create sessions merely
for request caching. CSRF and authenticated server sessions remain enabled. This does not
prevent URLs appearing in browser history or infrastructure access logs; do not put secrets
in URLs. Unit/API, embedded-server, frontend unit/integration and real-backend browser tests
cover absent request-cache sessions, preserved CSRF/login, no redirect/replay and logout.
All authentication lifecycle/ownership/reset and operational gates remain required before
merge; exact validation results are recorded in PR22.

## Administrative security event review
ADMIN can select **View recent security events**, then **Older security events** or **Newer security events** to browse twenty-record pages. Event IDs, UTC timestamps, fixed actions and numeric actor/subject IDs are shown; no credentials or reset tokens are displayed. Refresh returns to the newest page. Failed reads clear stale records; Retry repeats the failed page. Session expiry removes the protected workspace.

Pages use the existing descending-ID offset API. Concurrent events can shift page boundaries; this is an operational review, not a frozen export or tamper-evident compliance archive. A full twenty-record page may be followed by an empty page. Use Newer or refresh to return. Other roles cannot read these events.

## Onboarding task search
HR can search task titles or owner labels within an employee profile. Enter up to 150 characters and choose Search tasks; Clear task search keeps the completion/deadline filters. Matching is trimmed, case-insensitive literal substring search (percent and underscore are ordinary characters), applied before pagination. Search resets to the first page, survives mutations/retries and leaves global completion totals unchanged. Owner labels do not grant permissions.

## Filter security events by action
ADMIN can select Security event action to review a specific fixed event category. Selection resets to the newest matching page; paging, refresh and retry retain the category. Select All actions to clear it. The API accepts optional action enum values at GET /api/v1/admin/audit; unknown values return 400, and non-administrators remain denied. Filtering occurs before twenty-record pagination. This is still live offset review, not a frozen or tamper-evident audit export.

## Review accounts by role
ADMIN can select **Filter accounts by role** to review ADMIN, HR, MANAGER or EMPLOYEE accounts. Selection loads the first matching page; Previous/Next and View accounts retain the selected role. View accounts also refreshes after an error. All roles resets the filter. Counts describe matching accounts, including deactivated accounts that still hold the selected role; this is not an active-session inventory.

`GET /api/v1/admin/accounts` accepts optional `role=ADMIN|HR|MANAGER|EMPLOYEE`, filtered before ten-row ID-ascending pagination. Unknown roles return 400. Omit the parameter for the existing directory. Authorization remains ADMIN-only; filtering cannot grant access or change roles. Concurrent changes can shift live page boundaries.

## Review account access status
The ADMIN account directory displays **Active** or **Deactivated** beside each account. Use View accounts to refresh after saving access changes in Manage existing account. Role filtering and counts include both states. Status reflects the last successful read, not a current login/session or an employee's employment status; failed reads clear stale records.

The directory's item DTO adds boolean `enabled` to `id`, `login` and `role`. It exposes no password/reset fields or security version. Self-profile and provisioning response contracts are unchanged. Authorization and deactivation/session revocation behavior remain enforced by the existing backend.

## Filter accounts by access status
ADMIN can select **Filter accounts by status**: All statuses, Active or Deactivated. The selection combines with the role filter before pagination; changing either returns to page one. Paging and View accounts preserve both selections, including after failed reads. Clearing status leaves the selected role unchanged. Refresh after access changes to see current matching accounts.

`GET /api/v1/admin/accounts` accepts optional `enabled=true|false`. Omit it for both states; invalid values return 400. Counts describe matching stored access flags, not active sessions or employment status. Existing ADMIN-only authorization, credential-free DTOs and access-change revocation remain unchanged.

## Investigate security events by affected account
ADMIN can enter a **Subject account ID** and choose **Apply subject filter** to review events affecting that account. The subject is distinct from the actor who performed an action. Blank includes all subjects; **Clear subject filter** removes only the subject restriction. Action filtering, paging, refresh and retry preserve the applied subject. Editing the input alone does not change the results; the applied subject is displayed separately.

`GET /api/v1/admin/audit` accepts optional positive signed-64-bit `subjectId`, combined with action before twenty-record descending-ID pagination. Unknown IDs return an empty list, and invalid IDs return 400. Unattributed events do not match a subject filter. Authorization stays ADMIN-only. This live review does not create an immutable audit archive or infer missing attribution.

## Investigate security events by actor
ADMIN can enter an **Actor account ID**, then **Apply actor filter**, to review who performed recorded actions. The actor filter combines with subject and action before pagination. Editing the draft alone does not affect results; paging, refresh and retry retain the applied ID. **Clear actor filter** clears only actor and returns to page one.

The audit endpoint accepts optional positive signed-64-bit `actorId`. Invalid/overflow IDs return 400; unknown IDs return an empty list. Events with no attributed actor are excluded when filtering by actor. Actor and subject are different concepts; no missing attribution is inferred. Existing ADMIN-only permissions and live-page limitations remain unchanged.


## Search account logins
ADMIN can enter up to 64 characters in Search account logins and choose Search accounts. Matching is trimmed, case-insensitive literal substring search; percent and underscore are ordinary characters. Search combines with role/status before pagination. Clear account search resets only search. Draft edits do not change applied results; paging/refresh retain the applied query, shown separately.

GET /api/v1/admin/accounts accepts optional q. Blank means all logins; a normalized query longer than 64 characters returns 400. Counts include only matching accounts. Existing ADMIN-only authorization and credential-free projections remain unchanged. This is live directory review, not a session inventory.


## Review administrator account creation
Successful creation through the ADMIN account API now records ACCOUNT_CREATED with the authenticated administrator as actor and the new account as subject. Select ACCOUNT CREATED in Security event action to review it, optionally filtering by actor/subject. Failed validation, duplicate, unauthorized or CSRF-rejected creation does not produce a successful creation event. If audit persistence fails, account creation rolls back. No password, hash, login or token is added to the event.

This covers administrator provisioning through the application, not historical accounts or initial empty-store bootstrap. It does not backfill events or establish tamper-evident storage. The existing transaction, session/role permissions and no-email workflow remain in force.

## Review security events by UTC period
ADMIN can apply Events from (inclusive) and Events before (exclusive), entered as UTC calendar dates. Either bound may be omitted. The start includes midnight; the end excludes midnight, so choose the following date to include an entire day. Before must be later than from. Apply resets paging; clear removes only the period. Other filters, paging and retry retain the applied period, independently of draft edits. Invalid periods fail without showing stale results.

GET /api/v1/admin/audit accepts optional ISO-8601 instant parameters from and before, combined with action/subjectId/actorId before pagination. Malformed instants or non-increasing bounds return400. Existing ADMIN-only permissions and live offset ordering remain unchanged. This is operational investigation, not a frozen export or tamper-evident archive.

## Sign out all sessions
Every authenticated role can choose **Sign out all sessions** and confirm to revoke its own existing sessions, including the current one, without changing the password. Other browsers are denied on their next request; already running requests are not cancelled. The current UI clears immediately after success and notifies same-origin tabs. Unused recovery tokens are also cancelled. Fresh login with the unchanged password remains possible. A failed/uncertain response does not claim completion; retry or sign in again.

POST /api/v1/auth/sessions/revoke-all requires authentication and valid CSRF. It accepts no target account; supplied IDs/logins cannot select another user. Revocation and the credential-free SESSIONS_REVOKED actor/subject audit event commit together, with rollback on audit failure. This is not a live device inventory or a remote-browser data wipe.

## December 6 — Administrator session revocation
ADMIN can load an account and confirm **Revoke account sessions**, calling `POST /api/v1/admin/accounts/{id}/sessions/revoke-all`. HR, MANAGER, EMPLOYEE and anonymous callers cannot use it; CSRF is required. The controller takes actor identity from the trusted session and delegates to SessionManagementService. The service uses the existing ordered account locks, increments the target security version, clears unused recovery tokens and writes SESSIONS_REVOKED with the administrator actor and target subject in one transaction. Missing accounts return 404; inactive accounts remain inactive. Password, role and employee/team scope are unchanged. Existing sessions fail on their next request; already-running requests are not cancelled. Revoking one's own administrator account also requires sign-in on the next request. UI confirms the target and supports retry without claiming success after failure. Unit/API/persistence/frontend integration and real-backend responsive tests cover the flow. Exact validation and merge results are recorded in the PR. MFA/SSO, device inventory and production operational readiness remain separate roadmap work.

## December 7 — Cancel password recovery
ADMIN can load an account and confirm **Cancel issued reset token** when a recovery handoff should be withdrawn. `POST /api/v1/admin/accounts/{id}/reset/cancellation` requires ADMIN and CSRF and returns 204, or 404 for a missing account. It clears the current token digest/expiry under the existing ordered account locks without changing password, role, active state, scope or session version. An actor-attributed RESET_CANCELLED event commits atomically with cancellation. Repeated cancellation is safe and records each processed request; it does not assert that a live token existed. Inactive accounts stay inactive. Cancellation races serialize with issuance/reset: a later newly issued token remains usable, and cancellation cannot undo an already-completed password reset. The UI confirms the loaded target, clears any displayed token when attempting cancellation, and allows retry on failure. Unit/API/persistence/frontend integration and responsive real-backend browser tests cover cancellation, permissions, rollback, existing-session preservation and later recovery. No external messages are sent. Validation and merge evidence belong in the PR; MFA/SSO and production operational readiness remain separate work.


## December 8 — Named assigned-employee directory
Managers and employees can load names, departments and job titles for their explicitly linked/assigned profiles before choosing a profile. `GET /api/v1/self/employees/directory` derives the account from the authenticated session and returns a summary DTO without email or status. ADMIN and HR have no access through this route; their existing workspaces remain unchanged. The original ID-list endpoint stays compatible. Profile opening still checks current scope and fetches fresh details.

AccountScopeController delegates to AccountScopeService; its read-only transaction projects only the deduplicated existing scope through EmployeeService. There are at most 100 explicit team grants plus the linked employee. No schema, dependency, permission, locking or entity-layer changes. This bounded directory is not an organization-wide search. A deleted assigned employee causes a 404 for the complete directory until an administrator corrects the stale assignment; no partial response is returned. Refresh clears old summaries/details before loading, failed loads support retry, and session revocation clears authenticated UI state. Concurrent requests already in flight retain the existing session-revocation semantics.

Unit, API, service/persistence, frontend integration and real-backend responsive browser coverage exercise named summaries, role/ownership denial, empty assignments, stale assignments, retry and revocation. Exact commands, coverage, SHAs and merge results are recorded in the feature PR. MFA/SSO, production migrations and operational readiness remain separate roadmap requirements.


## December 9 — Search assigned employees
Managers and employees can search their assigned directory by full/partial name, department or job title. Enter a term and use **View assigned employees** (or Enter); **Clear search** reloads all assignments. The displayed result count and search describe the last successful request, independently of the draft input. Failed loads remove stale results and retain the draft for retry; a successful search with no matches does not claim access was denied.

`GET /api/v1/self/employees/directory?q=...` accepts an optional literal, case-insensitive term, strips surrounding whitespace and limits the normalized term to 100 characters (400 when exceeded). Blank/missing terms retain the existing response. Names match first and last name separated by a space; department and job title are searched separately. `%` and `_` have no wildcard meaning. AccountScopeService filters only its bounded, deduplicated assignment summaries, using Locale.ROOT; it does not query an organization-wide directory. ADMIN/HR remain denied this route; profile detail access still rechecks current assignments. A stale deleted assignment continues to fail the complete request until corrected, even if it would not match the term.

Controller delegation, read-only transactions, cross-feature reads through EmployeeService, entities, repositories, locking and permissions remain unchanged. No dependency/schema change or coverage relaxation. Unit, API, persistence, frontend integration and real-backend responsive Playwright coverage include normalization, bounds, scope isolation, empty matches, clearing and failed-read recovery. Exact validation and merge evidence belong in the feature PR. Production migrations, MFA/SSO and operational readiness remain roadmap requirements.


## December 10 — Confirm administrator access changes
**Save account access** now asks the administrator to confirm the loaded account login/ID and proposed role and active/deactivated state. The prompt explains that saving revokes existing sessions and cancels issued recovery tokens even when values are unchanged, and that non-manager roles lose team assignments. Cancelling sends no mutation and preserves the draft and any displayed reset token. Confirmed attempts clear the displayed token, disable the form while pending, retain the proposed values on failure and allow a fresh confirmation on retry. Success is shown only after the server responds.

This is a browser confirmation step, not a replacement for server authorization. The existing ADMIN-only, CSRF-protected access endpoint remains authoritative, including last-active-administrator protection, ordered account locks, version revocation and atomic audit recording. No backend production changes, schema changes or permission expansion are required. Focused backend unit/persistence tests verify the stated unchanged-value consequences and complete rollback of access, recovery and team changes if auditing fails. Frontend unit/integration and real-backend responsive browser tests cover cancel, confirm, failure/retry, target session revocation, reactivation and actor-attributed audit events. Exact build/test/coverage/E2E and merge evidence belong in the PR. MFA/SSO and production operational readiness remain roadmap work.


## December 13 — Confirm employee scope replacement
ADMIN now reviews the loaded account login/ID, linked employee and complete team-ID draft before **Save employee scope**. Blank fields remove assignments. Saving replaces the entire scope and revokes sessions/cancels reset tokens even when values are unchanged; team grants require the persisted MANAGER role, not an unsaved role selection. Cancellation sends no mutation and preserves the draft and displayed token. Confirmed attempts clear the displayed token, disable controls while pending and retain drafts for correction/retry on failure.

The existing ADMIN/CSRF endpoint remains authoritative: employee existence, unique account linkage, manager-only teams, ordered locking, version revocation and atomic LINK_CHANGED/TEAM_CHANGED audits are unchanged. No backend production, schema, permission or dependency change. Tests cover unchanged-scope revocation, rollback when the second audit fails, cancellation, invalid assignments, retry, granted-profile access and removal across responsive real-backend browser suites. Exact validation/coverage and merge evidence belong in the PR. MFA/SSO, production migrations and operational readiness remain outstanding.


## December 14 — Validate scope IDs before confirmation
Employee scope drafts now accept only positive decimal whole-number IDs that JavaScript can represent exactly (maximum 9007199254740991). The linked ID remains text while editing so large values cannot be rounded by the form. Surrounding whitespace and leading zeroes are accepted and normalized for the request; blank fields still remove assignments. Teams accept at most 100 comma-separated entries; empty entries, decimals, exponents, signs, hexadecimal and unsafe integers are rejected before confirmation or HTTP mutation. Duplicates remain subject to server deduplication and count toward the 100-entry request limit.

Validation retains the draft and any displayed recovery token. A corrected draft still requires confirmation. This browser restriction prevents lossy numeric conversion; it does not change the backend Long ID contract, authorization, employee existence/unique-link checks, locks or audit transactions. Backend validation remains authoritative for direct API clients. Larger database IDs require a future string-safe API/UI contract rather than rounding them. Identity unit/API/frontend integration and real-backend browser tests cover boundaries, unchanged state after rejection and corrected saves. No dependency/schema changes or relaxed gates; enterprise readiness work remains outstanding.


## December 15 — Confirm recovery token issuance
ADMIN confirms the loaded account login/ID before issuing a recovery token. The prompt explains that a new token replaces the previous token while existing sessions and the password remain unchanged until a successful reset. Cancelling performs no request and preserves the displayed token. Confirmed attempts clear stale displayed secrets, disable controls while pending and permit a fresh confirmation on retry after failure. Administrators must still verify the recipient before manual handoff; no email is sent.

The ADMIN/CSRF backend, ordered account locks, hashed single-use 15-minute tokens and atomic RESET_ISSUED audit transaction remain authoritative and unchanged. Tests verify replacement invalidation, unchanged session version/password on issuance, audit rollback, cancellation, offline retry and real recovery at responsive widths. Exact build/test/coverage/merge evidence belongs in the PR. MFA/SSO, production migrations and operational readiness remain separate work.


## December 17 — Validate recovery passwords before submission
The password recovery form checks the replacement password before requesting CSRF or sending a reset. It requires a nonblank value with at least 15 Unicode code points and at most 72 UTF-8 bytes, preserving spaces and exact characters rather than trimming/truncating passwords. Invalid drafts retain the token and password for correction and explicitly say no token was submitted. Server attempts still clear both secrets on success or failure; server errors remain generic.

The backend remains authoritative for direct clients. Focused unit and API/persistence checks verify invalid replacement passwords leave token digest/expiry, current password and session version unchanged, and that the same token can complete a corrected Unicode reset exactly once. No role, token lifetime, locking, audit, schema or dependency changes. Frontend unit/integration and responsive real-backend recovery tests cover ASCII/Unicode boundaries, no-request validation, correction and successful sign-in. Validation evidence belongs in the feature PR. MFA/SSO and wider production readiness remain outstanding.


## December 18 — Validate self-service password changes
Change password now checks a nonblank replacement of at least 15 Unicode code points and at most 72 UTF-8 bytes before any HTTP request. Invalid drafts retain both fields for correction and explain that nothing was submitted. Accepted drafts preserve exact spaces and Unicode; server attempts still clear both secrets on success or failure. The password policy helper is shared with recovery so both flows use the same rules.

The backend remains authoritative, including current-password verification, CSRF, self-only identity, admission controls, session revocation, recovery-token cancellation and atomic auditing. Tests verify invalid replacements preserve credentials, recovery and sessions, followed by a corrected Unicode change and fresh login. Unit/API/persistence, frontend integration and real-backend responsive browser results are recorded in the PR. No backend production, schema, permission or dependency change. MFA/SSO and production operational readiness remain outstanding.


## December 19 — Validate initial account passwords
ADMIN account creation now uses the same replacement-password policy as recovery and password change: nonblank, at least 15 Unicode code points and at most 72 UTF-8 bytes. Invalid drafts retain login, role and password for correction, clear stale success feedback and make no HTTP request. Valid attempts preserve the exact password; success and server failure still clear it. The screen now points to the implemented account-management and self-service lifecycle controls.

Server validation, ADMIN/CSRF authorization, least-privilege defaults, duplicate-login handling and atomic ACCOUNT_CREATED auditing remain authoritative. Tests cover invalid drafts, corrected Unicode creation/login, no account or event after server rejection, role boundaries, duplicate recovery and secret cleanup. No backend production, dependency, schema, lock or permission changes. Exact coverage/build/test and responsive real-backend E2E results belong in the PR; MFA/SSO and production readiness remain roadmap work.
