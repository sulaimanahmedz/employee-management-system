# Product roadmap

> Current status (November 19, 2026): authentication lifecycle and scoped authorization merged in PR #22 on November 18 (`38c83dc7d4487bdd6e8c9c1b6cf257d533047674`). Dated entries below describe historical development states, not current merge blockers. MFA/SSO and production operational readiness remain roadmap work.


The goal is an employee management application spanning the employee lifecycle.

## Foundation (this initial codebase)

- React/TypeScript application shell and responsive employee directory.
- Spring Boot feature structure, employee API, validation and local persistence.
- Integration tests, build workflow and development documentation.

## Identity and organization

- Next requested product feature (October 25): full authentication and role-based access. See [authentication delivery plan](authentication-plan.md). Complete pending validation foundations first; no unrelated product feature takes priority.
- Sign-in and role-based permissions for administrators, HR, managers and employees.
- Departments, locations, teams and reporting hierarchy.
- Auditing, PostgreSQL and versioned database migrations.

## Employee lifecycle

- Implemented in source: profile viewing and editing (October 21, 2026); execution validation pending.
- Implemented in source: server-side search, status filtering and pagination (October 24, 2026); execution validation pending.
- Implemented in source: document metadata register (October 24, 2026); validation status is recorded in its feature PR.
- Implemented in source: recorded employment history (October 24, 2026); validation results are recorded in its feature PR.
- Implemented in source: onboarding checklist with owner labels; validation recorded in its feature PR.
- Next: identity-based task assignment, onboarding templates and offboarding workflows.
- Employee self-service and manager views.

## Time and operations

- Attendance records, leave balances and approval workflows.
- Holiday calendars, announcements and notifications.
- Reports and exports governed by role permissions.

## Delivery readiness

- Frontend component and end-to-end tests, accessibility verification.
- Deployment environments, backups, monitoring and recovery procedures.
- Payroll integrations only after requirements and access policies are defined.

## Completed increments

### October 21, 2026 — Employee profiles
- Open an employee from the directory and retrieve their profile from the backend.
- Edit all current profile fields and update the directory and summary counts after saving.
- Preserve drafts after errors, confirm discarding edits, and prevent duplicate save submissions.
- Added backend test source for profile persistence, invalid updates, duplicate-email rollback, unchanged email and deleted employees.
- Validation: static source review only. No dependency downloads, builds, compilation, tests or application startup were performed for this increment.

### October 24, 2026 — Searchable, paginated directory
- Added a bounded server-side directory endpoint with literal substring search, optional status filtering and stable ID ordering.
- Added Apply/Clear filters, page size selection, Previous/Next controls and matching result counts.
- Kept organization totals independent of filters and refreshed directory data after employee changes.
- Preserved the original list endpoint for compatibility.
- Added integration test source and browser acceptance instructions.
- Validation: static source review only; no downloads, builds, compilation, tests or application runs.

### October 24, 2026 — Employee document metadata
- Added per-employee document names, categories and optional expiry dates with list/add/remove UI.
- Added scoped REST endpoints, input validation, missing-record handling and deletion cleanup.
- Added integration tests for metadata lifecycle, cross-employee isolation, invalid input and employee deletion.
- File uploads and document contents remain out of scope; authentication and authorization remain prerequisites for production use.
- Execution validation is recorded in the feature pull request; do not consider the feature validated until those checks pass.

### October 24, 2026 — Recorded employment history
- Added transactional snapshots for profile creation and department/job-title/status changes, with explicit baselines for existing profiles.
- Added a bounded, employee-scoped history endpoint and a read-only profile timeline with pagination, retry and empty states.
- Added tests for normalization/no-op saves, baseline semantics, rollback, scoping, pagination and deletion cleanup.
- Builds, tests and runtime checks are recorded against the feature commit in its pull request before merge.
- Effective dates, actor attribution, retained audit records and manual historical imports remain future work.

### October 24, 2026 — Onboarding checklist
- Added employee-scoped tasks with title, owner label, optional due date, completion and reopening.
- Added paginated profile checklist and progress totals; confirmed removal and loading/error/retry states.
- Added tests for scoping, idempotent completion, validation, pagination and deletion cleanup.
- Validation commands and exact commit SHAs are recorded in the feature PR before merge.
- Identity-based assignments, templates, reminders and offboarding remain future work.

### October 24, 2026 — Edit onboarding task details
- Added scoped task-detail updates and profile edit/cancel controls, retaining drafts on failures and completion state on successful edits.
- Clearing an optional due date is supported; validation and missing/cross-employee records follow existing API conventions.
- Serialized detail/completion updates with a task-row lock to preserve independent fields.
- Regression tests and execution results are recorded in the feature PR before merge.

