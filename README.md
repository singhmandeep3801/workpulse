# WorkPulse — Commercial Work Operations Platform

WorkPulse connects intake, commitments, capacity & scenario planning, delivery, self-initiated time tracking, weekly timesheet approvals, project financials, truthful portfolio reporting, and client guest access inside a single ethical work-operations platform.

> **Ethical Operations Commitment:** WorkPulse uses self-initiated timers, manual time entries, and delivery outcomes strictly as operational evidence. It never captures screenshots, keystrokes, webcam feeds, or employee surveillance scores.

## Quick Start (Zero-Config Local Persistent Engine)

1. Install dependencies (Node 18+ required; verified on Node 25.2.1):
   ```bash
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Open `http://localhost:5173`. Without Supabase credentials, WorkPulse runs on its built-in **Local Persistent Engine** (`localStorage` + `BroadcastChannel` live cross-tab sync) with full RBAC, multi-tenant isolation, optimistic concurrency checks, and two seeded organizations (**Northstar Digital** and **Meridian Advisory**).

### Demo mode

The one-click role logins, header persona switcher, "Reset Demo Seed Data" and the simulated save-failure toggle let anyone act as any seeded user without a password, so they are gated by `VITE_DEMO_MODE` (see `src/lib/demoMode.ts`). They are on for `npm run dev` unless `VITE_DEMO_MODE=false`, off in production builds unless `VITE_DEMO_MODE=true`, and never available in Supabase mode.

> The local engine stores all data in the browser and is a demonstration backend only. Its permission checks run in the user's own browser and can be bypassed by editing `localStorage`; real access control requires the Supabase backend.

### Seeded Demo Accounts (Password: `password123`)

| Persona | Email | Role | Organization |
| --- | --- | --- | --- |
| Alex Rivera | `alex.owner@northstar.work` | Org Owner | Northstar Digital |
| Priya Nair | `priya.admin@northstar.work` | Admin | Northstar Digital |
| Jordan Blake | `jordan.lead@northstar.work` | Delivery Lead | Northstar Digital |
| Maya Chen | `maya.pm@northstar.work` | Project Manager | Northstar Digital |
| Wes Carter | `wes.eng@northstar.work` | Worker (Overallocated demo) | Northstar Digital |
| Elena Rostova | `elena.eng@northstar.work` | Worker (Available capacity) | Northstar Digital |
| Sophia Patel | `sophia.fin@northstar.work` | Finance Reviewer | Northstar Digital |
| Claire Vance | `claire.client@helion.example` | Client Guest (Helion Energy) | Northstar Digital |
| Diana Sterling | `diana.owner@meridian.work` | Org Owner (Isolated Org 2) | Meridian Advisory |

## Supabase PostgreSQL + Realtime Setup (Optional Cloud/Local Backend)

1. Copy `.env.example` to `.env` and set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_WORKPULSE_MODE=supabase`.
2. In your Supabase SQL Editor (or local Supabase CLI), apply migrations in order—existing data in `001_schema.sql` tables is preserved additively:
   - `supabase/migrations/001_schema.sql`
   - `supabase/migrations/002_workpulse_commercial_platform.sql`
   - `supabase/seed_commercial.sql` (representative multi-org seed)
3. Check **Admin → Integrations & Diagnostics** inside the app to verify live configuration status.

## Scripts & Verification

```bash
npm run build   # TypeScript strict check (tsc --noEmit) + Vite production bundle
npm test        # Automated acceptance, RBAC, tenant isolation, scenario, financial & load tests
npm run dev     # Local Vite dev server
```

See [docs/ARCHITECTURE_AND_HANDOFF.md](docs/ARCHITECTURE_AND_HANDOFF.md) for architecture notes, full walkthrough, proactive improvements implemented, tradeoffs, and the test report.
