/**
 * Database security tests: applies supabase/migrations 001 -> 002 -> 003 to an in-process Postgres
 * (PGlite) with a minimal emulation of Supabase's auth schema, roles and default grants, then runs
 * requests as signed-in users (role "authenticated" + request.jwt.claim.sub) exactly as PostgREST would.
 */
import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'

const MIGRATIONS = ['001_schema.sql', '002_workpulse_commercial_platform.sql', '003_security_hardening.sql', '004_realtime_sync.sql', '005_finance_confidentiality.sql',
  '006_integrations_automation_documents.sql', '007_commercial_saas.sql', '008_explicit_api_grants.sql']

const SUPABASE_EMULATION = `
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key, email text, raw_user_meta_data jsonb not null default '{}'::jsonb,
    instance_id uuid, aud text, role text, encrypted_password text, email_confirmed_at timestamptz,
    raw_app_meta_data jsonb, created_at timestamptz, updated_at timestamptz,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change text
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`

let db: PGlite

const U = {
  ownerA: '00000000-0000-4000-8000-0000000000a1',
  adminA: '00000000-0000-4000-8000-0000000000a2',
  leadA: '00000000-0000-4000-8000-0000000000a3',
  pmA: '00000000-0000-4000-8000-0000000000a4',
  workerA: '00000000-0000-4000-8000-0000000000a5',
  worker2A: '00000000-0000-4000-8000-0000000000a6',
  financeA: '00000000-0000-4000-8000-0000000000a7',
  guestA: '00000000-0000-4000-8000-0000000000a8',
  invitee: '00000000-0000-4000-8000-0000000000a9',
  ownerB: '00000000-0000-4000-8000-0000000000b1',
}
let orgA = ''
let orgB = ''
let wsA = ''
let clientA = ''
let projectA = ''
let projectB = ''

/** Run SQL as the database owner (migrations, fixtures, assertions on raw state). */
async function admin<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  await db.exec('reset role')
  return (await db.query<T>(sql, params)).rows
}

/** Run SQL as a signed-in Supabase user, the way PostgREST does. */
async function as<T = Record<string, unknown>>(userId: string, sql: string, params: unknown[] = []) {
  await db.exec('reset role')
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId])
  await db.exec('set role authenticated')
  try {
    return (await db.query<T>(sql, params)).rows
  } finally {
    await db.exec('reset role')
    await db.query(`select set_config('request.jwt.claim.sub', '', false)`)
  }
}

async function rejects(p: Promise<unknown>, pattern: RegExp) {
  await assert.rejects(p, (err: Error) => {
    assert.match(err.message, pattern)
    return true
  })
}

async function signUp(id: string, email: string, meta: Record<string, string>) {
  await admin(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, JSON.stringify(meta)])
}

async function placeMember(id: string, org: string, role: string, extra = '') {
  await admin(`update public.profiles set org_id = $2, workspace_id = $3, role = $4 ${extra} where id = $1`, [id, org, wsA, role])
}