### October 24, 2026 — Onboarding task filters
- Added server-side pending/completed filtering before pagination and profile filter controls.
- Kept overall checklist progress independent of filters and refreshed page position after mutations.
- Added regression tests for filtered pagination, cross-employee isolation, global totals and invalid filter values.
- Validation commands and exact source commit are recorded in the feature PR before merge.

### October 24, 2026 — Leave request register
- Added employee-scoped annual/personal/unpaid full-day requests, inclusive date validation, pending-overlap prevention and idempotent cancellation.
- Added paginated profile history, confirmation before cancellation and draft retention after failures.
- Added API tests for calendar-day semantics, overlap boundaries, cancellation/re-request, scoping, pagination, invalid input and employee deletion.
- Execution validation commands/results and head/base SHAs are recorded in the feature PR before merge.
- Next: authenticated approval roles, entitlement balances, organization holiday rules and half-day policies; no policy assumptions or status automation introduced.

### October 24, 2026 — Leave status and period filters
- Added combined status and inclusive date-overlap filtering before pagination, scoped to the employee.
- Added Apply/Clear controls, applied-filter summary and matching empty states; mutations preserve applied filters.
- Added regressions for boundary overlap, open-ended periods, filtered paging, isolation and invalid filters.
- Execution validation results and commit SHAs are recorded in the feature PR before merge.

### October 24, 2026 — Edit document metadata
- Added scoped metadata updates and profile Edit/Save/Cancel controls; clearing expiry is supported.
- Retained drafts after failures and confirmed discarding changed metadata.
- Added regression tests for persisted updates, invalid input, cross-employee isolation and missing records.
- Builds, tests and runtime checks are recorded against the feature commit in its PR before merge.

### October 24, 2026 — Paginated document register
- Added a bounded document-page endpoint and profile Previous/Next navigation with totals.
- Preserved the legacy list API and edit drafts; refreshes after mutations recover from empty last pages.
- Added API tests for ordering, page boundaries, isolation, invalid pages and compatibility.
- Build, test and runtime validation results are recorded in the feature PR before merge.

### October 24, 2026 — Document renewal review
- Added an inclusive expiry cutoff filter before document pagination and matching profile Apply/Clear controls.
- Excluded undated records from filtered results, retained current filters after mutations and displayed the applied cutoff.
- Added regression coverage for cutoff boundaries, undated records, filtered pagination, isolation and invalid dates.
- Execution checks and exact commit SHAs are recorded in the feature PR before merge.

### October 24, 2026 — Onboarding deadline review
- Added inclusive due-date filtering combined with completion state before pagination.
- Added profile cutoff/Clear controls while keeping overall progress independent of filters.
- Added tests for boundaries, undated exclusions, combined filters, pagination, isolation and invalid dates.
- Execution validation and exact head/base SHAs are recorded in the feature PR before merge.

### October 25, 2026 — Document category review
- Added category filtering combined with expiry review before pagination and matching Apply/Clear controls.
- Preserved undated records for category-only queries and displayed applied categories.
- Added tests for combined filters, pagination, isolation, compatibility and invalid category values.
- Execution validation and exact head/base SHAs are recorded in the feature PR before merge.

### October 25, 2026 — Leave type review
- Added leave-type filtering combined with status and date period before pagination.
- Added an Apply/Clear-compatible type selector and applied-type summary.
- Added regressions for combined filtering, pagination, cancellation, isolation and invalid types.
- Execution validation and exact commit SHAs are recorded in the feature PR before merge.

### October 25, 2026 — Backend package and responsibility refactor
- Split employee, document, leave, onboarding and employment history into feature packages with controller/service/repository/entity/dto layers.
- Removed entity dependencies on HTTP DTOs; extracted employment history controller/service and the onboarding completion DTO.
- Preserved history writes in the employee transaction, database mappings and HTTP contracts; regrouped existing regression tests by feature.
- Added package/dependency architecture checks and persistent coding standards in AGENTS.md.
- Actual build, regression and runtime integration results with exact head/base SHAs are recorded in the refactor PR before merge.

### October 25, 2026 — Correct pending leave requests
- Added scoped pending-request editing for type and dates, preserving record identity and status.
- Serialized edits with creation/cancellation and excluded the edited record from inclusive overlap checks; cancelled records cannot be changed.
- Added UI edit/save/cancel with draft retention, discard confirmation and active-filter refresh.
- Added regressions for unchanged/self-overlapping edits, collisions and rollback, cancellation, adjacent dates, employee scoping and invalid input.
- Package/layer review, builds, tests and runtime results are recorded against exact head/base SHAs in the feature PR before merge.

