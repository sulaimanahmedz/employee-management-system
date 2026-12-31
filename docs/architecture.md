# Architecture

> Current status (November 19, 2026): authentication lifecycle and scoped authorization merged in PR #22 on November 18 (`38c83dc7d4487bdd6e8c9c1b6cf257d533047674`). Dated entries below describe historical development states, not current merge blockers. MFA/SSO and production operational readiness remain roadmap work.


The repository is a monorepo with separately built frontend and backend applications. The backend is a modular monolith: business features own their controllers, services, DTOs, entities and repositories. Features are `employee`, `document`, `leave`, `onboarding`, `employmenthistory` and `identity`. Each owns `controller`, `service`, `repository`, `entity` and `dto` subpackages. Add future modules alongside these; create layers only when needed. Shared exception translation lives in `com.ems.common.exception`.

Controllers handle HTTP concerns and delegate to services. Services own business rules and transactions; repositories provide Spring Data persistence without a redundant DAO layer. Entities accept domain values, never API DTOs. Response DTO factories may map entities, but entities cannot depend back on DTOs. Use constructor injection and explicit project imports. Integration tests live under their owning feature; `PackageArchitectureTest` checks package placement and project dependency directions without adding a dependency.

Employment history has its own controller and service. EmployeeService delegates snapshot recording to EmploymentHistoryService, whose write methods require an existing transaction. Employee row locks, snapshot rollback, REST routes, JSON fields, entity names and table names remain unchanged. Cross-feature employee entity references and repository lookups are intentional for ownership checks; cross-feature business operations use services.

## Request flow

React components call feature-specific API functions through the shared HTTP client. `/api/v1` controllers validate request DTOs, call transactional services and return response DTOs. JPA repositories handle persistence. Entities are not exposed directly in HTTP responses.

The Vite development server proxies API requests to Spring Boot, avoiding cross-origin configuration for local development. For production, serve the frontend and API under one origin using a reverse proxy or explicitly configure trusted frontend origins.

## Persistence and error handling

H2 uses a local file under the backend working directory. Hibernate updates the schema for local development only. Replace this with versioned migrations and a production database before deployment. Tests use an isolated in-memory database. No seed data is loaded.

Request validation uses Jakarta Validation. Errors follow Spring problem details, with field-level validation errors and conflict responses for duplicate email addresses. Email addresses are normalized before persistence, and the database unique constraint handles concurrent duplicate submissions.

## Extension points

- Identity and access: extend the enforced role/scoped model with MFA/SSO and operational identity controls.
- Organization: replace department text with department and reporting-line relationships.
- Employee lifecycle: add onboarding, employment history and audited status transitions.
- Attendance and leave: create separate feature modules with their own business rules.
- Scale: the UI uses bounded database pagination; add indexes and specialized text search as data grows.
- Operations: add schema migrations, structured observability and deployment configuration.

Payroll, leave approval, attendance tracking, immutable audit history and production hosting remain unimplemented. The unmerged authentication branch adds the session boundary described below. The UI exposes list/create and a dedicated view/edit profile screen using the existing GET/PUT endpoints; deletion is currently API-only. Profile data is fetched when opened. A successful update invalidates the directory; returning fetches the applied search page and organization totals again. Failed saves retain the draft. Requests abandoned while loading a profile are cancelled and ignored. Concurrent edits from different users still follow last-write-wins; optimistic locking is a future improvement.

## Directory queries

The UI uses `GET /api/v1/employees/directory`, a dedicated DTO with a bounded employee page, matching counts and separate global aggregates. A JPA Specification combines literal case-insensitive substring search with status equality. Criteria `locate` avoids treating SQL wildcard characters as patterns. Page requests use an allowlisted sort (ID by default) and validate size/offset before repository access. EmployeeService maps sortBy/direction to fixed Spring Data orders: case-insensitive last/first name, department, job title, or numeric ID. Non-ID sorts append ID ascending for deterministic ties. Arbitrary property paths never reach persistence. No extra dependency or schema change is required.