before(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(SUPABASE_EMULATION)
  for (const file of MIGRATIONS) {
    await db.exec(readFileSync(path.resolve('supabase/migrations', file), 'utf8'))
  }

  // Two self-service signups -> two isolated organizations, each with an owner.
  await signUp(U.ownerA, 'alex@northstar.test', { full_name: 'Alex Owner', org_name: 'Northstar' })
  await signUp(U.ownerB, 'diana@meridian.test', { full_name: 'Diana Owner', org_name: 'Meridian' })
  orgA = (await admin<{ org_id: string }>(`select org_id from profiles where id = $1`, [U.ownerA]))[0].org_id
  orgB = (await admin<{ org_id: string }>(`select org_id from profiles where id = $1`, [U.ownerB]))[0].org_id
  wsA = (await admin<{ id: string }>(`select id from workspaces where org_id = $1`, [orgA]))[0].id
  const wsB = (await admin<{ id: string }>(`select id from workspaces where org_id = $1`, [orgB]))[0].id

  clientA = (await admin<{ id: string }>(
    `insert into clients (org_id, name, code) values ($1, 'Helion', 'HLN') returning id`, [orgA]))[0].id

  // Further Northstar members (placed directly as the database owner for test setup).
  const staff: [string, string, string, string][] = [
    [U.adminA, 'priya@northstar.test', 'Priya Admin', 'admin'],
    [U.leadA, 'jordan@northstar.test', 'Jordan Lead', 'delivery_lead'],
    [U.pmA, 'maya@northstar.test', 'Maya PM', 'project_manager'],
    [U.workerA, 'wes@northstar.test', 'Wes Worker', 'worker'],
    [U.worker2A, 'elena@northstar.test', 'Elena Worker', 'worker'],
    [U.financeA, 'sophia@northstar.test', 'Sophia Finance', 'finance_reviewer'],
    [U.guestA, 'claire@helion.test', 'Claire Client', 'client_guest'],
  ]
  for (const [id, email, name, role] of staff) {
    await signUp(id, email, { full_name: name, invite_token: 'setup' })
    await placeMember(id, orgA, role, role === 'client_guest' ? `, client_id = '${clientA}'` : '')
  }
  await signUp(U.invitee, 'riley@northstar.test', { full_name: 'Riley Invitee', invite_token: 'pending' })

  projectA = (await admin<{ id: string }>(
    `insert into projects (org_id, workspace_id, client_id, code, name, start_date, end_date, baseline_start_date, baseline_end_date, client_visible)
     values ($1, $2, $3, 'HLN-1', 'Helion Grid', '2026-12-07', '2027-03-01', '2026-12-07', '2027-03-01', true) returning id`,
    [orgA, wsA, clientA]))[0].id
  projectB = (await admin<{ id: string }>(
    `insert into projects (org_id, workspace_id, code, name, start_date, end_date, baseline_start_date, baseline_end_date)
     values ($1, $2, 'MR-1', 'Meridian Secret', '2026-12-07', '2027-03-01', '2026-12-07', '2027-03-01') returning id`,
    [orgB, wsB]))[0].id
})

test('DB-1. Users cannot move themselves to another organization or change their own role, client, status or rates', async () => {
  for (const [col, val] of [['org_id', orgB], ['role', 'org_owner'], ['client_id', null], ['active', true], ['internal_cost_rate', 1]] as const) {
    await rejects(
      as(U.workerA, `update profiles set ${col} = $1 where id = auth.uid()`, [val]),
      /permission denied/
    )
  }
  await rejects(as(U.guestA, `update profiles set client_id = null where id = auth.uid()`), /permission denied/)
  // Allowed self-service fields still work
  await as(U.workerA, `update profiles set full_name = 'Wes C.' where id = auth.uid()`)
  const [me] = await admin<{ full_name: string; org_id: string; role: string }>(`select full_name, org_id, role from profiles where id = $1`, [U.workerA])
  assert.deepEqual([me.full_name, me.org_id, me.role], ['Wes C.', orgA, 'worker'])
})

test('DB-2. Tenant isolation: one organization cannot read or write another organization\'s rows', async () => {
  const seenByA = await as<{ id: string }>(U.ownerA, `select id from projects`)
  assert.ok(seenByA.some((p) => p.id === projectA))
  assert.ok(!seenByA.some((p) => p.id === projectB))
  const seenByB = await as<{ id: string }>(U.ownerB, `select id from profiles`)
  assert.deepEqual(seenByB.map((p) => p.id), [U.ownerB])
  await rejects(
    as(U.ownerA, `insert into projects (org_id, workspace_id, code, name, start_date, end_date, baseline_start_date, baseline_end_date)
                  select $1, id, 'X', 'Injected', current_date, current_date, current_date, current_date from workspaces limit 1`, [orgB]),
    /row-level security/
  )
  const updated = await as(U.ownerA, `update projects set name = 'hijacked' where id = $1 returning id`, [projectB])
  assert.equal(updated.length, 0)
})

