# WorkPulse (RWM) — Codebase Audit Report

**Date:** 2026-12-11 · **Scope:** Full repository at `C:\Users\singh\Downloads\rwm` · **Mode:** Read-only audit. No application code changed. Two new files were added: this report and `.claude/launch.json`, which the preview tool needs to start the dev server.

**Evidence labels used in this report:**
- **[SRC]** Confirmed by reading the source code.
- **[RUN]** Confirmed in the running app (Vite dev server on 127.0.0.1:5179, in-app browser).
- **[TEST]** Confirmed by the project's own test suite.
- **[INF]** Inference: reasoned from the code but not exercised.

---

## A. Executive summary

WorkPulse is a **single-page React app that runs entirely in the browser**. The whole database is one JSON document in `localStorage` (`workpulse_commercial_db_v2`), managed by a client-side class, `WorkPulseEngine` (`src/lib/backend/workpulseStore.ts`). That one document holds every organisation, account, password hash, rate card and audit entry. Changes reach other tabs through `BroadcastChannel` and `storage` events. **Supabase is not used for any application data.** When credentials are set, the app only calls `supabase.auth.signInWithPassword / signUp / signOut`, and then still logs in against the local engine (`src/context/AuthContext.tsx:64-75`). The SQL migrations are not connected to the code anywhere.

**Backend status, using the brief's classification: (1) entirely local and demonstration-based.** Option (3), auth only, exists in name, but it is non-functional: a Supabase-authenticated user must also exist in the local store, and no profile or tenant is ever read from Postgres.

**Maturity:** a polished, well-structured **functional prototype / demo**. The domain logic is unusually complete for a prototype: intake → project conversion, capacity maths, scenarios, a timer, a timesheet state machine, finance formulas and cohort reporting. TypeScript compiles cleanly, the production build succeeds and the 8 tests pass. However:

- **Every security property the brief lists (tenant isolation, RBAC, immutable audit log, approval locking, client isolation) runs only as JavaScript inside the user's own browser.** Any user can bypass all of them by editing `localStorage`. I demonstrated this at runtime: a Worker became Org Owner and opened Admin **[RUN]**.
- The UI has a **persona switcher** that signs in as any member of **any organisation** with no password (`Layout.tsx:361-385`). The login page has one-click persona buttons that do the same.
- The Supabase schema is **incomplete and, if deployed, insecure**. Its most serious flaw: users can change their own `org_id`, which gives cross-tenant takeover (see H-C3).
- Several project documents overstate the work. For example, `docs/FINAL_REPORT.md` names a trigger `prevent_approved_time_entry_mutation` and tables `organization_members` / `scenario_allocations`, none of which exist. It also calls the audit log "immutable", which it is not.

**Does it match the brief?** Mostly yes as a **user experience** (all six stages, seven roles, the screens and the workflows exist and share one data store). It does **not** match on **backend, security, multi-device behaviour or production readiness**.

---

## B. Repository overview

- **Not a git repository** (`git status` → "not a git repository"), so there is no history to review.
- `release/WorkPulse-Code/` is a byte-identical copy of `src/`, `supabase/` and `tests/` (`diff -rq` shows no differences). `release/*.zip` are packaged copies. `dist/` is a committed build output.
- `DEMO_CREDENTIALS.txt`, `README.md` and `Start-WorkPulse.bat` publish the shared demo password and invite tokens. These are demo values only. **No real secrets were found:** there is no `.env`, only `.env.example`, which contains placeholders.

| Area | Files | Lines |
|---|---|---|
| Data engine | `src/lib/backend/workpulseStore.ts` (1,928), `seedData.ts` (951) | 2,879 |
| Domain logic | `src/lib/domain/{capacity 421, financials 186, permissions 246, reporting 187, timesheets 38}.ts` | 1,078 |
| Pages | 18 files in `src/pages/` (largest: `ProjectWorkspace` 1,126, `CapacityPlanner` 1,131) | ~6,200 |
| Components | `Layout` 411, `PageGuide` 663, `VisualPrimitives` 385, `StatusPrimitives`, `ui/*` (shadcn-style) | ~1,700 |
| SQL | `migrations/001_schema.sql` (91), `002_workpulse_commercial_platform.sql` (627), `seed.sql`, `seed_commercial.sql` | 781 |
| Tests | `tests/workpulse.test.ts` (466), run by `scripts/run-tests.mjs` (esbuild bundle + `node --test`) | 466 |

**Installed versions** (`npm ls`): react 18.3.1, react-router-dom 6.30.6, @tanstack/react-query 5.108.4, recharts 2.15.4, @supabase/supabase-js 2.120.0, zod 3.25.76, react-hook-form 7.92, radix dialog/label/slot, sonner, date-fns 3.6, lucide-react, tailwind 3.4.19, vite 5.4.21, typescript 5.9.3.

**Other stack observations:**
- `zod`, `react-hook-form` and `@hookform/resolvers` are installed. Forms mostly use hand-written validation inside the engine.
- No ESLint or Prettier is configured, and there is no lint script.
- There is no deployment configuration (no Dockerfile, Vercel/Netlify config or CI).
- Fonts load from Google Fonts (`index.html`). This is the only third-party network call.

