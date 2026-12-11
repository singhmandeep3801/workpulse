# Deploying WorkPulse

Nothing has been deployed. These steps need your Supabase project, OAuth apps and Stripe **test** account.

## 1. Supabase

1. Create a project. Enable email auth and configure SMTP for production email.
2. Apply the migrations in order (SQL editor or `supabase db push`):
   - `001_schema.sql`
   - `002_workpulse_commercial_platform.sql`
   - `003_security_hardening.sql`
   - `004_realtime_sync.sql`
   - `005_finance_confidentiality.sql`
   - `006_integrations_automation_documents.sql`
   - `007_commercial_saas.sql`

   Optional: `seed_commercial.sql` for demo data (non-production only).
3. Confirm that the `project-documents` storage bucket exists. 006 creates it when the storage schema is present.
4. Run `npm test` locally first: it executes the same migrations against PGlite.

## 2. Edge Functions (`supabase/functions`)

```bash
supabase functions deploy integrations-oauth --no-verify-jwt   # callback is hit by the provider
supabase functions deploy automation-dispatch
supabase functions deploy billing-checkout
supabase functions deploy billing-webhook --no-verify-jwt      # Stripe signature verified in code
```

Set secrets with `supabase secrets set NAME=value`. Never put them in `VITE_*` variables.

| Secret | Used by |
| --- | --- |
| `APP_URL` | all functions (CORS origin and redirects) |
| `OAUTH_STATE_SECRET` | integrations-oauth (random 32+ bytes) |
| `MS_CLIENT_ID`, `MS_CLIENT_SECRET` | Microsoft 365 / SharePoint |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Google Workspace / Drive |
| `XERO_CLIENT_ID`, `XERO_CLIENT_SECRET` | Xero |
| `QBO_CLIENT_ID`, `QBO_CLIENT_SECRET` | QuickBooks Online |
| `SLACK_CLIENT_ID`, `SLACK_CLIENT_SECRET` | Slack |
| `WEBHOOK_SIGNING_SECRET` | automation-dispatch (receivers verify `X-WorkPulse-Signature`) |
| `STRIPE_SECRET_KEY` (`sk_test_…`) | billing-checkout / billing-webhook |
| `STRIPE_WEBHOOK_SECRET` | billing-webhook |
| `STRIPE_PRICE_{STARTER,GROWTH,SCALE}_{MONTHLY,YEARLY}` | billing-checkout |
| `ALLOW_LIVE_BILLING` | leave unset; set `true` only after approval to accept `sk_live_` keys |

- **OAuth redirect URI** for every provider: `https://<project>.supabase.co/functions/v1/integrations-oauth?action=callback`.
- **Automation dispatch:** schedule it every minute with pg_cron / Supabase Cron, sending the service-role key as the bearer token.

## 3. Frontend hosting

Build variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_WORKPULSE_MODE=supabase`, `VITE_DEMO_MODE=false`.

| Target | Config |
| --- | --- |
| Vercel | `vercel.json` (SPA rewrite, CSP, HSTS, frame-deny, immutable assets) |
| Netlify | `netlify.toml` (same headers) |
| Container | `Dockerfile` + `deploy/nginx.conf` (port 8080, `/healthz`) |
| CI | `.github/workflows/ci.yml` (tsc, tests, build) |

The CSP allows `self`, Google Fonts and `*.supabase.co` (https and wss). Add hosts there if you introduce other services.

## 4. Monitoring

- Client errors are recorded in `client_events`. Admins see them under **Settings → Client diagnostics**.
- Use Supabase logs for Edge Functions and the database.
- The container exposes `/healthz`.

## 5. Go-live checklist

- [ ] Migrations 001–007 applied to staging; `npm test` green.
- [ ] Two test orgs confirm isolation in staging.
- [ ] OAuth apps registered with the staging redirect URI.
- [ ] Stripe in test mode end to end (checkout → webhook → plan shown in Billing).
- [ ] SMTP configured; invitation and reset emails received.
- [ ] Approval obtained before `ALLOW_LIVE_BILLING` or production deploy.
