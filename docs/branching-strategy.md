# Branching and versioning strategy

Adopted December 13, 2026. This replaces the earlier rule of merging each feature PR straight into `main`.

## Semantic versions

Versions use `MAJOR.MINOR.PATCH` ([SemVer 2.0.0](https://semver.org/)):

- **MAJOR**: incompatible REST API, schema or permission changes that existing callers or data would break on.
- **MINOR**: one per calendar month. It covers all of that month's backward-compatible features.
- **PATCH**: a fix released to `main` between monthly releases (hotfix).

The starting point is `0.1.0`, the state of `main` up to PR #40. The project stays on `0.x` until the enterprise-readiness requirements in AGENTS.md are met. The December 2026 release is `0.2.0`, January 2027 is `0.3.0`, and so on.

## Branches

| Branch | Example | Created from | Merges into | Who merges |
|---|---|---|---|---|
| `main` | `main` | n/a | n/a | n/a |
| Monthly release | `release/v0.2.0` | latest `main`, at the first run of the month | `main`, at month end | **Repository owner only** |
| Feature | `feature/v0.2.0-emp-export` | the current month's release branch | that release branch | Daily run, after every gate passes |
| Hotfix | `hotfix/v0.2.1-login-fix` | `main` | `main` (owner), then back into the open release branch | Repository owner |

Feature branch names are `feature/v<release version>-<short-name>`. The short name has 1–3 lowercase hyphenated words, at most 20 characters (`emp-export`, `leave-balance`). The version in the name is the monthly release the feature ships in.

## Monthly cycle

1. **First run of the month:** if `release/v<next version>` does not exist, create it from latest `main`. Bump the version in `backend/pom.xml` (`<version>X.Y.0-SNAPSHOT</version>`) and in `frontend/package.json` and `frontend/package-lock.json` (`X.Y.0`). Commit that bump as the branch's first commit and push it.
2. **Each daily run:** branch `feature/vX.Y.0-<short-name>` from the latest release branch and implement and validate it as AGENTS.md requires. Then open a PR **with the release branch as its base**, never `main`. Merge it only if every gate passed against the latest release branch. Merge with a merge commit; never squash or rebase and never force-push.
3. **Keep the release branch current:** if `main` moves (for example after a hotfix), merge `main` into the release branch. Re-run validation before the next feature merge.
4. **Last day of the month:** do not start a new feature. Run full validation on the release branch head. Then:
   - Change the version to `X.Y.0` (drop `-SNAPSHOT`) in `backend/pom.xml`.
   - Add a dated `CHANGELOG.md` section listing the month's merged feature PRs.
   - Open a PR from `release/vX.Y.0` into `main`, but **do not merge it**.
   - Send the owner the release branch name, PR link, validated SHA, feature list and test/coverage results.
5. **Owner:** reviews the release PR, merges it into `main` and tags the merge commit `vX.Y.0`. The next month starts at step 1 with `X.(Y+1).0`.

The routine must never merge into `main`, push directly to `main` or `release/*` without a PR, or delete release branches.

## Unfinished work

The completion-first rule still applies. Before starting a feature, check open PRs and unmerged `feature/*` branches based on the current release branch, and finish them first. At month end, an unmerged feature branch is renamed into the next month's version (`feature/v0.3.0-<short-name>`) and rebuilt from the new release branch. It is not merged into the month's release unvalidated.