test('DB-3. Time and timesheets: no self-approval, no edits while submitted or approved, review only through RPCs', async () => {
  const week = '2026-12-07'
  await as(U.workerA, `insert into time_entries (org_id, user_id, project_id, start_time, end_time, duration_seconds, entry_date)
                       values ($1, auth.uid(), $2, '2026-12-08T09:00Z', '2026-12-08T11:00Z', 7200, '2026-12-08')`, [orgA, projectA])
  // Cannot self-approve via direct writes
  await rejects(
    as(U.workerA, `insert into time_entries (org_id, user_id, project_id, start_time, end_time, duration_seconds, entry_date, approval_status)
                   values ($1, auth.uid(), $2, '2026-12-08T12:00Z', '2026-12-08T13:00Z', 3600, '2026-12-08', 'approved')`, [orgA, projectA]),
    /start as drafts/
  )
  await rejects(as(U.workerA, `update time_entries set approval_status = 'approved' where user_id = auth.uid()`), /only through timesheet review/)
  await rejects(
    as(U.workerA, `insert into timesheets (org_id, user_id, week_start, status) values ($1, auth.uid(), $2, 'approved')`, [orgA, week]),
    /row-level security/
  )

  const [ts] = await as<{ id: string; status: string }>(U.workerA, `select * from submit_timesheet($1)`, [week])
  assert.equal(ts.status, 'submitted')
  await rejects(as(U.workerA, `update timesheets set status = 'approved' where id = $1`, [ts.id]), /permission denied/)
  await rejects(as(U.workerA, `update time_entries set duration_seconds = 60 where user_id = auth.uid()`), /locked/)
  await rejects(
    as(U.workerA, `insert into time_entries (org_id, user_id, project_id, start_time, end_time, duration_seconds, entry_date)
                   values ($1, auth.uid(), $2, '2026-12-09T09:00Z', '2026-12-09T10:00Z', 3600, '2026-12-09')`, [orgA, projectA]),
    /submitted/
  )
  // Workers cannot review; a different reviewer approves
  await rejects(as(U.workerA, `select review_timesheet($1, 'approve', 'ok')`, [ts.id]), /permission/)
  await as(U.pmA, `select review_timesheet($1, 'approve', 'Looks right')`, [ts.id])
  await rejects(as(U.workerA, `delete from time_entries where user_id = auth.uid()`), /locked/)
  // Even the database owner cannot silently edit approved data
  await rejects(admin(`update time_entries set duration_seconds = 1 where user_id = $1`, [U.workerA]), /locked/)

  // Self-review is refused even for reviewers
  await as(U.pmA, `insert into time_entries (org_id, user_id, project_id, start_time, end_time, duration_seconds, entry_date)
                   values ($1, auth.uid(), $2, '2026-12-08T09:00Z', '2026-12-08T10:00Z', 3600, '2026-12-08')`, [orgA, projectA])
  const [pmTs] = await as<{ id: string }>(U.pmA, `select * from submit_timesheet($1)`, [week])
  await rejects(as(U.pmA, `select review_timesheet($1, 'approve', 'mine')`, [pmTs.id]), /your own timesheet/)

  // Reopen requires the reopen permission and a comment; afterwards the worker can edit again
  await rejects(as(U.pmA, `select review_timesheet($1, 'reopen', 'fix')`, [ts.id]), /reopen/)
  await rejects(as(U.financeA, `select review_timesheet($1, 'reopen', '')`, [ts.id]), /comment is required/)
  await as(U.financeA, `select review_timesheet($1, 'reopen', 'Client asked for a split')`, [ts.id])
  await as(U.workerA, `update time_entries set notes = 'split' where user_id = auth.uid()`)
})

test('DB-4. Role changes: only owners grant or remove Owner/Admin; owners are protected', async () => {
  const call = `select role from admin_update_member($1, $2)`
  await rejects(as(U.adminA, call, [U.workerA, 'org_owner']), /Only an organization owner/)
  await rejects(as(U.adminA, call, [U.ownerA, 'worker']), /Only an organization owner/)
  await rejects(as(U.adminA, `select * from admin_update_member($1, p_active => false)`, [U.ownerA]), /Only an organization owner/)
  await rejects(as(U.ownerA, call, [U.ownerA, 'admin']), /your own role/)
  await rejects(as(U.leadA, call, [U.workerA, 'project_manager']), /Only organization owners and admins/)
  await rejects(as(U.ownerA, call, [U.worker2A, 'client_guest']), /Client guest access/)
  await rejects(as(U.ownerB, call, [U.workerA, 'admin']), /Member not found/)
  assert.equal((await as<{ role: string }>(U.adminA, call, [U.worker2A, 'project_manager']))[0].role, 'project_manager')
  assert.equal((await as<{ role: string }>(U.ownerA, call, [U.leadA, 'admin']))[0].role, 'admin')
  await as(U.ownerA, call, [U.leadA, 'delivery_lead'])
  await as(U.ownerA, call, [U.worker2A, 'worker'])
})