---

## C. Actual system architecture

```mermaid
flowchart LR
  subgraph Browser["Browser tab (each tab has its own copy)"]
    UI["React pages / Layout\n(route guards = UI only)"] --> RQ["TanStack Query\nkey: workspace-data"]
    RQ --> ENG["WorkPulseEngine singleton\nworkpulseStore.ts\n(RBAC + tenant checks in JS)"]
    UI -->|mutations call engine directly| ENG
    ENG <--> LS[("localStorage\nworkpulse_commercial_db_v2\nALL orgs, accounts, hashes, audit")]
    ENG <--> BC["BroadcastChannel + storage event\n(cross-tab reload)"]
    AUTH["AuthContext"] --> ENG
    AUTH -. optional .-> SBA["supabase.auth only\n(signIn/signUp/signOut)"]
  end
  SBA -. network .-> SB[("Supabase Auth")]
  PG[("Postgres schema\n001 + 002 migrations\n(NOT used by app)")]
  RT["Realtime channel in useWorkspaceData\n(subscribed only in supabase mode;\nonly invalidates local cache)"] -.-> PG
```

- **Frontend:** React Router v6, with lazy-loaded pages (`App.tsx`). All authenticated routes sit behind a single `ProtectedRoute` that checks only that a member exists. No route passes `requiredPermission`. Some pages check permissions themselves (Admin, Finance, ProjectWorkspace); others do not (see F).
- **State:** `useWorkspaceData()` runs `workpulseEngine.getWorkspaceData(member)`, which returns a role-filtered snapshot. Pages call engine mutation methods **synchronously** and directly. React Query is invalidated by engine events.
- **Business logic:** pure functions in `lib/domain/*`, plus engine methods. This is clean and testable.
- **Auth:**
  - Local mode: email + DJB2-style hash (`seedData.ts:7-13`). The session is a bare member id in `localStorage` (`workpulse_session_member_id_v2`).
  - Supabase mode: authenticates with Supabase, then *also* requires a matching local account. The Supabase session is never mapped to a profile.
- **Sync:** Every mutation serialises and overwrites the **entire** database (`persist()`, `workpulseStore.ts:139-149`). Other tabs reload it when they receive the broadcast. The last write wins; there is no merge.
- **Source of truth for every entity:** browser `localStorage`, one per browser profile. Two browsers or devices never share data.

**Per-module data flow (the same for all modules):**

| Question | Answer |
|---|---|
| Where are records created? | An engine method |
| Where are they stored? | The `localStorage` JSON |
| Where are they read from? | The `getWorkspaceData` snapshot |
| How are updates synchronised? | Same-browser tabs only |
| How are records deleted? | By filtering the array |
| How are permissions enforced? | JS asserts in the engine |
| What happens offline? | Works fully. There is no remote side. |
| Can local and remote diverge? | Yes, totally. In Supabase mode, sign-ups create an org in Postgres **and** a different one locally (`AuthContext.tsx:78-95`). |

---

## D. Application module inventory

| Route | Page | Purpose | Status |
|---|---|---|---|
| `/login` | `Login.tsx` | Email login plus 7 one-click persona buttons. The "WorkPulse Flow" counters shown before login are **hardcoded** (`Login.tsx:91-94`: 6 active, 3 over, 42% margin). | Works [RUN]; flow numbers are demo values |
| `/signup` | `Signup.tsx` | Creates a new org and makes the user its owner | Implemented, untested at runtime |
| `/invite`, `/invite/:token` | `AcceptInvite.tsx` | Token inspection and acceptance | Implemented [TEST] |
| `/forgot-password` | `ForgotPassword.tsx` | Shows a message only; no email is sent (`workpulseStore.ts:499-506`) | UI only |
| `/` | `Overview.tsx` | Flow, gauges, workload chart, health donut, Needs Attention. Redirects workers to My Work and guests to the portal. | Works [RUN]; one gauge is synthetic for non-finance roles (`Overview.tsx:246`: `100 - submitted*20`) |
| `/portfolio` | `Portfolio.tsx` | Intake funnel, clients, portfolios, conversion | Implemented; **no route guard** (Worker opened it by URL and saw the $214k pipeline [RUN]) |
| `/projects` | `Projects.tsx` | Cards / Board / Timeline / List, saved views | Works [RUN]; Client Guest opened it by URL and saw billing model / "No PM" [RUN] |
| `/projects/:id` | `ProjectWorkspace.tsx` | 6 tabs: delivery, schedule, team, time, budget, activity/risks/client updates | Implemented, partly untested |
| `/capacity` | `CapacityPlanner.tsx` | Weekly grid, allocations, unstaffed demand, conflicts, scenarios | Implemented [TEST], UI not exercised |
| `/my-work` | `MyWork.tsx` | Timer, weekly timesheet card, assigned items | Works [RUN] (timer start, reload, stop) |
| `/timesheets` | `Timesheets.tsx` | My time, review queue, return / approve / reopen, corrections | Implemented [TEST] |
| `/finance` | `Finance.tsx` | Margins, rate cards, CSV | Implemented; self-guarded by `finance.view` |
| `/reports` | `Reports.tsx` | Cohorts, utilisation, milestones, CSV | Implemented [TEST for domain] |
| `/inbox` | `Inbox.tsx` | In-app notifications | Implemented |
| `/client-portal` | `ClientPortal.tsx` | Published milestones, updates, approved billable hours | Implemented [TEST] |
| `/admin` | `Admin.tsx` | Members, invites, workspaces/teams, settings/holidays, audit, diagnostics, reset, "fail next save" harness | Implemented; diagnostics label "Supabase Cloud: Connected" means only that it is *configured* (`Admin.tsx:532`) |
| `/profile`, `/privacy` | | Self profile and time off; privacy commitments | Implemented / static |
| (all pages) | `PageGuide.tsx` | "? Guide" modal and per-route banner (663 lines of static copy) | Present; content is static and repeats some doc overstatements |