The original list endpoint remains available for existing callers, but is no longer used by the UI. Filter submission resets page zero. Aborted requests cannot replace newer directory state. Empty pages after deletion or changed filter membership trigger a fetch of the last valid page. Database search and aggregate queries can observe concurrent changes at the configured isolation level; pagination is not a frozen snapshot. Substring scans and aggregate counts still need performance review before large-scale production use.

## Recorded employment history

EmployeeService delegates employment snapshots to EmploymentHistoryService in the same transaction as profile creation/update. Updates take a pessimistic write lock on the employee row to serialize the baseline and change snapshot decision. History does not add optimistic edit-conflict detection: profile updates still use last-write-wins. Read APIs return DTO pages sorted by descending history ID. Database foreign-key cascade removes snapshots on employee deletion. This is a profile history feature, not an immutable compliance audit trail.

## Leave mutation consistency

LeaveRequestService owns create/edit/cancel transactions. Every mutation takes a pessimistic write lock on the employee before loading or modifying a request and checking inclusive pending overlaps. Edits exclude the current request ID and reject cancelled records. The entity accepts type/date values without depending on transport DTOs; the controller validates the existing standalone LeaveRequestInput. Concurrent edits remain last-write-wins, but create/edit/cancel share the same lock ordering. No schema or dependency change is required.

## Identity and sessions (authentication branch, not yet merged)

Identity owns controller/service/repository/entity/dto layers. SessionController maps the
framework authentication/CSRF context; AccountController delegates provisioning to
AccountService. IdentitySecurityConfiguration is infrastructure wiring in the identity
service package and enforces the route matrix in docs/authentication-plan.md. The account
provider delegates credential verification to the transactional account service. No
cross-feature persistence or locking semantics were changed.

Spring Security protects every employee route for HR only. ADMIN provisions accounts but
has no employee-data bypass. Manager/employee access is denied until explicit ownership
relationships exist. Sessions are server-side, CSRF remains enabled, and cookies default
to Secure/HttpOnly/SameSite Strict. Existing HTTP tests use authenticated HR fixtures with
CSRF through the real filter chain; dedicated identity API/E2E tests use actual login.
No architecture or coverage guardrails are relaxed. See the authentication plan for the
remaining abuse-control, revocation, reset and scoped-authorization gates before merge.

LoginAttemptService is an identity service owning synchronized, bounded in-memory login
admission. AccountAuthenticationProvider reserves before credential verification and releases
in finally; successful credentials reset only their normalized login counter. No controller,
repository or entity responsibilities are moved. This single-instance limiter is not a
replacement for distributed controls or security auditing; see the authentication plan.

Cross-tab sign-out is a frontend identity concern: sessionEvents publishes only a random
notification marker in localStorage, never credentials, identity or session/CSRF tokens.
The subscriber clears identity/password/CSRF state; a session generation guard rejects
late session-check responses after sign-out. Server logout remains authoritative and
storage failure cannot undo it. This is best-effort same-origin browser notification,
not server-side password/role-change revocation or a distributed session store.

AccountProvisioning is a focused React identity component using the shared CSRF-aware HTTP
client. AuthShell selects it for ADMIN, while HR retains the employee workspace and other
roles remain denied business access. Backend authorization is unchanged and authoritative;
the existing AccountController delegates to AccountService. Creation defaults to EMPLOYEE,
passwords clear on both success/failure, and a ref guards duplicate pending submissions.

The identity account directory delegates HTTP pagination to AccountService, which validates
a bounded ten-row offset and requests repository pages ordered by unique ID. AccountPage
contains only AccountIdentity DTOs; persistence entities/hashes never leave the service.
The existing ADMIN route rule protects reads as well as provisioning. AccountDirectory
loads on demand, aborts on unmount and ignores late responses. No permission bypass,
new schema, dependency, or transaction/locking changes are introduced.

AuthenticationAuditService is a focused identity service. AccountAuthenticationProvider
records credential outcomes through constructor injection, including admission rejection,
while preserving release-in-finally and rethrowing the original failure. Only fixed event
codes and the persisted numeric success identity reach its logger; no HTTP strings or
exceptions cross that interface. It changes no repository, transaction or role boundaries.
Application-log records are an initial audit sink; durability and broader event coverage
remain requirements described in the authentication plan.