test('DB-5. Invitations: server-generated tokens, owner-only privileged invites, email-bound single-use acceptance', async () => {
  await rejects(
    as(U.adminA, `insert into invitations (org_id, workspace_id, email, role) values ($1, $2, 'x@y.test', 'admin')`, [orgA, wsA]),
    /Only an organization owner/
  )
  await rejects(
    as(U.workerA, `insert into invitations (org_id, workspace_id, email, role) values ($1, $2, 'x@y.test', 'worker')`, [orgA, wsA]),
    /row-level security/
  )
  const [inv] = await as<{ token: string; id: string }>(
    U.adminA,
    `insert into invitations (org_id, workspace_id, email, role, token, status) values ($1, $2, 'riley@northstar.test', 'worker', 'chosen-token', 'accepted') returning token, id`,
    [orgA, wsA]
  )
  assert.notEqual(inv.token, 'chosen-token', 'token must be generated by the server')
  assert.equal(inv.token.length, 48)

  await rejects(as(U.workerA, `select * from accept_invitation($1)`, [inv.token]), /different email/)
  const [joined] = await as<{ org_id: string; role: string }>(U.invitee, `select * from accept_invitation($1)`, [inv.token])
  assert.deepEqual([joined.org_id, joined.role], [orgA, 'worker'])
  await rejects(as(U.invitee, `select * from accept_invitation($1)`, [inv.token]), /no longer valid/)
  await rejects(as(U.invitee, `select * from accept_invitation('nope')`), /invalid/)
})

test('DB-6. Audit log is written by the database and is append-only', async () => {
  const rows = await as<{ action: string; details: string }>(U.ownerA, `select action, details from audit_logs`)
  assert.ok(rows.some((r) => r.action === 'timesheets.update' && /status: submitted -> approved/.test(r.details)))
  assert.ok(rows.some((r) => r.action === 'profiles.update' && /role: delivery_lead -> admin/.test(r.details)))
  assert.equal((await as(U.workerA, `select 1 from audit_logs`)).length, 0, 'workers cannot read the audit log')
  await rejects(as(U.ownerA, `delete from audit_logs`), /permission denied/)
  await rejects(as(U.ownerA, `update audit_logs set details = 'x'`), /permission denied/)
  await rejects(as(U.ownerA, `insert into audit_logs (org_id, actor_name, action, entity_type, entity_id) values ($1, 'x', 'fake', 'x', 'x')`, [orgA]), /permission denied/)
  await rejects(admin(`delete from audit_logs`), /append-only/)
  await rejects(admin(`truncate audit_logs`), /append-only/)
})

test('DB-7. Intake conversion: approved only, exactly once, never by direct status edits', async () => {
  const [req] = await as<{ id: string }>(U.workerA,
    `insert into intake_requests (org_id, workspace_id, client_id, title, requester_name, desired_start_date, desired_end_date)
     values ($1, $2, $3, 'Portal v2', 'Claire', '2027-01-04', '2027-03-01') returning id`, [orgA, wsA, clientA])
  await rejects(as(U.leadA, `select * from convert_intake_to_project($1)`, [req.id]), /Only approved requests/)
  await rejects(as(U.leadA, `update intake_requests set status = 'converted' where id = $1`, [req.id]), /convert_intake_to_project/)
  await as(U.leadA, `update intake_requests set status = 'approved' where id = $1`, [req.id])
  await rejects(as(U.workerA, `select * from convert_intake_to_project($1)`, [req.id]), /permission/)
  const [proj] = await as<{ id: string; org_id: string }>(U.leadA, `select * from convert_intake_to_project($1, p_assign_member => $2, p_weekly_hours => 16)`, [req.id, U.workerA])
  assert.equal(proj.org_id, orgA)
  assert.equal((await admin(`select 1 from capacity_allocations where project_id = $1 and user_id = $2 and hours = 16`, [proj.id, U.workerA])).length, 1)
  await rejects(as(U.leadA, `select * from convert_intake_to_project($1)`, [req.id]), /already converted/)
})

