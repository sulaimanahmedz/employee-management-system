# Repository working preferences

- Follow docs/branching-strategy.md (December 13, 2026). Create each feature on feature/v<release>-<short-name> from the current monthly release/v<MAJOR>.<MINOR>.0 branch. Never commit, push or merge to main; only the repository owner merges the monthly release branch into main.
- After each feature is implemented, build/compile frontend and backend, run available tests and temporary application integration checks in the same task. Downloads required for validation are authorized; do not upgrade dependencies incidentally.
- Open feature PRs against the current release branch and merge them only after successful validation against that branch's latest head. At month end, open (but do not merge) the release PR into main and report the branch to the owner. Record commands and validated commit SHAs; preserve concurrent changes and never force-push.
- Keep GitHub Actions manual-only so committing code does not run builds.
- Keep frontend code in frontend/ and the Spring Boot backend in backend/.
- Use synthetic data only. Do not deploy or send external messages.
- These October 24, 2026 preferences replace weekly-only validation and direct-main development.

## Coding and package standards

- Read docs/architecture.md before adding or changing features.
- Organize backend code by feature under com.ems (employee, document, leave, onboarding, employmenthistory), then by controller, service, repository, entity and dto. Add a new feature package when a responsibility is distinct; do not put unrelated classes in employee or create empty layers.
- Controllers handle HTTP validation/mapping and delegate to services. Services own business rules and transaction boundaries. Spring Data repositories provide data access; do not add redundant DAO wrappers.
- Entities accept domain values and must not depend on request/response DTOs, controllers, services or repositories. DTOs must not depend on services/controllers/repositories. Keep repositories independent of HTTP and service layers.
- Use constructor injection, explicit project imports and small focused classes. Put request DTOs in dto, not nested inside controllers. Preserve API contracts, entity/table names and transaction/locking behavior during refactors.
- Cross-feature business operations go through services; shared entity references/repositories remain permitted for employee ownership checks. Employment history writes must join the employee transaction.
- Group integration tests under the owning feature. Keep the architecture checks passing; extend them deliberately when adding a layer, never weaken them merely to pass a change.
- Include package/layer compliance in every PR review and validation record. Keep documentation consistent with the implemented structure.

## Testing and enterprise readiness
- Every feature requires focused unit and integration tests for backend and frontend behavior, plus Playwright E2E tests against the real frontend/backend with an isolated synthetic database.
- Require measured 100% line and branch coverage for new/changed production code and report full-project coverage. Close inherited gaps toward 100%; do not confuse a feature-only result with full-project coverage.
- Never weaken coverage gates, exclude production paths or use trivial tests to inflate coverage. Leave failed gates unmerged with exact report paths and gaps in the PR.
- Record Playwright browser/commands/results and stop temporary test servers. Mocked HTTP component tests supplement, but never replace, real E2E.
- Enterprise readiness requires authentication, role-based access, versioned migrations, auditability, security, concurrency, observability and backup/recovery validation. Do not claim enterprise readiness until implemented and verified.

## Test suite organization
- Backend: feature/unit for isolated domain/service tests, feature/api for HTTP contract integration tests, feature/integration for service/persistence collaboration tests. Keep architecture checks separate.
- Frontend: tests/unit/<feature> and tests/integration/<feature>, separate from production sources.
- Playwright: e2e/<feature> with named business suites and shared synthetic-data helpers in e2e/support. Keep per-test setup/cleanup isolated.
- Report distinct E2E scenarios separately from browser/viewport executions. Responsive checks include 320px phones through desktop; never claim universal device compatibility from emulation alone.

## Completion-first delivery (November 17, 2026)
- Resolve unfinished in-scope work before selecting another feature. Daily implementation increments are not completed product features.
- Call a feature complete only after its usable flow, permission/error cases, documentation, tests, coverage and real-backend E2E pass together and its PR is merged.
- Fix failures in the same task where possible. Never conceal remaining failures or bypass a gate to claim there are no blockers.