Audit API validation exposed duplicate failed verification through local/parent authentication
managers. The security chain now uses a dedicated ProviderManager with no parent fallback,
so each HTTP login attempts credentials once. Regression tests assert one audit record per
request and successful correct credentials after four failures (the fifth admitted attempt).

AccountProfileController obtains the account key from Authentication and delegates to the
read-only AccountService identity lookup. It maps a missing account to401; entities remain
behind AccountIdentity DTOs. AccountProfile is a focused, on-demand React identity component
using the shared client. Existing role scopes, transactions and locking are unchanged.

IdentitySecurityConfiguration injects AuthenticationAuditService into the security-chain
factory. Login/logout success callbacks emit fixed lifecycle events after the framework's
normal processing and retain existing204 responses. No HTTP context enters the audit service,
and no controller, entity, repository, transaction or role permission changes are introduced.

AccessAuditService owns fixed rejection-event formatting; security-filter callbacks call
it without passing HTTP data. AuthenticationAuditService retains credential/lifecycle
events. No entity, DTO, repository, transaction, locking or role scope changes are made.

RequestCacheConfiguration supplies a NullRequestCache bean in identity/service, explicitly
injected into the security chain. This API has no saved-request redirect/replay workflow.
CSRF sessions, session fixation protection and business transaction boundaries are unchanged.

## Identity lifecycle and scope
AccountLifecycleService serializes administrative state changes with ordered account locks and owns password/reset transactions. AccountScopeService validates employee IDs through EmployeeService and stores explicit manager grants; no controller uses another feature repository. SessionPrincipal carries an immutable persisted-version stamp; SessionRevocationFilter checks it before CSRF/authorization on each authenticated request. AuditTrailService persists fixed security events, joining lifecycle transactions. Controllers expose standalone validated DTOs only. Scoped profile routes grant no access to nested employee resources.

## Security event review
SecurityEventReview owns read-only pagination/loading/error state separately from account mutations. It calls the existing ADMIN-only AuditTrailService list endpoint through the shared client, aborts on unmount and ignores late completions. Twenty-row descending-ID offset pages are live, not snapshot-isolated. Backend layers, permissions, transactions and persistence remain unchanged.

## Onboarding search
OnboardingTaskController accepts an optional q parameter and delegates to OnboardingTaskService. The service normalizes and bounds the term and combines literal Criteria locate predicates for title/owner with employee, completion and deadline predicates before paging. Overall completion counts remain employee-wide. No schema, role, transaction or locking changes. The frontend separates draft and applied search, resetting pagination only when applied/cleared.

## Security event action filter
AccountLifecycleController binds an optional SecurityEvent.Action and delegates to AuditTrailService. The service keeps page validation and chooses the repository action query before descending-ID pagination. DTO projection and read-only transaction boundaries are unchanged. SecurityEventReview retains the selected action through paging/retry and resets page zero on selection. No schema, permission or dependency changes.

## Account role review
AccountController binds the optional AccountRole enum and delegates to AccountService. The service validates page bounds and chooses an ordered repository role query before DTO projection. Read-only transactions, role-change locking and server authorization remain unchanged. AccountDirectory resets page zero on selection and retains the role during navigation and refresh/error recovery. No schema or dependency changes.

## Account status review
AccountPage now contains AccountDirectoryEntry DTOs with the stored enabled flag, projected in AccountService's read-only directory transaction. AccountIdentity remains unchanged for authentication, provisioning and self-profile. No entity depends on DTOs; controllers, repositories, permissions, locks and schema are unchanged. AccountDirectory renders the flag as Active/Deactivated and uses existing refresh/error cleanup behavior.

## Account access status filtering
AccountController binds optional Boolean enabled and delegates to AccountService. The read-only service chooses the repository role/status combination before ID-ordered pagination and DTO mapping. No entity depends on transport types; transaction, locking and authorization rules remain unchanged. AccountDirectory preserves both filters across navigation and failed-read recovery. No schema or dependency changes.