### October 25, 2026 — Sortable employee directory
- Added allowlisted server-side sorting by ID, name, department and job title in both directions before pagination.
- Added case-insensitive text ordering with stable ID ties, preserving search/status filters and global totals.
- Added draft/apply/clear sort controls and applied order summary; profile return preserves order.
- Added regression coverage for ordering, page boundaries, equal values, combined filters, empty results and unsupported sort parameters.
- Package/layer review, builds, tests and runtime checks are recorded against exact feature/base SHAs in the PR before merge.

### October 25, 2026 — Employment history event filters
- Added employee-scoped event-kind filtering before pagination and a profile selector with matching counts/empty states.
- Preserved newest-first ordering and original unfiltered behavior.
- Added regressions for filtered pagination, scoping, invalid kinds and legacy baselines.
- Package review, build/test/runtime checks and validated SHAs are recorded in the feature PR before merge.

### October 25, 2026 — Document name search
- Added bounded, literal case-insensitive name search combined with document category/expiry filters before pagination.
- Added Apply/Clear search input and applied text summary, preserving existing edit drafts and filtered refresh behavior.
- Added pagination, scoping, combined-filter, wildcard and length regression coverage.
- Package/layer review and build/test/runtime results are recorded with exact SHAs in the feature PR.

### October 25, 2026 — Test foundations (pending validation gates)
- Added backend unit tests, JaCoCo reports and 100% line/branch gate.
- Added frontend unit/component integration tests, Vitest coverage reports and 100% thresholds.
- Added Playwright real-backend onboarding lifecycle coverage with synthetic database and cleanup.
- This branch must remain unmerged until coverage and E2E gates pass; see its PR for actual results.
- Task-title/owner search was not committed in the previous workspace and remains future work.

### Enterprise readiness priorities
- [ ] Close inherited frontend/backend coverage gaps to 100%.
- [ ] Authentication and role-based authorization with negative access tests.
- [ ] Production database migrations and database integration tests.
- [ ] Actor-attributed auditability and secure data handling.
- [ ] Concurrency, observability, backup/restore and operational recovery tests.
The development application is not enterprise-ready. The current authentication scope is described in authentication-plan.md; dated increments below retain their original validation history.

### October 25, 2026 — Responsive document actions and organized tests (feature branch)
- Moved document action buttons below names and metadata, with wrapping long names and touch-sized controls.
- Improved narrow layouts, form input sizing, wrapping navigation and contained table scrolling.
- Fixed sibling key collisions that duplicated profile sections after edits.
- Separated backend unit/API/integration tests and frontend unit/integration tests; grouped E2E by business feature with shared helpers.
- Four distinct Playwright scenarios execute across five viewport profiles (20 runs). Exact validation and coverage blockers are recorded in the PR.
- A narrated walkthrough previews these unmerged changes; it does not demonstrate actual file upload.

### October 25 — Employment history validation (PR19 pending)
- Added unit coverage for loading, filtering, paging, error recovery and abandoned requests; added HTTP-client integration coverage.
- EmploymentHistory.tsx now measures100% line/branch/function coverage; full-project frontend coverage still fails the unchanged gate.
- Real-backend history scenario passes at five Chromium viewport widths. Backend57 tests and100% line/branch coverage pass. Exact head/base and commands are recorded in PR19; no product behavior changed or merge performed.

### October 25 — Profile validation (PR19 pending)
- Added11 profile unit cases, HTTP conflict/draft-retention integration coverage and a real-browser conflict/recovery scenario at five widths.
- Profile component now measures100% line/branch/function coverage. Full frontend line coverage65.16%; strict project gate still fails.
- Backend57 tests and100% line/branch coverage pass; three E2E scenarios/11 viewport executions pass. Existing sibling-key fix stays on PR20; no production code changed or merge performed.

### October 25 — Leave request validation (PR19 pending)
- Added 11 unit cases, a real-client HTTP conflict integration case, and a real-backend browser lifecycle/overlap scenario at five widths.
- Leave component now measures 100% lines and 98.31% branches. Frontend 41 tests pass; full-project coverage still fails the unchanged gate (71.72% lines, 87.27% branches).
- Backend 57 tests pass with 100% line/branch coverage. No production change or merge; authentication remains next after validation foundations.

### October 25 — Application startup and directory validation (PR19 pending)
- Added six directory unit cases, actual React entry-point/HTTP recovery integration coverage, and a real-backend directory scenario at five viewport widths.
- App.tsx and main.tsx now have 100% line/branch coverage. All 48 frontend tests pass; full frontend coverage remains below the unchanged gate (91.66% lines,90.61% branches).
- Backend57 tests and100% line/branch coverage pass. Document/onboarding coverage and two leave guards remain; no production behavior changed or merge performed. Authentication stays next after foundations.