---

## E. Database and data model

### E1. Model actually used (TypeScript, `src/types/index.ts`, in localStorage)

These collections are held in the single `WorkPulseDatabase` document:

`accounts`, `organizations`, `workspaces`, `teams`, `members`, `invitations`, `holidays`, `time_off`, `clients`, `portfolios`, `templates`, `intake_requests`, `projects`, `phases`, `milestones`, `work_items` (with embedded `subtasks`, `comments` and `activity`), `risks_issues`, `status_updates`, `allocations`, `scenarios` (with embedded allocation copies), `billable_codes`, `active_timers`, `time_entries` (with embedded `revisions`), `timesheets`, `rate_cards`, `notifications`, `saved_views`, `audit_logs`.

This model has **no constraints**:
- no foreign keys
- no uniqueness rules (except `email`, and the timer-per-user rule, both checked in code)
- `version` fields exist, but most callers don't pass `expectedVersion`

### E2. Supabase schema (unused)

```mermaid
erDiagram
  organizations ||--o{ workspaces : has
  organizations ||--o{ profiles : "org_id (user-editable!)"
  organizations ||--o{ clients : has
  organizations ||--o{ invitations : has
  workspaces ||--o{ portfolios : has
  organizations ||--o{ projects : has
  clients ||--o{ projects : "client_id"
  portfolios ||--o{ projects : groups
  projects ||--o{ project_phases : has
  projects ||--o{ milestones : has
  milestones ||--o| milestones : depends_on
  projects ||--o{ tasks : "work items (legacy table)"
  profiles ||--o{ tasks : "owner_id NOT NULL"
  projects ||--o{ capacity_allocations : books
  profiles ||--o{ capacity_allocations : user_id
  organizations ||--o{ capacity_scenarios : "allocations as jsonb"
  profiles ||--o{ timesheets : "unique(org,user,week)"
  timesheets ||--o{ time_entries : timesheet_id
  profiles ||--o| active_timers : "unique user_id"
  organizations ||--o{ rate_cards : has
  organizations ||--o{ audit_logs : has
  intake_requests }o--|| projects : converted_project_id
```

**Gaps in the schema:**
- **RLS is enabled but no policy exists** on `clients`, `holidays`, `time_off`, `portfolios`, `project_templates`, `intake_requests`, `project_phases`, `risks_issues`, `billable_codes` and `saved_views`. All access is denied, so these features cannot work.
- `teams`, `profiles`, `tasks` and `time_entries` keep **only the legacy 001 policies**. Those policies are keyed on role `'manager'`, which 002 renames to `project_manager`. Result: nobody can see colleagues' profiles, and project managers cannot see tasks or time.
- `public.accept_invitation()` is **referenced (`002:470,482`) but never defined**. Invited users get a profile with `org_id = NULL` and can never join.
- No policy inserts into `audit_logs`, and no trigger writes to it, so **nothing is ever audited** in Postgres.
- Column names don't match the TypeScript model: `holiday_date` vs `date`, `tasks.owner_id` vs `assignee_id`, `project_status_updates` vs `status_updates`. There are also no `accounts` or `scenario_allocations` tables.
- `002` cannot be re-run: `add constraint profiles_role_check` (line 92) is not guarded.
- `seed_commercial.sql` seeds no users, projects or time. `seed.sql` seeds legacy `manager@demo.test`-style users.
- Some useful pieces are present: indexes on org/week/status, a unique timer per user, a unique timesheet per week, a partial unique index for idempotency, and a `hours` range check.

---

## F. User roles and permissions

The permission map is `ROLE_PERMISSIONS` in `src/lib/domain/permissions.ts:101-165`.

**Where permissions are enforced:**
- **Local mode:** JS asserts in the engine, plus page-level hiding. Both are bypassable by editing `localStorage` [RUN].
- **Supabase mode:** nothing is enforced, because no data path exists.