## Security event subject review
AccountLifecycleController binds an optional Long subjectId. AuditTrailService validates positivity and selects the action/subject repository query before bounded descending-ID pagination. Read-only transactions, audit recording and permission boundaries are unchanged. SecurityEventReview keeps draft and applied subjects separate and passes IDs as decimal strings to avoid JavaScript integer rounding. No entity dependencies, schema or dependency changes.

## Security event actor review
AccountLifecycleController binds optional actorId and delegates validation to AuditTrailService. For actor-filtered reads, a parameterized repository query combines optional action/subject before bounded ID-descending pagination; unfiltered routes retain their queries. Read-only transactions, audit recording, locking and authorization are unchanged. React stores draft/applied actor IDs as strings, avoiding request-value rounding. No schema, entity-layer or dependency changes.


## Account login search
AccountController binds optional q and delegates normalization/length validation to AccountService. A parameterized JPQL locate query combines nonblank login search with optional role/status before ID-ascending pagination. Blank queries retain existing repository paths. Transactions, locking and entity boundaries remain unchanged. AccountDirectory separates draft/applied search and URL-encodes it through the shared client.


## Atomic administrator provisioning audit
AccountController extracts the trusted SessionPrincipal account ID and delegates creation to AccountProvisioningService. This focused identity service coordinates AccountService and AuditTrailService inside one transaction; their REQUIRED transactions join it. A failed event write rolls back the flushed account. Entities accept domain values only. Bootstrap continues using AccountService directly and is explicitly outside the administrator-creation event scope. The existing read-only review adds ACCOUNT_CREATED to its action selector.

## Security event period review
AccountLifecycleController binds optional Instant bounds; AuditTrailService validates their order and selects a parameterized repository period query combining action/actor/subject before paging. The original unbounded query paths remain compatible. Read-only transactions, audit writes, entity dependencies and authorization are unchanged. React keeps draft dates separate from applied UTC-midnight bounds.

## Self-service session revocation
SessionManagementController derives login only from Authentication and delegates to SessionManagementService. The transactional service locks that account, increments its security version through an entity method, clears recovery tokens and records SESSIONS_REVOKED through AuditTrailService in the same transaction. Existing per-request SessionRevocationFilter enforces revocation; no entity depends on DTOs. React clears authentication through existing sign-out notifications only after successful mutation. In-flight requests are not cancelled.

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
LeaveRequestController exposes `GET /api/v1/employees/{employeeId}/leave-requests/summary` and delegates to LeaveRequestService. The service's read-only transaction checks the employee and calls one grouped LeaveRequestRepository JPQL aggregate (count and inclusive `(endOn - startOn) by day + 1` sums for PENDING requests), returned through the PendingLeaveTotal repository projection. The service fills absent types with zeroes in enum order and maps to the LeaveSummaryResponse DTO; no entity depends on DTOs. Existing HR-only route security, create/edit/cancel employee-row locks, schema and dependencies are unchanged. Totals are computed per read and are not snapshot-isolated from concurrent leave mutations. React's LeaveSummary component owns its own loading/error/retry state, aborts superseded reads, and reloads when LeaveRequests' existing reload counter changes after successful mutations or manual refresh; list filters and paging do not trigger it.

## December 17 — Validate recovery passwords before submission
The password recovery form checks the replacement password before requesting CSRF or sending a reset. It requires a nonblank value with at least 15 Unicode code points and at most 72 UTF-8 bytes, preserving spaces and exact characters rather than trimming/truncating passwords. Invalid drafts retain the token and password for correction and explicitly say no token was submitted. Server attempts still clear both secrets on success or failure; server errors remain generic.

The backend remains authoritative for direct clients. Focused unit and API/persistence checks verify invalid replacement passwords leave token digest/expiry, current password and session version unchanged, and that the same token can complete a corrected Unicode reset exactly once. No role, token lifetime, locking, audit, schema or dependency changes. Frontend unit/integration and responsive real-backend recovery tests cover ASCII/Unicode boundaries, no-request validation, correction and successful sign-in. Validation evidence belongs in the feature PR. MFA/SSO and wider production readiness remain outstanding.