### October 25 — Document register validation (PR19 pending)
- Added 12 document unit cases, real-client validation/retry integration coverage and a real-backend filtering/edit/removal scenario at five widths.
- Document component now measures100% line/branch/function coverage. All61 frontend tests pass; full frontend coverage remains below the unchanged gate (97.67% lines,95.48% branches).
- Backend57 tests and100% line/branch coverage pass. Onboarding and two leave guards remain. No production change or merge; authentication remains the next product feature.

### October 26 — Onboarding validation (PR19 pending)
- Added 11 onboarding unit cases, an HTTP validation/retry integration case and a real-backend deadline/completion/removal browser scenario at five viewport widths.
- Onboarding now measures 100% line/branch/function coverage; all 73 frontend tests pass. Full frontend coverage is 100% lines and 99.64% branches, leaving two leave-request pending guards uncovered.
- Backend 57 tests and 100% line/branch coverage pass. No production changes or merge; authentication remains next after validation foundations. Exact browser results and validated SHAs are recorded in PR19.

### November 4 — Close leave save-race coverage gaps
- Added two unit regressions proving that simultaneous edit/cancel actions cannot replace an in-flight leave draft before busy controls render, including retention after a failed save.
- All 75 frontend tests pass with full 100% line/branch/function coverage; no production guard, exclusion or threshold was changed.
- Full build/backend/E2E and merge results are recorded against the resulting commit in PR19. PR20 follows in dependency order; authentication remains the next product feature once foundations pass.

### November 4 — Integrate validated foundations and fix document filter spacing
- PR19 merged as `a79e323251b35e5c36cf9bb91a1ca95aacea4ef6` with 100% frontend/backend line and branch coverage, 75 frontend tests, 57 backend tests and 31 browser executions passing.
- Integrated that main into PR20, preserving both roadmap histories and moving all frontend tests into tests/unit or tests/integration. Six feature groups now contain ten E2E scenarios, each run once by five viewport projects (50 executions).
- Addressed issue #21 with a dedicated document filter-action row: 12px spacing, at least 44px controls, equal full-width phone buttons. Added geometric browser assertions alongside long-name wrapping/edit/remove coverage.
- PR20 requires fresh builds, coverage, architecture, real-backend browser and isolated Faker startup checks against the integrated tree before merge. Final commands/results and SHAs are recorded in PR20. Authentication remains next; the application is not enterprise-ready.

### November 5 — Authentication credential foundation (unmerged)
- Added the identity feature with immutable account persistence, normalized unique logins,
  four stored roles, salted BCrypt cost-12 hashing and credential-free identity projection.
- Added focused unit and database integration tests for valid/invalid credentials,
  missing accounts, Unicode/byte limits, duplicate logins and role round trips.
- No public account endpoint, session, bootstrap credential or authorization is enabled.
  Existing APIs remain unauthenticated. Continue this branch with secured sessions,
  protected provisioning, scoped permissions and React flows before merge.
- Build, coverage and existing browser regression results are recorded in the PR;
  authentication-specific API/frontend/E2E gates remain pending. This is not a completed
  authentication feature or enterprise readiness claim.

### November 6 — Authenticated sessions and initial role gate (PR22, unmerged)
- Added Spring Security login/logout, server sessions, CSRF, secure cookie defaults,
  session identity and protected ADMIN account provisioning with explicit empty-store bootstrap.
- Added React login/retry/logout/expiry/access-denied flows. HR can access employee APIs;
  ADMIN has no HR bypass, and MANAGER/EMPLOYEE business access is denied pending linkage.
- Added unit/API/integration and real-backend browser scenarios; authenticated existing
  business fixtures without disabling security. Full validation results are recorded in PR22.
- Adapted Java Faker presentation startup to disposable authenticated admin/HR sessions.
- Login abuse/audit, scoped ownership, account lifecycle/revocation/reset and their full
  acceptance tests remain merge gates. No merge or enterprise readiness is claimed.
- Fixed presentation startup immediately after browser teardown: port preflight permits
  closed TIME_WAIT sockets while still refusing live listeners; failures retain launcher diagnostics.

### November 7 — Login abuse admission controls (PR22, unmerged)
- Added five-attempt/60-second per-login admission, a 16-check concurrency cap and a
  1,024-key memory bound. Fresh sessions do not reset limits; successful login resets its key.
- Kept generic 401 responses and added neutral retry guidance to the login form.
- Added unit concurrency/capacity/expiry tests, real credential/persistence integration,
  API session-isolation checks and a browser throttle scenario at five viewport widths.
- Distributed controls and safe audit, ownership, account lifecycle/revocation and reset
  gates remain pending. Validation commands, coverage and source SHAs are recorded in PR22.

### November 8 — Credential cleanup and session recovery (PR22, unmerged)
- Clear the transient password after failed CSRF retrieval or login transport, as well as
  after HTTP rejection. Users explicitly re-enter credentials when connectivity returns.