test('DB-8. Scenario publish: lead-only, applies only draft changes, keeps later live edits, rejects conflicts atomically', async () => {
  const mk = async (user: string, hours: number) =>
    (await as<{ id: string; version: number }>(U.pmA,
      `insert into capacity_allocations (org_id, project_id, user_id, week_start, hours) values ($1, $2, $3, '2026-12-14', $4) returning id, version`,
      [orgA, projectA, user, hours]))[0]
  const a1 = await mk(U.workerA, 20)
  const a2 = await mk(U.worker2A, 10)
  const snapshot = await as<Record<string, unknown>>(U.pmA, `select id, org_id, project_id, user_id, placeholder_role, week_start, hours, allocation_type, notes, version from capacity_allocations where org_id = $1 and id in ($2, $3)`, [orgA, a1.id, a2.id])
  const draft = snapshot.map((a) => (a.id === a1.id ? { ...a, user_id: U.worker2A } : a))
  const [scn] = await as<{ id: string }>(U.pmA,
    `insert into capacity_scenarios (org_id, name, allocations, base_allocations) values ($1, 'Rebalance', $2, $3) returning id`,
    [orgA, JSON.stringify(draft), JSON.stringify(snapshot)])

  await rejects(as(U.pmA, `update capacity_scenarios set status = 'published' where id = $1`, [scn.id]), /publish_scenario/)
  await rejects(as(U.pmA, `select * from publish_scenario($1)`, [scn.id]), /Only Delivery Leads/)

  const later = await mk(U.workerA, 4) // created live after the draft
  const [pub] = await as<{ status: string }>(U.leadA, `select * from publish_scenario($1, 'ok')`, [scn.id])
  assert.equal(pub.status, 'published')
  const live = await admin<{ id: string; user_id: string }>(`select id, user_id from capacity_allocations where org_id = $1`, [orgA])
  assert.equal(live.find((a) => a.id === a1.id)?.user_id, U.worker2A)
  assert.ok(live.some((a) => a.id === later.id), 'allocation created after the draft survives publish')

  // Conflict: the same allocation was edited live after the second draft was taken
  const snap2 = await as<Record<string, unknown>>(U.pmA, `select id, org_id, project_id, user_id, placeholder_role, week_start, hours, allocation_type, notes, version from capacity_allocations where id = $1`, [a2.id])
  const [scn2] = await as<{ id: string }>(U.pmA,
    `insert into capacity_scenarios (org_id, name, allocations, base_allocations) values ($1, 'Conflict', $2, $3) returning id`,
    [orgA, JSON.stringify([{ ...snap2[0], hours: 30 }]), JSON.stringify(snap2)])
  await as(U.pmA, `update capacity_allocations set hours = 12 where id = $1`, [a2.id]) // no explicit version bump
  await rejects(as(U.leadA, `select * from publish_scenario($1)`, [scn2.id]), /live plan changed/)
  assert.equal(Number((await admin<{ hours: string }>(`select hours from capacity_allocations where id = $1`, [a2.id]))[0].hours), 12)
  assert.equal((await admin<{ status: string }>(`select status from capacity_scenarios where id = $1`, [scn2.id]))[0].status, 'draft')
})

test('DB-9. Client guests see only published work and approved billable totals for their client', async () => {
  await admin(`insert into tasks (org_id, project_id, title, client_published) values ($1, $2, 'Public milestone task', true), ($1, $2, 'Internal margin review', false)`, [orgA, projectA])
  const tasks = await as<{ title: string }>(U.guestA, `select title from tasks`)
  assert.deepEqual(tasks.map((t) => t.title), ['Public milestone task'])
  assert.equal((await as(U.guestA, `select 1 from time_entries`)).length, 0)
  assert.equal((await as(U.guestA, `select 1 from capacity_allocations`)).length, 0)
  assert.equal((await as(U.guestA, `select 1 from profiles where id <> auth.uid()`)).length, 0)
  // Only approved, billable time counts: Wes's reopened 2h week is resubmitted and approved; Maya's 1h stays submitted.
  const [ts] = await as<{ id: string }>(U.workerA, `select * from submit_timesheet('2026-12-07')`)
  await as(U.leadA, `select review_timesheet($1, 'approve', 'ok')`, [ts.id])
  const hours = await as<{ project_id: string; approved_billable_hours: string }>(U.guestA, `select * from client_portal_hours()`)
  assert.equal(hours.length, 1)
  assert.equal(hours[0].project_id, projectA)
  assert.equal(Number(hours[0].approved_billable_hours), 2)
  assert.equal((await as(U.workerA, `select * from client_portal_hours()`)).length, 0, 'internal users get nothing from the client RPC')
})