## December 18 — Document expiry status
EmployeeDocumentController exposes `GET /api/v1/employees/{employeeId}/documents/summary` with an optional ISO `asOf` and delegates to EmployeeDocumentService. The service's read-only transaction checks the employee, defaults `asOf` from an injected `Clock` (UTC; the Spring constructor uses the system UTC clock), rejects dates outside years 0001–9999, and calls one conditional JPQL aggregate, `EmployeeDocumentRepository.expiryCounts`, returned through the `DocumentExpiryCounts` repository projection (total, undated, expired before `asOf`, due from `asOf` through `asOf + 30` days inclusive). The service maps counts to the `DocumentExpirySummaryResponse` DTO, which derives the later count; no entity or DTO depends on services, controllers or repositories. Existing HR-only route security, document transactions, schema and dependencies are unchanged. Counts are computed per read and are not snapshot-isolated from concurrent document mutations. React's DocumentExpirySummary component sends the viewer's local date, owns its own loading/error/retry state, aborts superseded reads, and reloads when EmployeeDocuments' dedicated summary key changes after successful add/edit/remove or **Refresh list**; register filters and paging do not trigger it.

## December 18 — Validate self-service password changes
Change password now checks a nonblank replacement of at least 15 Unicode code points and at most 72 UTF-8 bytes before any HTTP request. Invalid drafts retain both fields for correction and explain that nothing was submitted. Accepted drafts preserve exact spaces and Unicode; server attempts still clear both secrets on success or failure. The password policy helper is shared with recovery so both flows use the same rules.

The backend remains authoritative, including current-password verification, CSRF, self-only identity, admission controls, session revocation, recovery-token cancellation and atomic auditing. Tests verify invalid replacements preserve credentials, recovery and sessions, followed by a corrected Unicode change and fresh login. Unit/API/persistence, frontend integration and real-backend responsive browser results are recorded in the PR. No backend production, schema, permission or dependency change. MFA/SSO and production operational readiness remain outstanding.

## December 19 — Onboarding deadlines
OnboardingTaskController exposes `GET /api/v1/employees/{employeeId}/onboarding-tasks/summary` with an optional ISO `asOf` and delegates to OnboardingTaskService. The literal `/summary` mapping takes precedence over `/{taskId}`. The service's class-level read-only transaction checks the employee, defaults `asOf` from an injected `Clock` (the Spring `@Autowired` two-argument constructor uses the system UTC clock; the three-argument constructor serves unit tests), rejects dates outside years 0001–9999, and calls one conditional JPQL aggregate, `OnboardingTaskRepository.deadlineCounts`, returned through the `OnboardingDeadlineCounts` repository projection (total, completed, and open tasks that are undated, due before `asOf`, or due from `asOf` through `asOf + 7` days inclusive). The `OnboardingDeadlineSummaryResponse` DTO derives `open` and `later` from primitive counts and has no project dependencies; the entity is unchanged. Existing HR-only route security, task locks, transactions, schema and dependencies are unchanged. Counts are computed per read and are not snapshot-isolated from concurrent task mutations. React's OnboardingDeadlineSummary component reuses DocumentExpirySummary's local-date helper, owns its loading/error/retry state, aborts superseded reads, and reloads when OnboardingTasks' dedicated summary key changes after a successful add/edit/complete/reopen/remove or **Refresh checklist**; search, filters and paging do not trigger it.

## December 20 — Department headcount
EmployeeController exposes `GET /api/v1/employees/departments` and delegates to EmployeeService. The literal `/departments` mapping takes precedence over `/{id}`. Within the service's class-level read-only transaction, `departmentHeadcounts()` calls one grouped JPQL aggregate, `EmployeeRepository.departmentHeadcounts`, returned through the `DepartmentHeadcount` repository projection (department, total and conditional ACTIVE/ON_LEAVE/INACTIVE sums), ordered by `lower(department)` then the stored name. Grouping uses the stored department value, the same rule as `countDepartments`, so the row count equals the directory's Departments card. The service maps projection rows to the `DepartmentHeadcountResponse` DTO record, which has no project dependencies; the entity, schema, dependencies, locks and HR-only route security are unchanged. Counts are computed per read and are not snapshot-isolated from concurrent employee changes. The response is unpaged (one row per distinct department) and needs review if department names grow into the thousands. React's DepartmentHeadcounts component calls `getDepartmentHeadcounts` from the employees API module, owns loading/error/retry state, aborts superseded reads and reloads when App's directory reload key changes (employee added, **Retry directory**); it is rendered only in the directory view, so returning from a profile remounts it. Directory filters and paging do not trigger it.