| Capability | Owner | Admin | Delivery Lead | PM | Worker | Finance | Client |
|---|---|---|---|---|---|---|---|
| Overview / Portfolio nav | ✓ | ✓ | ✓ | ✓ | ✗ (URL works) | Overview only | ✗ |
| Intake create / triage / convert | ✓ | ✓ | ✓ | ✓ | create only | ✗ | ✗ |
| Project edit / publish to client | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ |
| Edit any task | ✓ | ✓ | ✓ | ✓ | own/unassigned* | ✗ | ✗ |
| Capacity edit / scenario manage | ✓ | ✓ | ✓ | ✓ | view | ✗ | ✗ |
| Scenario publish | ✓ | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ |
| Log own time | ✓ | ✓ | ✓ | ✓ | ✓ | ✗ | ✗ |
| Review timesheets | ✓ | ✓ | ✓ | ✓ | ✗ | ✓ | ✗ |
| Reopen timesheets | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ | ✗ |
| Finance view / export | ✓ | ✓ | ✓ | ✗ | ✗ | ✓ | ✗ |
| Edit rates | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ |
| Manage members / invite / org | ✓ | ✓ | ✗ | ✗ | ✗ | ✗ | ✗ |
| Audit view | ✓ | ✓ | ✗ | ✗ | ✗ | ✓ | ✗ |
| Data snapshot | all org | all org | all org | all org, rates zeroed | own time/timesheets | all org | own client, published only |

\* A worker can edit any **unassigned** work item in their team, including assigning it to someone else and setting `client_published` (`workpulseStore.ts:1116-1134`).

**No route guards:** `/portfolio`, `/projects`, `/capacity`, `/my-work`, `/timesheets`, `/reports` and `/inbox` have none. The data snapshot still applies its own filters.

---

## G. Feature verification matrix

| Feature | Status | Location | Evidence / issues |
|---|---|---|---|
| Multi-tenant isolation | **Mock/demo** | `getWorkspaceData`, `assertSameOrg` | All orgs live in one browser store; the persona switcher crosses orgs [SRC]; tampering works [RUN] |
| RBAC | **Partially implemented** (client-side only) | `permissions.ts` | Bypassed by editing `localStorage` [RUN] |
| Invitations (token, expiry, revoke) | Implemented [TEST] | `workpulseStore.ts:379-497` | Token uses `Math.random` (L428); no email delivery |
| Secure authentication | **Mock/demo** | `seedData.ts:7`, `AuthContext.tsx` | 32-bit non-cryptographic hash; session = member id |
| Security audit log | **Partially implemented** | `addAudit` L203 | Mutable array; many mutations aren't logged (bulk updates, risks, allocations, timer, own profile) |
| Role-escalation prevention | **Broken** | `updateMemberAdmin` L623 | Admin can assign or remove Org Owner; owner can be demoted or deactivated by an admin |
| Dashboard flow / KPIs | Implemented, computed [RUN] | `Overview.tsx` | Login-page flow is hardcoded; non-finance gauge is synthetic; margin % uses budget as the denominator |
| Needs Attention queue | Implemented, untested | `Overview.tsx:326` | Click-through not exercised |
| Intake → conversion | Implemented [TEST] | L757-982 | Duplicate conversion blocked; **status isn't checked** (an unapproved "new" request can be converted); triage can set `status: 'converted'` without a project |
| Project views (4) | Implemented [RUN partial] | `Projects.tsx` | Same snapshot, so the views stay consistent |
| Tasks / subtasks / comments / blockers | Implemented, untested | L1051-1202 | Bulk update skips activity and audit and ignores `expectedVersion` |
| Milestone dependencies | Implemented [TEST] | `capacity.ts detectDependencyConflicts` | Detection only; no cycle check |
| Capacity calculations | Implemented [TEST] | `capacity.ts:63-120` | Ignores `org.settings.working_days`; holiday + PTO on the same day are double-subtracted; holidays deduct full hours from part-timers; zero capacity with bookings shows 999% |
| Scenario planning | **Partially implemented** | L1393-1511 | Isolation is real (deep clone). **Publish replaces all live allocations with the scenario's clone.** Any live change made after the scenario was created (including new projects' allocations) is silently lost. No staleness check. Deleting a scenario allocation / changing a date doesn't require draft status. |
| Timer: start / pause / resume / stop | **Verified working** [RUN] | L1515-1609 | Survives reload, header stays in sync. Stop saves at least 60 s (≈10 s run saved as 60 s [RUN]). `entry_date` uses the **UTC** date of start (L1584). No overnight split. |
| Timer across tabs / devices | Tabs: implemented [INF]; devices: **Missing** | — | Per-browser storage only |
| Manual time entry | Implemented [TEST] | L1611 | Start fixed at `09:00Z`; ≤24 h per entry, but no per-day total cap; no overlap check |
| Weekly timesheets | Implemented [TEST] | L1782-1860 | **No self-approval guard.** Entries added *after* submit (allowed; only `approved` blocks them) get approved without review. |
| Approval lock | **UI/JS only** | `assertTimeEntryEditable` | Bypassable through `localStorage`; DB trigger has gaps (H-C4) |
| Finance formulas | Implemented [TEST] | `financials.ts` | See J; fixed-fee revenue is fully recognised on day 1; rates are applied retroactively; currency hardcoded `$` |
| CSV exports | Implemented | `serializeToCsv` | Quoting is correct; **no formula-injection neutralisation** |
| Reporting cohorts | Implemented [TEST] | `reporting.ts` | Day boundaries are UTC; utilisation counts whole weeks but logged hours by exact dates; 26-week cap |
| Client portal | Implemented [TEST] | `ClientPortal.tsx`, filters | Filters are correct in JS; Guest can browse `/projects` by URL [RUN] |
| Privacy section | Implemented (static) | `Privacy.tsx` | No surveillance code found [SRC] |
| "? Guide" | Implemented (static) | `PageGuide.tsx` | Copy partly overstates the backend |
| Supabase backend | **Missing** (schema only) | `supabase/` | Not wired; would be unsafe if deployed |
| Password recovery | **UI only** | L499 | — |
| Dark theme | **Missing** | — | No `dark:` classes |