test('DB-10. Workers cannot publish work items or take over others\' tasks; deactivated members lose access', async () => {
  const [t] = await as<{ id: string }>(U.workerA, `insert into tasks (org_id, project_id, title, owner_id) values ($1, $2, 'Spike', auth.uid()) returning id`, [orgA, projectA])
  await rejects(as(U.workerA, `update tasks set client_published = true where id = $1`, [t.id]), /publish or move/)
  const changed = await as(U.worker2A, `update tasks set title = 'mine now' where id = $1 returning id`, [t.id])
  assert.equal(changed.length, 0)

  await as(U.ownerA, `select * from admin_update_member($1, p_active => false)`, [U.worker2A])
  assert.equal((await as(U.worker2A, `select 1 from projects`)).length, 0)
})

test('DB-11. Cost and bill rates are readable only by finance roles', async () => {
  await admin(`update profiles set internal_cost_rate = 95, default_bill_rate = 180 where id = $1`, [U.workerA])
  await rejects(as(U.pmA, `select internal_cost_rate from profiles`), /permission denied/)
  await rejects(as(U.workerA, `select default_bill_rate from profiles where id = auth.uid()`), /permission denied/)
  await rejects(as(U.pmA, `select cost_rate_override from capacity_allocations`), /permission denied/)
  await rejects(as(U.pmA, `select finance_rates()`), /restricted to finance/)
  assert.ok((await as(U.pmA, `select id, full_name, weekly_capacity_hours from profiles`)).length > 0, 'non-rate columns stay readable')
  const [{ finance_rates: rates }] = await as<{ finance_rates: { members: { id: string; internal_cost_rate: number }[] } }>(U.financeA, `select finance_rates()`)
  assert.equal(Number(rates.members.find((m) => m.id === U.workerA)?.internal_cost_rate), 95)
  const [{ finance_rates: other }] = await as<{ finance_rates: { members: { id: string }[] } }>(U.ownerB, `select finance_rates()`)
  assert.ok(!other.members.some((m) => m.id === U.workerA), 'rates never cross organizations')
})

test('DB-12. Integrations, automation and documents stay inside the organization and role', async () => {
  // Clients may configure an integration but never mark it connected (only the OAuth Edge Function can)
  await rejects(
    as(U.adminA, `insert into integration_connections (org_id, provider, status) values ($1, 'slack', 'connected')`, [orgA]),
    /row-level security/
  )
  const [conn] = await as<{ id: string }>(U.adminA, `insert into integration_connections (org_id, provider, settings) values ($1, 'webhook', '{"url":"https://hooks.example.com/x"}') returning id`, [orgA])
  await rejects(as(U.adminA, `update integration_connections set status = 'connected' where id = $1`, [conn.id]), /row-level security/)
  assert.equal((await as(U.workerA, `select 1 from integration_connections`)).length, 0, 'workers cannot see integrations')
  assert.equal((await as(U.ownerB, `select 1 from integration_connections`)).length, 0, 'other orgs cannot see integrations')
  await rejects(as(U.workerA, `select 1 from integration_secrets`), /permission denied/)
  await rejects(as(U.adminA, `select 1 from integration_secrets`), /permission denied/)
  await rejects(as(U.pmA, `insert into automation_rules (org_id, name, trigger) values ($1, 'x', 'task_blocked')`, [orgA]), /row-level security/)

  // Documents: internal members see everything in their org; client guests only client-visible files of their projects
  await as(U.pmA, `insert into project_documents (org_id, project_id, name, storage_path) values ($1, $2, 'internal.pdf', $3)`, [orgA, projectA, `${orgA}/p/internal.pdf`])
  await as(U.pmA, `insert into project_documents (org_id, project_id, name, storage_path, client_visible) values ($1, $2, 'sow.pdf', $3, true)`, [orgA, projectA, `${orgA}/p/sow.pdf`])
  await rejects(as(U.pmA, `insert into project_documents (org_id, project_id, name, storage_path) values ($1, $2, 'x.pdf', 'other-org/x.pdf')`, [orgA, projectA]), /row-level security/)
  assert.deepEqual((await as<{ name: string }>(U.guestA, `select name from project_documents`)).map((d) => d.name), ['sow.pdf'])
  assert.equal((await as(U.ownerB, `select 1 from project_documents`)).length, 0)
  await rejects(as(U.guestA, `insert into project_documents (org_id, project_id, name, storage_path) values ($1, $2, 'g.pdf', $3)`, [orgA, projectA, `${orgA}/g.pdf`]), /row-level security/)

  // Notifications to other members go through notify_member, and only within the organization
  await as(U.workerA, `select notify_member($1, 'mention', 'Ping', 'Hello', '/inbox')`, [U.pmA])
  assert.equal((await as(U.pmA, `select 1 from notifications where title = 'Ping'`)).length, 1)
  await rejects(as(U.workerA, `select notify_member($1, 'mention', 'x', 'y', '/')`, [U.ownerB]), /Recipient not found/)
  await rejects(as(U.guestA, `select notify_member($1, 'mention', 'x', 'y', '/')`, [U.pmA]), /Only organization members/)
  await rejects(as(U.workerA, `insert into notifications (org_id, recipient_id, category, title, body, link_to) values ($1, $2, 'mention', 'x', 'y', '/')`, [orgA, U.pmA]), /row-level security/)
})