## December 19 — Validate initial account passwords
ADMIN account creation now uses the same replacement-password policy as recovery and password change: nonblank, at least 15 Unicode code points and at most 72 UTF-8 bytes. Invalid drafts retain login, role and password for correction, clear stale success feedback and make no HTTP request. Valid attempts preserve the exact password; success and server failure still clear it. The screen now points to the implemented account-management and self-service lifecycle controls.

Server validation, ADMIN/CSRF authorization, least-privilege defaults, duplicate-login handling and atomic ACCOUNT_CREATED auditing remain authoritative. Tests cover invalid drafts, corrected Unicode creation/login, no account or event after server rejection, role boundaries, duplicate recovery and secret cleanup. No backend production, dependency, schema, lock or permission changes. Exact coverage/build/test and responsive real-backend E2E results belong in the PR; MFA/SSO and production readiness remain roadmap work.

## December 22 — Upcoming leave
UpcomingLeaveController in the leave feature exposes `GET /api/v1/employees/leave-requests/upcoming` and delegates to LeaveRequestService; it is separate from LeaveRequestController because that controller's routes are scoped to one employee. Within the service's class-level read-only transaction, `upcoming` validates the page and reference date before querying, defaults `asOf` from an injected `Clock` (system UTC in the Spring `@Autowired` constructor), and calls `LeaveRequestRepository.overlapping`. That paged JPQL query joins the employee, matches PENDING requests overlapping `asOf` through `asOf + 14` days inclusive, orders by start date then request ID, and returns the `UpcomingLeave` repository projection, so entities are not loaded per row. The service maps rows to the `UpcomingLeaveResponse` DTO, including inclusive calendar days and whether the leave has started. Email and job title are not returned. The existing HR-only `/api/v1/employees/**` rule applies; entities, schema, dependencies, leave mutations and employee-row locks are unchanged.

Pages are computed per read and are not snapshot-isolated from concurrent leave changes. The query scans by status and date without a dedicated index and needs an index review with the future versioned migrations before large-scale use. React's UpcomingLeave component calls `getUpcomingLeave` from the employees API module with the viewer's local date, owns page/loading/error/retry state, aborts superseded reads, returns from an emptied last page and reloads with App's directory reload key. It is rendered only in the directory view; App opens the selected profile through the same function as the directory rows.

## December 23 — Expiring documents
ExpiringDocumentController in the document feature exposes `GET /api/v1/employees/documents/expiring` and delegates to EmployeeDocumentService; it is separate from EmployeeDocumentController because that controller's routes are scoped to one employee. Within the service's class-level read-only transaction, `expiring` validates the page and reference date before querying, defaults `asOf` from the injected `Clock`, reuses the 30-day window of the per-employee expiry status, and calls `EmployeeDocumentRepository.expiringBy`. That paged JPQL query joins the employee, matches records expiring on or before `asOf + 30` days whose employee is not INACTIVE, orders by expiry date then document ID, and returns the `ExpiringDocument` repository projection, so entities are not loaded per row. Undated records never match. The service maps rows to the `ExpiringDocumentResponse` DTO and marks those before `asOf` as expired. Page and reference-date validation are now private helpers shared with the register page and expiry status; their messages are unchanged. Email and job title are not returned. The existing HR-only `/api/v1/employees/**` rule applies; entities, schema, dependencies and document mutations are unchanged.