---

## H. Security findings

> **Context:** In local mode, the browser *is* the server, so every finding in H-C1 follows from that one architectural fact. The C3–C5 findings apply only if the Supabase schema is deployed.

### Critical

**H-C1 — All authorisation, tenant isolation and approval locking can be bypassed from the browser.**
- *Location:* `workpulseStore.ts:57, 92-149`
- *Evidence:* [RUN] I set the stored role of `wes.eng` to `org_owner`; after a reload, Admin was fully available. Audit logs, approved entries and rates are all in the same editable JSON.
- *Impact:* No guarantees exist for anything in the brief §5.1, §5.8 or §5.11.
- *Fix:* Move the source of truth to Postgres with RLS and server-side RPCs. Treat the local engine as a demo only.

**H-C2 — Passwordless cross-org persona switching ships in the main UI.**
- *Location:* `Layout.tsx:361-385` (lists `listDemoPersonas()` across **all orgs**), `Login.tsx` one-click buttons, `switchSessionMember` L279.
- *Evidence:* [SRC/RUN] The login page signs in as any persona with no password.
- *Impact:* Anyone with the browser can act as any user of any org.
- *Fix:* Gate behind an explicit `VITE_DEMO_MODE` and strip from production builds.

**H-C3 — (Schema) Users can change their own `org_id` and `client_id`, which gives cross-tenant takeover.**
- *Location:* `001_schema.sql:63-64`. Policy `profiles_update_own` with-check covers only `role` and `team_id`.
- *Evidence:* `my_org()` reads `profiles.org_id` (`002:450-452`).
- *Impact:* `update profiles set org_id = '<victim>'` would give full access to another tenant's projects, timesheets and allocations. A client guest could likewise change `client_id`. A user can also edit their own `internal_cost_rate`, `weekly_capacity_hours` and `active`.
- *Fix:* Revoke column-level UPDATE; allow only `full_name` / `timezone` / `job_title`; move membership to an `org_members` table written only by RPCs.

**H-C4 — (Schema) Workers can approve their own time; the approval lock can be bypassed.**
- *Location:* `te_worker_all` (`001:72-74`) is `FOR ALL` on own rows; `timesheets_write` (`002:592-594`) allows the owner any update; the guard trigger (`002:389-401`) fires only when *both* old and new status are `approved`, and there is no DELETE guard.
- *Impact:* A worker can set `approval_status = 'approved'`, set their own timesheet to `approved`, or edit or delete approved entries by changing the status in the same statement.
- *Fix:* Run state transitions only through `SECURITY DEFINER` RPCs that check the reviewer's role and `reviewer ≠ owner`; block UPDATE/DELETE on approved rows regardless of the new value.

**H-C5 — (Schema) Self-signup role escalation through 001.**
- *Location:* `001:86`. If only 001 is applied, `raw_user_meta_data.role = 'manager'` grants manager.
- *Impact:* 002 replaces this function, but the migrations are additive; a partial deployment or rollback would expose it.
- *Fix:* Squash the migrations; never read a role from user metadata.

### High

**H-H1 — Admins can create or demote Org Owners.**
- *Location:* `updateMemberAdmin` L623-646; the Admin role dropdown offers every role (`Admin.tsx:210-212`).
- *Impact:* An admin can promote an account they control to owner, or deactivate the owner.
- *Fix:* Only owners may grant or revoke `org_owner`/`admin`; keep at least one active owner.

**H-H2 — Weak credential storage.**
- *Location:* `hashLocalPassword` (`seedData.ts:7-13`): 32-bit DJB2-xor, no salt.
- *Impact:* The hashes for all orgs sit in `localStorage` and are trivially brute-forced.
- *Fix:* Never store credentials client-side; use Supabase Auth.