- Add frontend unit/integration and real-backend browser connection-loss/recovery coverage.
- Add real-container inactivity expiry coverage: verify the 30-minute default, shorten only
  one synthetic test session, reject expired authentication/CSRF and permit fresh login.
- Add a two-tab browser logout/re-authentication scenario at all five viewport widths.
  Stale content disappears on the next API request; immediate cross-tab notification is not implemented.
- No backend production configuration or permission changes. Audit, scoped ownership,
  account lifecycle/revocation and reset remain required before merging authentication.
  Actual validation results and source SHAs are recorded in PR22.

### November 9 — Cross-tab sign-out (PR22, unmerged)
- Successful server logout now sends an opaque same-origin notification so other tabs
  remove their workspace without waiting for a business API request.
- Late session-check responses/errors cannot restore identity or replace sign-out feedback.
- Disabled storage does not turn a successful server logout into a UI failure; API 401
  recovery remains the fallback. Failed server logout does not publish a notification.
- Added unit, frontend integration and real-backend browser coverage, including storage
  failure. No backend permission/session configuration changes or dependency upgrades.
- Full validation and exact source/base SHAs are recorded in PR22. Audit, ownership,
  account lifecycle/revocation and reset remain authentication merge blockers.

### November 10 — Administrative account creation screen (PR22, unmerged)
- ADMIN now has a responsive account-creation screen using the existing protected API,
  with EMPLOYEE as the default role and explicit role selection.
- Show server validation/conflict feedback, retain non-secret inputs after failure,
  clear passwords after every submission and prevent duplicate pending submissions.
- Add unit/frontend integration, assigned-role backend API and real-backend browser tests
  for creation, short-password rejection, duplicates, new-account login and denied escalation.
- No public registration, employee-data bypass, invitations or external messages.
  Account editing/deactivation, password changes, reset, auditing and scoped ownership
  remain unfinished; exact validation and source SHAs are recorded in PR22.

### November 11 — Complete provisioning role acceptance (PR22, unmerged)
- Added browser provisioning/login cases for ADMIN, HR and MANAGER, complementing the
  existing EMPLOYEE scenario. Assert the single assigned authority, permitted workspace,
  employee-route boundaries and denied administrative escalation with valid CSRF.
- Added explicit least-privilege role-selection unit cases and expired-session provisioning
  integration coverage that removes administration and credentials.
- No production behavior or dependencies changed. This completes additional acceptance
  coverage for the creation screen; account lifecycle, audit, ownership and reset remain pending.
- November 10 validation and fresh committed-source results are recorded in PR22.

### November 12 — Administrative account directory (PR22, unmerged)
- Add ADMIN-only, ten-row paginated account review (ID/login/role), stable ID ordering
  and invalid-offset rejection. No credential fields are serialized.
- Add an on-demand responsive directory, Previous/Next and refresh, with stale-result
  removal on failure and session-expiry cleanup through the shared client.
- Add feature-owned unit/API/persistence/frontend integration and real-backend E2E
  tests for pagination, permission boundaries, invalid pages and connectivity recovery.
- Validation commands, exact committed source and coverage results are recorded in PR22.
  Auditing, scoped ownership, account mutation/revocation and password/reset lifecycle
  remain required; this increment does not complete authentication or enable deployment.

### November 13 — Credential verification audit foundation (PR22, unmerged)
Credential verification now emits timestamped application-log records with fixed event codes:
AUTH_CREDENTIALS_ACCEPTED (persisted numeric account ID only), AUTH_CREDENTIALS_REJECTED
(including limiter rejection), and AUTH_VERIFICATION_UNAVAILABLE (unexpected verification
failure). No submitted login, password, token, header or exception message/stack is supplied
to this audit logger. Unknown and known-account rejection keep identical generic HTTP errors.
Accepted credentials do not prove that a session was subsequently established. CSRF rejection
occurs before the provider and is outside this increment; logout, authorization and account
mutation auditing remain pending.
These are application logs, not durable/tamper-evident audit storage. Configure access,
retention, collection, volume controls and failure monitoring before production; rejected
records deliberately cannot correlate a submitted identity. No audit retrieval endpoint or
browser disclosure is introduced. Full identity readiness remains blocked by scoped ownership,
account lifecycle/revocation/reset and the remaining audit/operational requirements.
Unit/API/persistence collaboration tests verify outcomes and secret-free records; frontend
unit/integration and real-backend browser tests verify generic errors and successful recovery.
Executed validation and exact head/base SHAs are recorded in PR22.

Audit API validation exposed duplicate failed verification through local/parent authentication
managers. The security chain now uses a dedicated ProviderManager with no parent fallback,
so each HTTP login attempts credentials once. Regression tests assert one audit record per
request and successful correct credentials after four failures (the fifth admitted attempt).

