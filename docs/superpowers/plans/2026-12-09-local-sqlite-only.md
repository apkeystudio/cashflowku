# Local SQLite Only Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Remove application dependency on backend authentication/API and restore SQLite as the local source of truth while routing users directly from walkthrough to home.

**Architecture:** Keep the existing `DatabaseService` interface consumed by hooks and screens, but replace its HTTP implementation with an `expo-sqlite` implementation. Simplify the navigation entry and settings UI without broad screen rewrites.

**Tech Stack:** Expo SDK 58, React Native, TypeScript, `expo-sqlite`, React Native Testing Library/Jest if available, ESLint.

**Spec:** `docs/superpowers/specs/local-sqlite-only.md`

## Global Constraints

- SQLite is the source of truth; `AsyncStorage` is only for the walkthrough flag.
- Do not add a database dependency; use the existing `expo-sqlite` package.
- Preserve public methods/types consumed by `database/hooks.ts` and screens.
- Preserve local SQLite backup/import.
- Do not delete backend PHP files in this change.

## Review Focus

- Fresh install with no walkthrough flag routes to onboarding, then home after completion.
- Existing completed walkthrough never routes to login or performs network calls.
- Database initialization is idempotent and survives app restart.
- Empty tables and missing optional values return safe defaults rather than crashing screens.
- Backup/import remains local-only and no settings copy promises cloud behavior.

---

### Task 1: Add testable local routing decision

**Files:**
- Create: `utils/routing.ts`
- Create: `utils/routing.test.ts`
- Modify: `app/index.tsx`
- Modify: `app/onboarding.tsx`

**Interfaces:**
- Produces `getInitialRoute(completed: string | null): '/onboarding' | '/home'`.

- [ ] Write a failing test for null/other values returning `/onboarding` and `'true'` returning `/home`.
- [ ] Run the focused test and confirm it fails because the helper is absent.
- [ ] Implement the pure helper and update both route callers to remove auth-token reads and login redirects.
- [ ] Update onboarding completion to route to `/home`.
- [ ] Run the focused test and lint the changed files.

### Task 2: Replace API service with SQLite schema and core operations

**Files:**
- Modify: `database/service.ts`
- Modify: `database/provider.tsx`
- Create: `database/service.test.ts`

**Interfaces:**
- Preserve exported entity types and every method currently called by `database/hooks.ts`.
- `db.open()` opens `cashflowku.db`, creates/migrates tables, and is idempotent.

- [ ] Add failing tests for schema initialization, category/transaction CRUD, and monthly summary using an in-memory/test SQLite adapter or mocked `expo-sqlite` boundary.
- [ ] Run focused tests and confirm the new behavior fails.
- [ ] Implement a small SQLite adapter and schema migration for categories, transactions, savings, savings transactions, financing, investments, shopping lists/items, and budgets.
- [ ] Implement the existing service methods with parameterized SQL and preserve result shapes expected by hooks/screens.
- [ ] Remove API base URL, fetch helpers, auth token persistence, register/login/logout, and sync methods.
- [ ] Update provider messages/comments from API to SQLite.
- [ ] Run focused tests and lint/typecheck.

### Task 3: Remove auth/cloud UI and unused client dependencies

**Files:**
- Modify: `app/pengaturan.tsx`
- Delete: `app/login.tsx`
- Modify: `app/_layout.tsx` if the route is explicitly registered
- Modify: `package.json`
- Modify: `package-lock.json`

**Interfaces:**
- Settings retains local reminder, backup, import, privacy, terms, and version actions.

- [ ] Add/update tests or static assertions that settings contains no auth/cloud controls and no `getAuthToken`, `db.login`, `db.logout`, or `db.syncDatabase` references.
- [ ] Remove auth modal/state/handlers, cloud sync controls, auth icons, and cloud-only privacy/terms copy from settings.
- [ ] Remove the obsolete login screen and any explicit route registration.
- [ ] Remove `@react-native-async-storage/async-storage` only if no non-walkthrough consumer remains; otherwise keep it for onboarding.
- [ ] Reinstall/normalize dependencies with the project package manager and inspect lockfile diff.
- [ ] Run lint/typecheck and focused tests.

### Task 4: Review, verify, and document local-only behavior

**Files:**
- Modify: `WALKTHROUGH_FEATURE.md` if it mentions login/cloud behavior
- Modify: `README.md` only where backend setup is presented as required

- [ ] Update docs to describe walkthrough → home and SQLite-only storage.
- [ ] Run the complete available test suite, lint, TypeScript validation, and `expo-doctor`.
- [ ] Review diff for unrelated changes, network URLs, auth-token strings, and backend calls in app/database code.
- [ ] Perform manual smoke test on Android: fresh walkthrough, create transaction, restart, verify persistence offline.