**H-H3 — Invitation tokens are predictable.**
- *Location:* `Math.random().toString(36).slice(2,10) + Date.now()` (L428); seeded tokens are static (`DEMO_CREDENTIALS.txt:42`).
- *Fix:* Generate tokens server-side (`gen_random_bytes`, already the default in 002), store only a hash, single use.

**H-H4 — No self-approval guard in the app engine; entries added after submission get approved without review.**
- *Location:* `reviewTimesheet` L1817-1860; `logTimeEntryInternal` L1690.
- *Fix:* Reject `actor.id === ts.user_id`; block new entries while status is `submitted`.

**H-H5 — Scenario publish loses live data.**
- *Location:* L1472
- *Impact:* Allocations created after the draft (for example by intake conversion, L952) are deleted on publish.
- *Fix:* Store scenario *diffs* and apply them with version checks inside one DB transaction.

**H-H6 — Financial data reaches non-finance roles.**
- *Location:* `getWorkspaceData` returns `allocations` with `cost_rate_override` / `bill_rate_override` to workers and PMs (L551); `Portfolio` exposes the pipeline $ to workers by URL [RUN]; Client Guest sees billing model on `/projects` [RUN].
- *Fix:* Redact on the server per role; add route guards.

**H-H7 — Vulnerable dependencies.**
- *Evidence:* `npm audit`: react-router ≤7.18.2 (high: open-redirect / ReDoS advisories), zod <4.6.6 (high: memory exhaustion), esbuild ≤0.24.2 (moderate, dev only).
- *Fix:* Plan upgrades; the fixes are major-version changes, so test first.

### Medium

**H-M1 — The audit log is not immutable.**
- *Detail:* `audit_logs` is a plain array (L215). Several sensitive actions are never written to it: bulk task updates (L1182), live allocation create/update/delete, risk changes, own-profile edits, and time-entry correction/deletion. Corrections are recorded only in the entry's own `revisions` array. Rate-card and member changes are logged.
- *Fix:* Append-only table, no UPDATE/DELETE grants, written by triggers.

**H-M2 — CSV formula injection.**
- *Location:* `serializeToCsv` (`reporting.ts:178-187`). Values beginning with `= + - @` are exported as is.
- *Fix:* Prefix such values with `'`.

**H-M3 — Whole-document last-write-wins across tabs.**
- *Location:* L139. Concurrent saves in two tabs can drop each other's changes; most UI calls omit `expectedVersion`.

**H-M4 — Login page leaks data before sign-in.**
- *Detail:* It shows org metrics (hardcoded, so low real risk) and the list of persona names and emails.

**H-M5 — Admin "Reset Demo Seed Data" resets every organisation.**
- *Location:* `resetDemoData` L176, available to any org admin.
- *Detail:* It reseeds all orgs. The "Fail next save" harness also ships in production code.

**H-M6 — Supabase mode signs up twice and the two accounts diverge.**
- *Location:* `AuthContext.tsx:78-95`. A local account and a remote account are created with no link between them.

