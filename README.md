# WorkPulse — Commercial Work Operations Platform

WorkPulse connects client intake, projects, capacity and scenario planning, delivery, self-initiated time tracking, timesheet approval, project finance and client publication for professional-services teams. It has a dark "Command Centre" interface (default), with light and system themes.

> **Ethical operations:** time comes only from self-started timers and manual entries. WorkPulse never captures screenshots, keystrokes, webcam feeds or surveillance scores.

## Quick start (local demo engine)

```bash
npm install
npm run dev        # http://localhost:5173
```

Without Supabase settings, WorkPulse runs on its **local demo engine**: data lives in `localStorage`, syncs across browser tabs, and comes seeded with two isolated organizations (Northstar Digital and Meridian Advisory). The local engine enforces roles in the browser only, so it is for demos and development. Real access control needs the Supabase backend.

**Demo mode** (`src/lib/demoMode.ts`) adds one-click persona logins, the header persona switcher, seed reset and a simulated save-failure toggle. It is on for `npm run dev`, off in production builds unless `VITE_DEMO_MODE=true`, and never available in Supabase mode.

Seeded accounts (password `password123`, local mode only):

| Persona | Email | Role |
| --- | --- | --- |
| Alex Rivera | alex.owner@northstar.work | Org owner |
| Priya Nair | priya.admin@northstar.work | Admin |
| Jordan Blake | jordan.lead@northstar.work | Delivery lead |
| Maya Chen | maya.pm@northstar.work | Project manager |
| Wes Carter / Elena Rostova | wes.eng@ / elena.eng@northstar.work | Worker |
| Sophia Patel | sophia.fin@northstar.work | Finance reviewer |
| Claire Vance | claire.client@helion.example | Client guest |
| Diana Sterling | diana.owner@meridian.work | Owner of the second, isolated org |

## Supabase backend

Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `VITE_WORKPULSE_MODE=supabase` (see `.env.example`), then apply `supabase/migrations/001`–`007` in order. Full steps, Edge Functions and secrets: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Scripts

```bash
npm run dev      # Vite dev server
npm test         # engine regression suite + PGlite database security suite (26 tests)
npm run build    # tsc --noEmit + production bundle
```

## Documentation

- [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md): what is built, what is pending, and the blockers
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): system design, the security model, data flow
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): Supabase, Edge Functions, hosting, billing (test mode)
- [docs/FINAL_VERIFICATION.md](docs/FINAL_VERIFICATION.md): what was verified and how
- [docs/AUDIT_REPORT_2026-12-11.md](docs/AUDIT_REPORT_2026-12-11.md): the original audit