### November 14 — Read-only authenticated account profile (PR22, unmerged)
All four authenticated roles can select View my account to read their stored account ID,
login and assigned role. GET /api/v1/auth/profile resolves only the authenticated principal;
query parameters cannot select another account. Passwords/hashes are never returned.
Anonymous or no-longer-stored identities receive401. The UI clears stale data on failed
refresh, ignores late unmounted responses and removes the profile on session expiry/logout.
This account identity view does not expose employee records or enable scoped employee/team
access. Account mutation, password changes, revocation, reset and complete audit infrastructure
remain unfinished. Exact validation results and source/base SHAs are recorded in PR22.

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
all application errors or account mutations. Full identity lifecycle, ownership,
revocation/reset and enterprise readiness remain unfinished. Validation is recorded in PR22.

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

## November 17 — Combined authentication completion work
The auth branch adds password changes, account deactivation/role management, session revocation, manual single-use recovery, explicit account/employee/team scope and durable security records. See the current matrix in authentication-plan.md. Completion requires the combined gates and merge recorded in PR22; prior passing micro-increments are not completed authentication. MFA/SSO and operational readiness remain explicitly tracked separately.

## November 19 — Security event review
- Add administrator navigation through existing twenty-record security-event pages, with explicit IDs, empty states, retry and refresh.
- Clear stale records on failed requests and abort/ignore reads after unmount or session expiry.
- Validate persistence ordering/page bounds, role restrictions, real-client expiry and real-backend browser navigation/recovery at five widths.
- No schema, backend production permissions or dependency changes. Validation and merge status are recorded in this feature PR. Immutable retention, actor enrichment, exports and production audit operations remain separate readiness work.

## November 20 — Onboarding task search
Adds the previously deferred title/owner-label search, combined with completion/deadline filters before pagination. Includes literal wildcard behavior, length validation, employee isolation, role boundaries, global progress preservation, edit refresh and transport recovery. Validation and exact commit/base SHAs are recorded in its feature PR. No identity-based task assignment or notification is implied.

## November 21 — Security event action review
Adds administrator action filtering before pagination, retained through refresh/retry, with All actions reset. Unit/API/persistence/frontend integration and real-backend browser suites cover filtered pages, empty results, invalid actions, role boundaries and responsive interaction. Validation/merge evidence is recorded in the feature PR. Retention, exports, tamper evidence and broader operational readiness remain separate requirements.

## November 22 — Account role review
Adds ADMIN-only account directory filtering by assigned role before pagination, with matching counts, page reset and retained refresh/error recovery. Unit, API, persistence and frontend integration tests cover role isolation, bounds, invalid values and permissions; real-backend E2E covers pagination, filter changes and connectivity recovery at five widths. Validation/merge evidence belongs in the feature PR. Deactivated accounts remain included; this does not implement active-session inventory, access certification or enterprise SSO.

## November 23 — Account status review
Administrators can review active/deactivated state alongside role and ID in the account directory, refresh after access changes and recover from transport failures without stale status. Separate directory projection avoids exposing credentials or changing self-profile/provisioning contracts. Unit/API/persistence/frontend integration and real-backend browser tests cover both states, refresh, role restrictions and responsive behavior. Exact validation/merge results are recorded in the feature PR. This is a last-read access flag, not live-session inventory or enterprise access certification.

## November 26 — Account access status filtering
Adds administrator review of active or deactivated accounts, independently or combined with role, before pagination. Selection resets paging; refresh/retry preserves both filters and failed reads clear stale data. Unit/API/persistence/frontend integration and real-backend E2E cover counts, ordering, access-change refresh, invalid input, permissions and responsive interaction. Validation and merge evidence belongs in the feature PR. This is a stored access-state filter, not active-session inventory or enterprise access certification.

## November 27 — Security event subject investigation
Adds ADMIN-only review by affected account ID, independently or combined with action, with paging, clear, explicit applied-filter state and failed-read recovery. Unit/API/persistence/frontend integration and real-backend E2E cover ordering, bounds, actor/subject distinction, invalid IDs, permissions and responsive interaction. Exact validation and merge results are recorded in the feature PR. Retention, tamper evidence, exports and operational audit controls remain separate readiness work.

## November 28 — Security event actor investigation
Adds ADMIN-only review by acting account, combined with subject and action, before pagination. Explicit draft/apply/clear controls retain applied filters through paging and failure recovery. Unit/API/persistence/frontend integration and real-backend E2E cover actor/subject distinction, null attribution, filter combinations, validation, permissions and responsive interaction. Validation and merge evidence belong in the feature PR. This does not supply missing actor attribution or complete immutable audit/operational readiness.


## November 29 — Account login search
Adds ADMIN-only literal login search combined with role/status before pagination, with explicit apply/clear, matching counts and failure recovery. Unit/API/persistence/frontend integration and real-backend browser suites cover normalization, length limits, literal wildcard characters, filtered pages, permissions and responsive interaction. Exact validation and merge evidence are recorded in its feature PR. MFA/SSO and production operational readiness remain separate work.