### Low / Informational
- **L1** Google Fonts request (privacy: sends the user's IP to a third party). Self-host the fonts to fully match the privacy claims.
- **L2** XSS: there is no `dangerouslySetInnerHTML` or `innerHTML`; React escapes all output. ✓
- **L3** No telemetry, analytics, screenshot, keystroke, webcam or mouse tracking code was found. ✓ The privacy claims hold for the code.
- **L4** Mention notifications match on the `@firstname` substring; this can notify the wrong person.
- **I1** `.gitignore` excludes `.env` ✓; no secrets in the repository ✓.

---

## I. UI and UX findings

**Verified at runtime:**
- No console errors on Login, Overview, My Work, Admin, Portfolio or Projects [RUN].
- At 390 px width, My Work has **no horizontal overflow** (scrollWidth = 390) [RUN]. I checked only this one page on mobile.
- The visual system is consistent (Inter / JetBrains Mono, blue primary, cards, radial gauges).
- Focus-visible outlines are defined on buttons and inputs (`ui/button.tsx`, `ui/input.tsx`).

**Issues:**
- **Misleading or synthetic values:**
  - The login flow counters are hardcoded; on the same seed data, the login page said "42% margin" and Overview said "86% margin" [RUN].
  - The non-finance timesheet gauge uses `100 - submitted*20`.
  - Admin shows "Supabase Cloud: Connected" when credentials are merely configured.
- **Persona switcher hidden on mobile** (`hidden md:flex`). This is harmless, but mobile testers can't switch.
- **No route-level "permission denied" screen** for the unguarded pages listed in F. Users who enter a URL get partial pages instead.
- **Accessibility:**
  - `aria-*` usage is sparse in several pages (Overview 0, ClientPortal 0, Inbox 0, Privacy 0).
  - The charts (Recharts) have no text alternative or data table.
  - The colour-coded status chips need verification for contrast.
  - I did not run a screen-reader or keyboard-only pass.
- **No dark theme.**
- **Forms:**
  - Engine errors appear as toasts; inline field-level errors are rare.
  - `addHoliday` accepts an empty name or invalid hours.
- **Not verified:** Needs Attention click-through, board drag/drop (if present), modal focus trapping (Radix dialog should handle it), and each page at 390 px apart from My Work.

---

## J. Technical debt

1. **The God object.** `workpulseStore.ts` (1,928 lines) mixes auth, all domain mutations, notifications and persistence. It should become per-domain services behind a repository interface, so a Supabase implementation can be dropped in.
2. **Oversized pages.** `CapacityPlanner` (1,131) and `ProjectWorkspace` (1,126) mix logic and UI.
3. **Duplicated role lists** outside `ROLE_PERMISSIONS`: `canViewFinance` (L517), the scenario roles (L552), the audit roles (L566), the reviewer roles (L1805). These have already drifted. For example, project managers are notified to review timesheets and do have `timesheet.review`, but the snapshot gives them every org timesheet.
4. **Fragile finance logic** (`financials.ts`):
   - Rate precedence is project card → **member rate** → org card (L56-57). Because every member has a rate, **org rate cards are never used**.
   - Rate cards are matched by `job_title` text.
   - Rates are not time-versioned, so a rate change rewrites historical cost.
   - Fixed-fee revenue = the full budget from day one.
   - T&M forecast revenue = `max(billed, budget)`, which is optimistic.
   - The burn rate compares *cost* with the *revenue* budget.
   - Unapproved logged cost is excluded from the forecast.
   - The current week's booking is excluded once its Monday has passed (`week_start >= today`).
   - Amounts are floats, rounded at the end; there is no currency handling (the org `currency` setting is ignored).
   - Overview's margin % divides by the total budget, including non-billable projects.
   - In `publishScenario` the cost fallback is a hardcoded 95.
5. **Hardcoded magic values:**
   - converted project `planned_hours = budget/185`, bill rate 185 (L848-849)
   - invitee rates 85/165 (L481-482)
   - Org timezone `America/New_York`
6. **Timezone handling mixes approaches:** `getMondayOfWeek` uses local time, while timer dates and report boundaries use UTC.
7. **Code that is unused or diverges:**
   - `001`/`002` schema and the Supabase realtime hook (`useWorkspaceData.ts:17-30`) are not used.
   - The `release/` copy and `dist/` duplicate the source.
   - `zod` / `react-hook-form` are mostly unused.
8. **Tooling:** no linter, no CI, no git history.
9. **Large bundle:** the main chunk is 818 kB (234 kB gzip) because Recharts is eagerly shared.

---

## K. Testing and build results

| Command | Result |
|---|---|
| `node -v` / `npm -v` | v25.2.1 / 11.6.2 |
| `npx tsc --noEmit -p .` | **Pass**, exit 0 |
| `npm test` (esbuild bundle → `node --test`) | **8/8 pass**, 122 ms. Covers the engine in memory only: no UI, no Supabase, no tamper tests. |
| `npx vite build --outDir <scratchpad>` | **Pass**, 5.3 s; warning that the 818 kB chunk is over 500 kB. Built outside the repo so `dist/` was not overwritten. |
| `npm audit` | 5 vulnerabilities (3 high, 2 moderate); 3 in production deps |
| Lint | Not run: no linter is configured |
| Dev server + browser | Ran; checks listed in I/G marked [RUN] |
| Supabase | **Blocked/not attempted.** No credentials, and deploying migrations was out of scope. |

**Side effects of runtime testing** (all in the in-app browser's localStorage only):
- One 60-second timer entry was added for the "Wes Carter" demo persona.
- The role-escalation test was reverted to the original data.
- The session was left signed in as Jordan.

---

## L. Production readiness

| Category | Rating | Evidence |
|---|---|---|
| Functional completeness | **Good (demo)** | Most workflows exist and share data; gaps in recovery, email, Supabase and dark theme |
| Backend integration | **None** | Supabase is used for auth calls only; the schema is unused and incomplete |
| Security | **Not production-grade** | H-C1 to H-C5 |
| Data integrity | **Low** | Last-write-wins; scenario publish loses data; per-device data |
| Reliability | **Low–Medium** | No server; data is lost if browser storage is cleared; the ~5 MB localStorage ceiling will cap volume |
| Performance | **Adequate for demo** | Benchmark test passes; one large bundle; the whole DB is re-serialised on every write |
| Accessibility | **Partial** | Focus styles present; sparse ARIA; charts have no alternatives; not AT-tested |
| Maintainability | **Medium** | Clean domain functions and types; a 1.9k-line engine; no lint, CI or VCS |
| Deployment readiness | **Not ready** | No hosting config; demo backdoors in UI; vulnerable dependencies |

---

## M. Recommended development roadmap

### P0 — Critical security and data integrity
1. **Put git in place and baseline the repository.**
   - *Files:* all.
   - *Outcome:* history, so every later change can be reviewed.
2. **Gate the demo backdoors.**
   - *Files:* `Layout.tsx`, `Login.tsx`, `Admin.tsx` reset/fail harness, `DEMO_CREDENTIALS.txt`.
   - *Action:* show them only behind `VITE_DEMO_MODE=true`, and confirm by build check that they are excluded from production.
   - *Depends on:* nothing.
3. **Rewrite the Supabase schema as one squashed migration.**
   - Add an `org_members` table.
   - Restrict profile updates by column.
   - Add per-table RLS for every table.
   - Define `accept_invitation()`.
   - Add `SECURITY DEFINER` RPCs for: submit / approve / return / reopen timesheet (with reviewer ≠ owner), convert intake, publish scenario (transactional with version checks), change role (owner-only).
   - Add an append-only `audit_logs` table written by triggers.
   - Add approved-row UPDATE/DELETE guards.
   - *Files:* `supabase/migrations/*`.
   - *Outcome:* fixes H-C3, H-C4, H-C5 and H-M1.
4. **Add an RLS test suite** (for example pgTAP or supabase-js against a local `supabase start`) that covers cross-tenant reads/writes, guest isolation, self-approval and escalation.
   - *Depends on:* 3.
5. **Fix the engine logic bugs now, even for the demo.**
   - Block self-approval.
   - Block new entries while a timesheet is submitted.
   - Owner-only role grants.
   - Require intake status `approved` before conversion.
   - Make scenario publish diff-based.
   - *Files:* `workpulseStore.ts`, `timesheets.ts`.

### P1 — Core backend completion
6. **Introduce a `DataRepository` interface** with local and Supabase implementations; split the engine by domain.
   - *Files:* `lib/backend/*`, `useWorkspaceData.ts`, `AuthContext.tsx`.
7. **Build the Supabase auth flow:** map the session to a profile and membership; real password reset (`resetPasswordForEmail`); invite email (Edge Function or SMTP).
8. **Move financial redaction and finance calculations to the server** (views or RPCs filtered by `can_view_finance()`); add route-level permission guards for every route.
9. **Persist the timer on the server** (the `active_timers` row already exists in the schema), so it works across devices; use server time.

### P2 — Reliability, testing and architecture
10. **Finance correctness:**
    - time-versioned rate cards (with an `effective_from` date)
    - correct rate precedence
    - fixed-fee recognition by % complete or milestones
    - integer cents
    - org currency
    - include unapproved cost in the forecast
11. **Time correctness:**
    - compute dates in the user/org timezone
    - split overnight sessions
    - per-day caps and overlap detection
    - make the 60-second minimum explicit or remove it
12. **Capacity correctness:**
    - honour `working_days`
    - pro-rate holidays for part-time staff
    - don't double-count PTO on holidays
13. **Tooling:** ESLint + Prettier, CI (typecheck / test / build / audit), Playwright E2E for the five core journeys, and the dependency upgrades (react-router 7, zod 4) on a branch.
14. **Split the large pages**, code-split Recharts, and remove `release/` and `dist/` from source control.

### P3 — UI, UX and accessibility
15. **Remove hardcoded or synthetic KPIs** (login flow, non-finance gauge); make the diagnostics labels truthful ("Configured" vs "Connected").
16. **Accessibility:** a keyboard/screen-reader pass, chart data tables / `aria-describedby`, contrast audit of status colours, inline form errors.
17. **Check all pages at 390×844**; add dark theme tokens if they are wanted.
18. **Bring the "? Guide" and `docs/FINAL_REPORT.md` in line with the actual implementation** (trigger and table names, the "immutable" claim, backend status).

### P4 — Optional enhancements
19. Accounting integration (CSV → API), SSO, data-retention jobs that respect `retention_days`, notification email digests, and portfolio-level what-if forecasting.

---

## Update — P0 fixes (branch `p0-security-fixes`)

| P0 item | Status | Where |
|---|---|---|
| 1. Git baseline | Done: repository initialised, baseline commit on `main`; `release/` and zips ignored | `.gitignore` |
| 2. Demo backdoors gated | Done: `VITE_DEMO_MODE` (on for `npm run dev`, off for production builds, never with Supabase). The default production bundle contains no demo code (checked by grepping the build output). | `src/lib/demoMode.ts`, `Login.tsx`, `Layout.tsx`, `Admin.tsx`, `AuthContext.tsx` |
| 3. Supabase hardening | Done as an additive migration rather than a squash, so databases that already have 001/002 can apply it. | `supabase/migrations/003_security_hardening.sql` |
| 4. RLS test suite | Done: 10 tests run 001→002→003 in PGlite (in-process Postgres) as real `authenticated` users. Without 003, 9 of 10 fail, confirming C3 and C4 in a real database. | `tests/database.test.ts`, `scripts/run-tests.mjs` |
| 5. Engine logic fixes | Done, with 5 regression tests (each fails on the original code) | `workpulseStore.ts`, `tests/workpulse.test.ts` |

**Not done in P0 (still open):**
- The local engine remains bypassable by editing `localStorage` (H-C1). Only moving the data to Supabase (P1) closes this.
- The app does not call the new RPCs yet.
- Rate columns are still readable by all internal members in the schema.
- Invitation tokens are stored in plain text.
- `003` has not been applied to a hosted Supabase project.
