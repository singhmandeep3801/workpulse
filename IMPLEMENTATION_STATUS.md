# Implementation status (2026-12-11)

Branch `p0-security-fixes`, built on baseline `main@3cf66da`. Milestone commits: P0, then Phases 1–5, then final verification. Nothing has been pushed or deployed.

## Done

| Phase | Delivered |
| --- | --- |
| P0 | Demo code stripped from production builds; migration 003 (RLS hardening, guard triggers, append-only audit); route-level permission guards; DB security test harness (PGlite) |
| 1. Backend | Supabase auth (login, signup, invite acceptance, password reset); CloudSync (hydrate, diff-and-write, RPC routing, Realtime, rollback); UUID ids; migration 004 (Realtime) |
| 2. Accuracy | Per-day capacity with part-time and holiday handling; fixed-fee revenue by % complete; timer precision; CSV formula-injection guard; finance-only rate columns (005) |
| 3. Command Centre | Dark/light/system themes; glass shell with sidebar, workspace selector, breadcrumbs, palette, timer, quick actions, notifications; Overview flow and visualisations; theme bridge for all modules |
| 4. Integrations | Provider catalogue and OAuth Edge Function; ICS calendar export; Xero/QuickBooks invoice CSV; automation rules plus HMAC webhook dispatcher; project documents (Storage) with client sharing; `notify_member`; migration 006 |
| 5. Commercial | Plans and entitlements (engine plus DB trigger); Billing page with Stripe test-mode checkout and webhook; Org Settings (defaults, export, retention, health, diagnostics); onboarding checklist; error boundary and monitoring; Vercel/Netlify/Docker/nginx configs with CSP; CI workflow; vendor chunking; migration 007 |

## Blockers (external; need your credentials or approval)

- **Supabase project:** migrations 003–007 and the Edge Functions have not been applied to any hosted project. Cloud mode is implemented and covered by the PGlite tests, but not exercised against a live Supabase instance.
- **OAuth apps** (Microsoft, Google, Xero, Intuit, Slack): no client IDs or secrets. The connect flow stops honestly at "Set up" / "Needs Supabase", and nothing shows as connected without a real token exchange.
- **Stripe:** no test keys or price IDs. Locally, Billing uses demo plan switching with no payment taken.
- **SMTP:** emails use the Supabase default until configured.

## Known limitations

- In cloud mode, automations evaluate in the acting user's browser. Webhook delivery is server-side, but a server-side trigger evaluator would be more robust.
- Calendar and accounting *push* sync (beyond OAuth plus export files) needs provider credentials to build and test; the `integration_secrets` and dispatch plumbing is in place.
- In cloud mode, intake conversion creates the project id locally first; the next hydrate replaces it with the server's id.
- Invitation tokens are stored in plain text (scoped and expiring); hashing is recommended.
- Project budget is visible to all internal roles (rates are finance-only).
- The admin "skills" field is local only (not synced).
- The local demo engine's permission checks can be bypassed by editing localStorage. This is by design for demos; use Supabase for real data.