## November 30 — Administrator account creation audit
Adds atomic, actor-attributed ACCOUNT_CREATED records for successful administrator provisioning and exposes the category in security-event review. Unit/API/persistence/frontend integration and real-backend E2E cover trusted attribution, duplicate and access/CSRF rejection, audit-failure rollback, review recovery and responsive widths. No history is backfilled; bootstrap attribution, immutable retention, MFA/SSO and production operational readiness remain separate work. Exact validation and merge evidence belong in the feature PR.

## December 4 — Security event UTC period investigation
Adds inclusive-start/exclusive-end administrator audit filtering combined with action, actor and subject. Includes explicit apply/clear, pagination preservation, invalid-period errors and failed-read recovery. Unit/API/persistence/frontend integration and real-backend responsive E2E cover the usable flow; exact validation and merge evidence belongs in the feature PR. Immutable retention, exports, MFA/SSO and operational readiness remain separate requirements.

## December 5 — Self-service sign out all sessions
Adds confirmed self-only revocation for every role, unchanged-password fresh login, recovery-token cancellation and atomic actor-attributed auditing. Unit/API/persistence/frontend integration and real-backend two-browser E2E cover CSRF, role access, cross-user isolation, failures, rollback and responsive behavior. Validation and merge evidence belong in the feature PR. Device inventory, MFA/SSO and enterprise operational readiness remain separate work.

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

## December 17 — Pending leave totals
HR sees pending leave request counts and inclusive calendar days by leave type, plus an overall total, in each profile's leave register. Totals ignore list filters/paging, exclude cancelled requests and refresh after record/edit/cancel. Unit/API/persistence/frontend integration and real-backend responsive E2E cover aggregation (including month/year/leap-day spans), employee isolation, HR-only access, missing employees, filter independence, failed-read retry and responsive widths. Leave approval, entitlement balances and working-day calendars remain separate roadmap work. Validation and merge evidence belong in the feature PR.

## December 17 — Validate recovery passwords before submission
The password recovery form checks the replacement password before requesting CSRF or sending a reset. It requires a nonblank value with at least 15 Unicode code points and at most 72 UTF-8 bytes, preserving spaces and exact characters rather than trimming/truncating passwords. Invalid drafts retain the token and password for correction and explicitly say no token was submitted. Server attempts still clear both secrets on success or failure; server errors remain generic.

The backend remains authoritative for direct clients. Focused unit and API/persistence checks verify invalid replacement passwords leave token digest/expiry, current password and session version unchanged, and that the same token can complete a corrected Unicode reset exactly once. No role, token lifetime, locking, audit, schema or dependency changes. Frontend unit/integration and responsive real-backend recovery tests cover ASCII/Unicode boundaries, no-request validation, correction and successful sign-in. Validation evidence belongs in the feature PR. MFA/SSO and wider production readiness remain outstanding.

## December 18 — Document expiry status
HR sees, in each profile's document register, how many document records are expired, due within 30 days, expiring later or undated, plus a total, as of the viewer's local date. Counts ignore register filters/paging and refresh after add/edit/remove. Unit/API/persistence/frontend integration and real-backend responsive E2E cover inclusive window edges, year-range validation, employee isolation, HR-only access, missing employees, filter independence, failed-read retry and responsive widths. Automated reminders, configurable windows and organization-wide expiry reporting remain separate roadmap work. Validation and merge evidence belong in the feature PR.

## December 18 — Validate self-service password changes
Change password now checks a nonblank replacement of at least 15 Unicode code points and at most 72 UTF-8 bytes before any HTTP request. Invalid drafts retain both fields for correction and explain that nothing was submitted. Accepted drafts preserve exact spaces and Unicode; server attempts still clear both secrets on success or failure. The password policy helper is shared with recovery so both flows use the same rules.

The backend remains authoritative, including current-password verification, CSRF, self-only identity, admission controls, session revocation, recovery-token cancellation and atomic auditing. Tests verify invalid replacements preserve credentials, recovery and sessions, followed by a corrected Unicode change and fresh login. Unit/API/persistence, frontend integration and real-backend responsive browser results are recorded in the PR. No backend production, schema, permission or dependency change. MFA/SSO and production operational readiness remain outstanding.

## December 19 — Onboarding deadlines
HR sees, in each profile's onboarding checklist, how many open tasks are overdue, due within 7 days, due later or undated, plus open, completed and total counts, as of the viewer's local date. Completed tasks are never overdue. Counts ignore checklist search/filters/paging and refresh after add/edit/complete/reopen/remove. Unit/API/persistence/frontend integration and real-backend responsive E2E cover inclusive window edges, completion, year-range validation, employee isolation, HR-only access, missing employees, filter independence, failed-read retry and responsive widths. Reminders, configurable windows, identity-based task assignment and organization-wide onboarding reporting remain separate roadmap work. Validation and merge evidence belong in the feature PR.

