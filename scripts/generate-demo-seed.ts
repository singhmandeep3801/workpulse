/**
 * Generates supabase/demo_seed.sql from the local demo dataset (createSeedDatabase), so the hosted
 * Supabase project can show the same Northstar Digital and Meridian Advisory demo organisations.
 *
 * - Local string ids (e.g. "user-alex-owner") become deterministic UUIDs, so re-generating gives the same ids.
 * - Only columns that exist in the migrated schema are written (checked against PGlite).
 * - Every demo account gets the documented demo password, with its email pre-confirmed.
 * - The generated SQL is then applied to a fresh PGlite database with migrations 001 to 007 as a check.
 *
 * Run: node scripts/run-demo-seed.mjs
 * Apply: run supabase/demo_seed.sql once against an EMPTY project (it does not delete anything).
 */
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { createSeedDatabase, DEMO_PASSWORD } from '../src/lib/backend/seedData'

const ROOT = process.cwd()
const MIGRATIONS = ['001_schema.sql', '002_workpulse_commercial_platform.sql', '003_security_hardening.sql', '004_realtime_sync.sql',
  '005_finance_confidentiality.sql', '006_integrations_automation_documents.sql', '007_commercial_saas.sql']

// Local collection -> table, parents first (mirrors MAPPINGS in src/lib/backend/cloudSync.ts).
const ORDER: Array<{ key: string; table: string; rename?: [string, string] }> = [
  // workspaces and teams are written before the profiles (see main)
  { key: 'clients', table: 'clients' },
  { key: 'invitations', table: 'invitations' },
  { key: 'holidays', table: 'holidays', rename: ['date', 'holiday_date'] },
  { key: 'time_off', table: 'time_off' },
  { key: 'portfolios', table: 'portfolios' },
  { key: 'templates', table: 'project_templates' },
  { key: 'billable_codes', table: 'billable_codes' },
  { key: 'intake_requests', table: 'intake_requests' },
  { key: 'projects', table: 'projects' },
  { key: 'rate_cards', table: 'rate_cards' },
  { key: 'phases', table: 'project_phases' },
  { key: 'milestones', table: 'milestones' },
  { key: 'work_items', table: 'tasks', rename: ['assignee_id', 'owner_id'] },
  { key: 'risks_issues', table: 'risks_issues' },
  { key: 'status_updates', table: 'project_status_updates' },
  { key: 'allocations', table: 'capacity_allocations' },
  { key: 'scenarios', table: 'capacity_scenarios' },
  { key: 'timesheets', table: 'timesheets' },
  { key: 'time_entries', table: 'time_entries' },
  { key: 'notifications', table: 'notifications' },
  { key: 'saved_views', table: 'saved_views' },
  { key: 'integrations', table: 'integration_connections' },
  { key: 'automation_rules', table: 'automation_rules' },
  { key: 'automation_runs', table: 'automation_runs' },
  { key: 'documents', table: 'project_documents' },
]

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const toUuid = (s: string) => {
  const h = createHash('sha1').update('workpulse-demo:' + s).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${((parseInt(h[16], 16) & 3) | 8).toString(16)}${h.slice(17, 20)}-${h.slice(20, 32)}`
}

// Minimal emulation of Supabase's auth schema (same as tests/database.test.ts, plus auth.identities).
const SUPABASE_EMULATION = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create schema auth; create schema extensions;
  create table auth.users (
    id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}'::jsonb,
    instance_id uuid, aud text, role text, encrypted_password text, email_confirmed_at timestamptz,
    raw_app_meta_data jsonb, created_at timestamptz, updated_at timestamptz,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change text,
    email_change_token_current text, phone_change text, phone_change_token text, reauthentication_token text
  );
  create table auth.identities (
    id uuid primary key, user_id uuid references auth.users(id), provider_id text, provider text,
    identity_data jsonb, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz
  );
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`

async function main() {
  const pg = await PGlite.create({ extensions: { pgcrypto } })
  await pg.exec(SUPABASE_EMULATION)
  for (const m of MIGRATIONS) await pg.exec(readFileSync(path.join(ROOT, 'supabase/migrations', m), 'utf8'))

  const colRows = (await pg.query<{ table_name: string; column_name: string }>(
    `select table_name, column_name from information_schema.columns where table_schema = 'public'`)).rows
  const columns = new Map<string, Set<string>>()
  for (const r of colRows) {
    if (!columns.has(r.table_name)) columns.set(r.table_name, new Set())
    columns.get(r.table_name)!.add(r.column_name)
  }

  const db = createSeedDatabase(new Date()) as unknown as Record<string, Array<Record<string, unknown>>>

  // Every local id becomes a deterministic UUID; references anywhere (including inside JSON) follow.
  const idMap = new Map<string, string>()
  for (const [key, rows] of Object.entries(db)) {
    if (!Array.isArray(rows)) continue
    for (const r of rows) if (typeof r.id === 'string' && !UUID_RE.test(r.id)) idMap.set(r.id, toUuid(`${key}:${r.id}`))
  }
  const mapValue = (v: unknown): unknown => {
    if (typeof v === 'string') return idMap.get(v) ?? v
    if (Array.isArray(v)) return v.map(mapValue)
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [idMap.get(k) ?? k, mapValue(x)]))
    return v
  }

  const dropped = new Map<string, Set<string>>()
  const lines: string[] = []
  const counts: Record<string, number> = {}
  // Columns that point at rows created later (teams <-> profiles, guest profiles -> clients,
  // requests -> converted projects, and dependencies within milestones and tasks) are filled in at the end.
  const DEFER: Record<string, string[]> = {
    teams: ['lead_id'], profiles: ['client_id'], intake_requests: ['converted_project_id'],
    milestones: ['depends_on_milestone_id'], tasks: ['depends_on_task_id'],
  }
  const deferred: string[] = []
  const insert = (table: string, row: Record<string, unknown>, rename?: [string, string], conflict?: string) => {
    const cols = columns.get(table)
    if (!cols) throw new Error(`Unknown table ${table}`)
    const out: Record<string, unknown> = {}
    for (let [k, v] of Object.entries(row)) {
      if (rename && k === rename[0]) k = rename[1]
      if (!cols.has(k)) { if (!dropped.has(table)) dropped.set(table, new Set()); dropped.get(table)!.add(k); continue }
      if (v === undefined) continue
      if (DEFER[table]?.includes(k)) {
        if (v !== null) deferred.push(`update public.${table} set "${k}" = '${mapValue(v)}' where id = '${mapValue(row.id)}';`)
        continue
      }
      out[k] = mapValue(v)
    }
    const keys = Object.keys(out)
    const list = keys.map((k) => `"${k}"`).join(', ')
    const json = JSON.stringify(out)
    if (json.includes('$wpj$')) throw new Error('Unexpected dollar-quote tag in data')
    let sql = `insert into public.${table} (${list}) select ${list} from jsonb_populate_record(null::public.${table}, $wpj$${json}$wpj$::jsonb)`
    if (conflict) sql += ` on conflict (${conflict}) do update set ${keys.filter((k) => k !== conflict).map((k) => `"${k}" = excluded."${k}"`).join(', ')}`
    lines.push(sql + ';')
    counts[table] = (counts[table] ?? 0) + 1
  }

  lines.push(`-- WorkPulse demo data for a hosted Supabase project. Generated by scripts/generate-demo-seed.ts on ${new Date().toISOString().slice(0, 10)}.`)
  lines.push(`-- Creates the fictional Northstar Digital and Meridian Advisory organisations and ${db.members.length} demo accounts.`)
  lines.push(`-- Every demo account uses the documented demo password. Run once, as the database owner, on a project with no demo rows yet.`)
  lines.push(`set search_path = public, extensions;`)

  // 1. Organisations (their insert trigger starts a trial subscription), then the demo's own subscriptions.
  for (const o of db.organizations) insert('organizations', o)
  for (const s of db.subscriptions ?? []) insert('subscriptions', s, undefined, 'org_id')

  // 2. Workspaces and teams before profiles reference them.
  for (const w of db.workspaces) insert('workspaces', w)
  for (const t of db.teams) insert('teams', t)

  // 3. Auth users. invite_token in the metadata makes handle_new_user() create only a bare profile,
  //    which the profile upsert below then completes with the demo organisation, role and team.
  for (const m of db.members) {
    const id = idMap.get(m.id as string) ?? (m.id as string)
    const meta = JSON.stringify({ full_name: m.full_name, invite_token: 'demo-seed' })
    lines.push(`insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change, email_change_token_current, phone_change, phone_change_token, reauthentication_token) values ('00000000-0000-0000-0000-000000000000', '${id}', 'authenticated', 'authenticated', '${String(m.email).replace(/'/g, "''")}', crypt('${DEMO_PASSWORD}', gen_salt('bf')), now(), '{"provider":"email","providers":["email"]}'::jsonb, $wpj$${meta}$wpj$::jsonb, now(), now(), '', '', '', '', '', '', '', '');`)
    lines.push(`insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at) values ('${id}', '${id}', '${id}', 'email', jsonb_build_object('sub', '${id}', 'email', '${String(m.email).replace(/'/g, "''")}', 'email_verified', true), now(), now(), now());`)
    insert('profiles', m, undefined, 'id')
  }

  // 4. Everything else, parents first.
  for (const { key, table, rename } of ORDER) for (const r of db[key] ?? []) insert(table, r, rename)
  lines.push(...deferred)

  const sql = lines.join('\n') + '\n'
  const outFile = path.join(ROOT, 'supabase/demo_seed.sql')
  writeFileSync(outFile, sql)

  // Validate: apply to the migrated PGlite database in one transaction, then compare counts.
  await pg.exec('begin;\n' + sql + '\ncommit;')
  const report: string[] = []
  for (const [table, n] of Object.entries(counts)) {
    const got = Number((await pg.query<{ n: number }>(`select count(*)::int as n from public.${table}`)).rows[0].n)
    report.push(`${table}: ${got}${got < n ? `  (expected at least ${n})` : ''}`)
  }
  const users = (await pg.query<{ n: number }>('select count(*)::int as n from auth.users')).rows[0].n
  const pw = (await pg.query<{ ok: boolean }>(`select encrypted_password = crypt('${DEMO_PASSWORD}', encrypted_password) as ok from auth.users limit 1`)).rows[0].ok
  // As a signed-in member, RLS must show their organisation's data only.
  const alex = db.members.find((m) => String(m.email).startsWith('alex.owner'))!
  await pg.query(`select set_config('request.jwt.claim.sub', $1, false)`, [idMap.get(alex.id as string)])
  await pg.exec('set role authenticated')
  const alexProjects = (await pg.query<{ n: number }>('select count(*)::int as n from public.projects')).rows[0].n
  const alexOrgs = (await pg.query<{ n: number }>('select count(distinct org_id)::int as n from public.profiles')).rows[0].n
  await pg.exec('reset role')

  console.log(`Wrote ${path.relative(ROOT, outFile)} (${lines.length} statements)`)
  console.log(`auth.users: ${users}; demo password verifies: ${pw}`)
  console.log(report.join('\n'))
  console.log(`As Alex (org owner): ${alexProjects} projects visible, profiles from ${alexOrgs} organisation(s)`)
  if (dropped.size) console.log('Local-only fields not written:', Object.fromEntries([...dropped].map(([t, s]) => [t, [...s]])))
  await pg.close()
}

main().catch((e) => { console.error(e); process.exit(1) })
