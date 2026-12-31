# Changelog

Versions follow [Semantic Versioning](https://semver.org/) and the [branching and versioning strategy](docs/branching-strategy.md). Each section covers one release. Per-feature validation records are in the linked pull requests.

## 0.2.0 - 2026-12-31

December 2026 monthly release. `main` receives it when the repository owner merges the release PR. The REST API, roles and database schema remain compatible with 0.1.0; no dependencies were added or upgraded.

### Added

- Pending leave totals by type in each employee profile ([#45](https://github.com/sulaimanahmedz/employee-management-system/pull/45)).
- Document expiry status in each profile's document register ([#47](https://github.com/sulaimanahmedz/employee-management-system/pull/47)).
- Onboarding deadline counts in each profile's checklist ([#49](https://github.com/sulaimanahmedz/employee-management-system/pull/49)).
- Department headcount in the employee directory ([#51](https://github.com/sulaimanahmedz/employee-management-system/pull/51)).
- Upcoming leave across the organization ([#53](https://github.com/sulaimanahmedz/employee-management-system/pull/53)).
- Expired and soon-to-expire documents across the organization ([#54](https://github.com/sulaimanahmedz/employee-management-system/pull/54)).
- Overdue and soon-due onboarding tasks across the organization ([#55](https://github.com/sulaimanahmedz/employee-management-system/pull/55)).
- Department filter in the employee directory ([#56](https://github.com/sulaimanahmedz/employee-management-system/pull/56)).
- CSV export of the filtered employee directory ([#57](https://github.com/sulaimanahmedz/employee-management-system/pull/57)).

### Changed

- Issuing a recovery token requires confirmation of the loaded account ([#44](https://github.com/sulaimanahmedz/employee-management-system/pull/44); also merged to `main` in [#43](https://github.com/sulaimanahmedz/employee-management-system/pull/43)).
- Initial account passwords are checked before submission ([#52](https://github.com/sulaimanahmedz/employee-management-system/pull/52), which completes [#50](https://github.com/sulaimanahmedz/employee-management-system/pull/50)).
- Monthly release branches adopted; Playwright and the presentation launcher read the backend version from `backend/pom.xml` ([#42](https://github.com/sulaimanahmedz/employee-management-system/pull/42)).

### Already on main

These were merged to `main` during December, after 0.1.0, and are part of this version:

- Employee scope IDs are validated before confirmation ([#41](https://github.com/sulaimanahmedz/employee-management-system/pull/41)).
- Recovery passwords are checked before a reset token is submitted ([#46](https://github.com/sulaimanahmedz/employee-management-system/pull/46)).
- Self-service password changes are checked before submission ([#48](https://github.com/sulaimanahmedz/employee-management-system/pull/48)).

### Known limitations

- MFA/SSO, versioned migrations and production operational readiness remain [roadmap](docs/roadmap.md) work. This release is not enterprise-ready.
- Directory exports are not recorded in the security event log.

## 0.1.0

Starting point of versioning: the state of `main` up to [#40](https://github.com/sulaimanahmedz/employee-management-system/pull/40).