## December 20 — Department headcount
HR sees, above the employee directory, how many employees each department has in total and by status (active, on leave, inactive) across the whole organization. Counts ignore directory search, status filters, sorting and paging and refresh after adding an employee, retrying the directory or returning from a profile. Unit/API/persistence/frontend integration and real-backend responsive E2E cover grouping by stored name, case-variant departments, status splits, moves and deletions, empty organizations, HR-only access, filter independence, failed-read retry and responsive widths. Department entities, reporting lines, normalizing department names and headcount history/trends remain separate roadmap work. Validation and merge evidence belong in the feature PR.

## December 19 — Validate initial account passwords
ADMIN account creation now uses the same replacement-password policy as recovery and password change: nonblank, at least 15 Unicode code points and at most 72 UTF-8 bytes. Invalid drafts retain login, role and password for correction, clear stale success feedback and make no HTTP request. Valid attempts preserve the exact password; success and server failure still clear it. The screen now points to the implemented account-management and self-service lifecycle controls.

Server validation, ADMIN/CSRF authorization, least-privilege defaults, duplicate-login handling and atomic ACCOUNT_CREATED auditing remain authoritative. Tests cover invalid drafts, corrected Unicode creation/login, no account or event after server rejection, role boundaries, duplicate recovery and secret cleanup. No backend production, dependency, schema, lock or permission changes. Exact coverage/build/test and responsive real-backend E2E results belong in the PR; MFA/SSO and production readiness remain roadmap work.

## December 22 — Upcoming leave
HR sees, above the employee directory, which employees have pending leave under way or starting within 14 days, across the whole organization, and can open the profile from the row. Cancelled requests are excluded and directory filters do not apply. Unit/API/persistence/frontend integration and real-backend responsive E2E cover inclusive window edges, ordering, paging, edits, cancellation, employee deletion, HR-only access, invalid parameters, failed-read retry and responsive widths. Leave approval, a manager view limited to assigned teams, configurable windows, department filtering, working-day calendars and notifications remain separate roadmap work. Validation and merge evidence belong in the feature PR.

## December 23 — Expiring documents
HR sees, above the employee directory, which document records of active and on-leave employees have expired or expire within 30 days, across the whole organization, and can open the profile from the row. Undated records and records of inactive employees are excluded and directory filters do not apply. Unit/API/persistence/frontend integration and real-backend responsive E2E cover inclusive window edges, ordering, paging, edits, removal, employee status changes and deletion, HR-only access, invalid parameters, failed-read retry and responsive widths. Automated reminders, configurable windows, department or category filtering, export, file storage and a manager view limited to assigned teams remain separate roadmap work. Validation and merge evidence belong in the feature PR.

## December 24 — Onboarding tasks due
HR sees, above the employee directory, which open onboarding tasks of active and on-leave employees are overdue or due within 7 days, across the whole organization, and can open the profile from the row. Completed and undated tasks and tasks of inactive employees are excluded and directory filters do not apply. Unit/API/persistence/frontend integration and real-backend responsive E2E cover inclusive window edges, ordering, paging, completion, rescheduling, removal, employee status changes and deletion, HR-only access, invalid parameters, failed-read retry and responsive widths. Automated reminders, configurable windows, owner or department filtering, completing tasks directly from the panel and a manager view limited to assigned teams remain separate roadmap work. Validation and merge evidence belong in the feature PR.

## December 29 — Directory department filter
HR can select a department in the headcount table to list exactly its employees in the directory, narrow them by search and status, and return to all departments. Unit/API/persistence/frontend integration and real-backend responsive E2E cover exact matching, special characters, combined filters, paging, agreement with headcount totals, transfers, HR-only access, invalid parameters, failed-read retry and responsive widths. Selecting several departments, structured departments with reporting lines, shareable filter links, export and a manager view limited to assigned teams remain separate roadmap work. Validation and merge evidence belong in the feature PR.

## December 30 — Directory export
HR can download the employees matching the applied directory filters as a CSV file, in the applied order and across all pages. Unit/API/persistence/frontend integration and real-backend responsive E2E cover filters, ordering, more than one page of matches, quoting, Unicode, spreadsheet-formula protection, the 5,000-employee limit, HR-only access, invalid parameters, cancellation, failure with a new attempt and responsive widths. Recording exports in the security event log, selectable columns, Excel or PDF files, exports of leave, documents or onboarding tasks, scheduled reports and a manager export limited to assigned teams remain separate roadmap work. Validation and merge evidence belong in the feature PR.