test('DB-13. Subscriptions are read-only to users and plan entitlements are enforced in the database', async () => {
  const [sub] = await as<{ plan: string; status: string }>(U.ownerA, `select plan, status from subscriptions`)
  assert.deepEqual([sub.plan, sub.status], ['growth', 'trialing'], 'new organizations start on a Growth trial')
  await rejects(as(U.ownerA, `update subscriptions set plan = 'enterprise'`), /permission denied/)
  await rejects(as(U.ownerA, `insert into subscriptions (org_id, plan, status) values ($1, 'enterprise', 'active')`, [orgB]), /permission denied/)
  assert.equal((await as(U.ownerB, `select 1 from subscriptions where org_id = $1`, [orgA])).length, 0)

  // Meridian downgraded to Starter: no scenarios, no client portal, no automation, max 5 seats
  await admin(`update subscriptions set plan = 'starter', status = 'active' where org_id = $1`, [orgB])
  await rejects(as(U.ownerB, `insert into capacity_scenarios (org_id, name) values ($1, 'Plan B')`, [orgB]), /not included in your plan/)
  await rejects(as(U.ownerB, `update projects set client_visible = true where id = $1`, [projectB]), /client portal/)
  const wsB = (await admin<{ id: string }>(`select id from workspaces where org_id = $1`, [orgB]))[0].id
  for (let i = 0; i < 4; i++) {
    await as(U.ownerB, `insert into invitations (org_id, workspace_id, email, role) values ($1, $2, $3, 'worker')`, [orgB, wsB, `p${i}@meridian.test`])
  }
  await rejects(as(U.ownerB, `insert into invitations (org_id, workspace_id, email, role) values ($1, $2, 'p9@meridian.test', 'worker')`, [orgB, wsB]), /seats are in use/)

  // An expired trial falls back to Starter limits
  await admin(`update subscriptions set plan = 'scale', status = 'trialing', trial_ends_at = current_date - 1 where org_id = $1`, [orgB])
  assert.equal((await as<{ p: string }>(U.ownerB, `select org_plan($1) as p`, [orgB]))[0].p, 'starter')
  // Growth keeps scenarios available for Northstar
  await as(U.leadA, `insert into capacity_scenarios (org_id, name) values ($1, 'Growth scenario')`, [orgA])

  // Monitoring events: users write their own; only admins read them
  await as(U.workerA, `insert into client_events (org_id, user_id, level, source, message) values ($1, auth.uid(), 'error', 'ui', 'boom')`, [orgA])
  await rejects(as(U.workerA, `insert into client_events (org_id, user_id, level, source, message) values ($1, $2, 'error', 'ui', 'spoof')`, [orgA, U.pmA]), /row-level security/)
  assert.equal((await as(U.workerA, `select 1 from client_events`)).length, 0)
  assert.equal((await as(U.adminA, `select 1 from client_events`)).length, 1)
  await rejects(as(U.adminA, `select apply_retention(90)`), /Only an organization owner/)
  await as(U.ownerA, `select apply_retention(90)`)
})
