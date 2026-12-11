# Final verification (2026-12-11)

All checks ran locally. No production services were contacted.

| # | Check | Result |
| --- | --- | --- |
| 1 | `tsc --noEmit` | Pass |
| 2 | Production build (`VITE_DEMO_MODE` unset) | Pass; no chunk-size warnings; 0 bundles contain demo persona code |
| 3 | Engine regression suite (13) | Pass |
| 4 | Database security suite (13, migrations 001–007 in PGlite as `authenticated`) | Pass |
| 5 | End-to-end journey (dev app, local engine) | Pass (details below) |
| 6 | Dark and light themes | Pass (Overview, Capacity, Finance, Integrations, Billing, Client Portal) |
| 7 | Desktop 1440×900 and mobile 375×812 | Pass; no horizontal overflow on Overview or Settings at mobile width |
| 8 | Console | No errors from the current session; only stale `ERR_CONNECTION_REFUSED` entries left over from a stopped earlier dev server |

## End-to-end journey

Run in the live dev app against the running engine. Each step was taken by the role that owns it.

1. **Client request:** delivery lead creates an intake for Helion. Converting it before approval is rejected.
2. **Project:** intake approved and converted to project HLN-162.
3. **Resource allocation:** 12 h/week for Wes, created by the conversion.
4. **Time entry:** Wes logs 2.5 h and submits the week. A later entry on the submitted week is rejected, and Wes cannot approve his own week.
5. **Timesheet approval:** the PM approves. The automation rule fired (1 run recorded).
6. **Finance:** the finance reviewer sees 2.5 approved hours and $513 billable. A worker's data snapshot contains no cost rates.
7. **Client publication:** project made client-visible. Claire (client guest) sees it in the portal and is denied `/projects`. Her time rows carry no notes or authors. Meridian's owner cannot see or fetch the project, and an admin cannot grant the owner role.

## Security coverage (database suite)

- Cross-org isolation
- Role escalation
- Auth/session and invitations
- Finance rate confidentiality
- Client portal isolation (projects, updates, documents)
- Timesheet approval and locking
- Scenario publish integrity
- Integration credential secrecy; clients cannot mark an integration connected
- Notification spoofing
- Subscription tampering
- Plan entitlements (scenarios, client portal, seat limit, expired trial)
- Monitoring-event spoofing
- Owner-only retention

## Fixed during verification

- Client guests received full time-entry rows (notes, authors, revision history) in the local engine. These fields are now redacted for guests, matching what the database exposes.

## Not verified (needs external infrastructure)

- A live Supabase project: Auth emails, Realtime, Storage uploads, Edge Functions.
- OAuth provider round-trips, Stripe test checkout and webhook, SMTP delivery.

See IMPLEMENTATION_STATUS.md → Blockers.