Pages are computed per read and are not snapshot-isolated from concurrent document changes. The query scans by expiry date without a dedicated index and needs an index review with the future versioned migrations before large-scale use. React's ExpiringDocuments component calls `getExpiringDocuments` from the employees API module with the viewer's local date, owns page/loading/error/retry state, aborts superseded reads, returns from an emptied last page and reloads with App's directory reload key. It is rendered only in the directory view; App opens the selected profile through the same function as the directory rows.

## December 24 — Onboarding tasks due
DueOnboardingTaskController in the onboarding feature exposes `GET /api/v1/employees/onboarding-tasks/due` and delegates to OnboardingTaskService; it is separate from OnboardingTaskController because that controller's routes are scoped to one employee. Within the service's class-level read-only transaction, `due` validates the page and reference date before querying, defaults `asOf` from the injected `Clock`, reuses the 7-day window of the per-employee deadline summary, and calls `OnboardingTaskRepository.openDueBy`. That paged JPQL query joins the employee, matches tasks that are not completed and due on or before `asOf + 7` days whose employee is not INACTIVE, orders by due date then task ID, and returns the `DueOnboardingTask` repository projection, so entities are not loaded per row. Undated tasks never match. The service maps rows to the `DueOnboardingTaskResponse` DTO and marks those before `asOf` as overdue. Page and reference-date validation are now private helpers shared with the checklist page and deadline summary; their messages are unchanged. Email and job title are not returned. The existing HR-only `/api/v1/employees/**` rule applies; entities, schema, dependencies, task mutations and task-row locks are unchanged.

Pages are computed per read and are not snapshot-isolated from concurrent task changes. The query scans by completion and due date without a dedicated index and needs an index review with the future versioned migrations before large-scale use. React's DueOnboardingTasks component calls `getDueOnboardingTasks` from the employees API module with the viewer's local date, owns page/loading/error/retry state, aborts superseded reads, returns from an emptied last page and reloads with App's directory reload key. It is rendered only in the directory view; App opens the selected profile through the same function as the directory rows.

## December 29 — Directory department filter
The existing `GET /api/v1/employees/directory` accepts an optional `department`. EmployeeController passes it to EmployeeService, which strips it, rejects more than 100 characters (the column length) before querying, and adds one equality predicate to the existing directory Specification. The comparison uses the stored name, the same rule `EmployeeRepository.departmentHeadcounts` groups by, so an unfiltered department listing has as many matches as that row's total when no employee changes between the two reads. Capitalization sensitivity follows the database collation for both. A blank value adds no predicate, so existing callers are unaffected. Entities, schema, dependencies, locks, transactions and HR-only route security are unchanged; the predicate has no dedicated index and needs review with the future versioned migrations. In React, App owns the applied department in DirectoryFilters; DepartmentHeadcounts only reports the selected name through `onSelect`, and applying a department does not reload the headcount. App moves focus to the directory heading when a department is applied or removed, and the sidebar opts out of browser scroll anchoring because its bottom note would otherwise drag that heading out of view as rows load.

## December 30 — Directory export
EmployeeController exposes `GET /api/v1/employees/directory/export` and delegates to EmployeeService; the literal path does not overlap `/{id}`. Within the service's class-level read-only transaction, `exportDirectory` uses the same Specification and allowlisted ordering as `directory` (now shared through the private `matching` helper, with unchanged validation messages), so an export and the directory apply identical rules. It reads one page of at most 5,000 employees and rejects the request when more match, because a truncated file would look complete. The package-private `EmployeeDirectoryCsv` formatter in the service package turns entities into CSV text, quotes every cell and neutralizes spreadsheet formulas; the controller only adds the content type and attachment header. No CSV dependency was added. Entities, schema, locks and HR-only route security are unchanged. The file is built in memory, which the limit bounds; streaming needs review before raising it. The export is computed per request and is not snapshot-isolated from the directory page on screen. Exports are not audited: SecurityEvent covers identity events, and data-access auditing needs its own design.

In React, `lib/api.ts` shares one private request function between `api` (JSON) and `apiFile` (file contents), so session expiry, CSRF and problem details behave the same. DirectoryExport receives App's applied DirectoryFilters, owns pending/error/success state, and aborts a running export when the filters change or the directory is left, so a file is never saved after sign-out.
