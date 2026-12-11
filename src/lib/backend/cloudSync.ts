/**
 * Supabase persistence for the WorkPulse engine.
 *
 * The engine keeps its in-memory model and business rules (for instant UI feedback). In Supabase mode:
 *  - data is loaded from Postgres, scoped by row-level security to the signed-in user's organization;
 *  - every committed change is diffed against the last synced copy and written row-by-row, so RLS,
 *    column grants and guard triggers in migrations 002/003 decide what is accepted;
 *  - privileged workflows (timesheet submit/review, scenario publish, intake conversion, member admin,
 *    invitation acceptance) go only through SECURITY DEFINER RPCs, never through direct table writes;
 *  - any rejected write rolls the client back to the database's copy;
 *  - Realtime change events reload the data, giving cross-device and cross-user sync.
 */
import { toast } from 'sonner'
import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js'
import type { MemberProfile, WorkPulseDatabase } from '@/types'
import { createEmptyDatabase, workpulseEngine } from './workpulseStore'
import { hasPermission } from '../domain/permissions'

type CollectionKey = Exclude<keyof WorkPulseDatabase, 'schema_version'>
type Row = Record<string, unknown> & { id: string }
/** rw: insert/update/delete; insert: new rows only (later changes happen in RPCs); read: never written by the client. */
type WriteMode = 'rw' | 'insert' | 'update' | 'read' | 'self'

interface Mapping {
  key: CollectionKey
  table: string
  mode: WriteMode
  /** Explicit column list where some columns are not readable by every role (see migration 005). */
  columns?: string
  toRow?: (r: Row) => Row
  fromRow?: (r: Row) => Row
}

const rename = (from: string, to: string) => (r: Row): Row => {
  if (!(from in r)) return r
  const { [from]: v, ...rest } = r
  return { ...rest, [to]: v } as Row
}

// Ordered parents-first: inserts run in this order, deletes in reverse.
export const MAPPINGS: Mapping[] = [
  { key: 'organizations', table: 'organizations', mode: 'update' },
  { key: 'workspaces', table: 'workspaces', mode: 'rw' },
  { key: 'teams', table: 'teams', mode: 'rw' },
  {
    key: 'members', table: 'profiles', mode: 'self',
    columns: 'id,full_name,email,role,team_id,created_at,org_id,workspace_id,client_id,job_title,skills,weekly_capacity_hours,timezone,active,version',
  },
  { key: 'clients', table: 'clients', mode: 'rw' },
  { key: 'invitations', table: 'invitations', mode: 'rw' },
  { key: 'holidays', table: 'holidays', mode: 'rw', toRow: rename('date', 'holiday_date'), fromRow: rename('holiday_date', 'date') },
  { key: 'time_off', table: 'time_off', mode: 'rw' },
  { key: 'portfolios', table: 'portfolios', mode: 'rw' },
  { key: 'templates', table: 'project_templates', mode: 'rw' },
  { key: 'rate_cards', table: 'rate_cards', mode: 'rw' },
  { key: 'billable_codes', table: 'billable_codes', mode: 'rw' },
  { key: 'intake_requests', table: 'intake_requests', mode: 'rw' },
  { key: 'projects', table: 'projects', mode: 'rw' },
  { key: 'phases', table: 'project_phases', mode: 'rw' },
  { key: 'milestones', table: 'milestones', mode: 'rw' },
  { key: 'work_items', table: 'tasks', mode: 'rw', toRow: rename('assignee_id', 'owner_id'), fromRow: rename('owner_id', 'assignee_id') },
  { key: 'risks_issues', table: 'risks_issues', mode: 'rw' },
  { key: 'status_updates', table: 'project_status_updates', mode: 'rw' },
  {
    key: 'allocations', table: 'capacity_allocations', mode: 'rw',
    columns: 'id,org_id,project_id,user_id,placeholder_role,week_start,hours,allocation_type,notes,version',
  },
  { key: 'scenarios', table: 'capacity_scenarios', mode: 'rw' },
  { key: 'timesheets', table: 'timesheets', mode: 'insert' },
  { key: 'time_entries', table: 'time_entries', mode: 'rw' },
  { key: 'active_timers', table: 'active_timers', mode: 'rw' },
  { key: 'notifications', table: 'notifications', mode: 'rw' },
  { key: 'saved_views', table: 'saved_views', mode: 'rw' },
  { key: 'audit_logs', table: 'audit_logs', mode: 'read' },
  { key: 'integrations', table: 'integration_connections', mode: 'rw' },
  { key: 'automation_rules', table: 'automation_rules', mode: 'rw' },
  { key: 'automation_runs', table: 'automation_runs', mode: 'insert' },
  { key: 'documents', table: 'project_documents', mode: 'rw' },
  { key: 'subscriptions', table: 'subscriptions', mode: 'read' },
  { key: 'client_events', table: 'client_events', mode: 'insert' },
]

/** Profile columns a member may change on their own row (matches the column grant in 003). */
const SELF_PROFILE_COLUMNS = ['full_name', 'timezone', 'job_title']
/** Columns the database owns: never sent from the browser. */
const SERVER_COLUMNS = new Set(['created_at', 'updated_at', 'token'])

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

export interface RowChange {
  table: string
  op: 'insert' | 'update' | 'delete' | 'notify'
  id: string
  values?: Row | Partial<Row>
}

/** Pure diff between two copies of the data, honouring each table's write mode. Exported for tests. */
export function diffDatabases(before: WorkPulseDatabase, after: WorkPulseDatabase, selfId: string | null): RowChange[] {
  const inserts: RowChange[] = []
  const updates: RowChange[] = []
  const deletes: RowChange[] = []
  for (const m of MAPPINGS) {
    if (m.mode === 'read') continue
    const prev = new Map((before[m.key] as unknown as Row[]).map((r) => [r.id, r]))
    const nextRows = after[m.key] as unknown as Row[]
    const nextIds = new Set<string>()
    for (const row of nextRows) {
      nextIds.add(row.id)
      const old = prev.get(row.id)
      if (!old) {
        if (m.key === 'notifications' && row.recipient_id !== selfId) {
          inserts.push({ table: m.table, op: 'notify', id: row.id, values: row })
          continue
        }
        if (m.mode === 'rw' || m.mode === 'insert') {
          const mapped = m.toRow ? m.toRow(row) : row
          const values = Object.fromEntries(Object.entries(mapped).filter(([k]) => !SERVER_COLUMNS.has(k))) as Row
          inserts.push({ table: m.table, op: 'insert', id: row.id, values })
        }
        continue
      }
      if (same(old, row)) continue
      if (m.mode === 'insert') continue
      const a = m.toRow ? m.toRow(old) : old
      const b = m.toRow ? m.toRow(row) : row
      let changed = Object.keys(b).filter((k) => k !== 'id' && !SERVER_COLUMNS.has(k) && !same(a[k], b[k]))
      if (m.mode === 'self') {
        if (row.id !== selfId) continue
        changed = changed.filter((k) => SELF_PROFILE_COLUMNS.includes(k))
      }
      if (changed.length === 0) continue
      updates.push({ table: m.table, op: 'update', id: row.id, values: Object.fromEntries(changed.map((k) => [k, b[k] ?? null])) })
    }
    if (m.mode === 'rw') {
      for (const id of prev.keys()) if (!nextIds.has(id)) deletes.push({ table: m.table, op: 'delete', id })
    }
  }
  return [...inserts, ...updates, ...deletes.reverse()]
}

/** Build the engine's data shape from rows the database returned. Exported for tests. */
export function buildDatabase(rowsByTable: Record<string, Row[]>): WorkPulseDatabase {
  const db = createEmptyDatabase()
  for (const m of MAPPINGS) {
    const rows = rowsByTable[m.table] ?? []
    ;(db[m.key] as unknown as Row[]) = rows.map((r) => (m.fromRow ? m.fromRow(r) : r))
  }
  return db
}

class CloudSync {
  private sb: SupabaseClient | null = null
  private userId: string | null = null
  private synced: WorkPulseDatabase = createEmptyDatabase()
  private queue: Promise<void> = Promise.resolve()
  private suppress = 0
  private channel: RealtimeChannel | null = null
  private reloadTimer: ReturnType<typeof setTimeout> | null = null
  private pending = 0
  private installed = false

  /** Load the signed-in user's organization. Returns the member profile, or null when they have no organization yet. */
  async start(sb: SupabaseClient, userId: string): Promise<MemberProfile | null> {
    this.sb = sb
    this.userId = userId
    this.install()
    const member = await this.hydrate('cloud_login')
    this.subscribeRealtime()
    return member
  }

  async stop(): Promise<void> {
    if (this.channel && this.sb) await this.sb.removeChannel(this.channel)
    this.channel = null
    this.userId = null
    this.synced = createEmptyDatabase()
    workpulseEngine.loadExternalDatabase(createEmptyDatabase(), null, 'cloud_logout')
  }

  async hydrate(reason = 'cloud_sync'): Promise<MemberProfile | null> {
    const sb = this.sb
    if (!sb || !this.userId) return null
    const results = await Promise.all(
      MAPPINGS.map(async (m) => {
        const { data, error } = await sb.from(m.table).select(m.columns ?? '*').limit(20000)
        if (error) throw new Error(`Could not load ${m.table}: ${error.message}`)
        return [m.table, (data ?? []) as unknown as Row[]] as const
      })
    )
    const db = buildDatabase(Object.fromEntries(results))
    const me = db.members.find((m) => m.id === this.userId && m.active && m.org_id)
    await this.mergeFinanceRates(db, me ?? null)
    this.synced = structuredClone(db)
    workpulseEngine.loadExternalDatabase(db, me ? me.id : null, reason)
    return me ?? null
  }

  /** Rates are not selectable directly; finance roles receive them from finance_rates(), others see zero. */
  private async mergeFinanceRates(db: WorkPulseDatabase, me: MemberProfile | null) {
    for (const m of db.members) {
      m.internal_cost_rate ??= 0
      m.default_bill_rate ??= 0
    }
    if (!me || !hasPermission(me.role, 'finance.view')) return
    const rates = await this.rpc<{ members: Row[]; allocations: Row[] }>('finance_rates', {})
    const memberRates = new Map(rates.members.map((r) => [r.id, r]))
    const allocRates = new Map(rates.allocations.map((r) => [r.id, r]))
    for (const m of db.members) Object.assign(m, memberRates.get(m.id) ?? {})
    for (const a of db.allocations) Object.assign(a, allocRates.get(a.id) ?? {})
  }

  async rpc<T = unknown>(fn: string, args: Record<string, unknown>): Promise<T> {
    if (!this.sb) throw new Error('Not connected to the database.')
    const { data, error } = await this.sb.rpc(fn, args)
    if (error) throw new Error(error.message)
    return data as T
  }

  /** Resolves once every queued write has reached the database. */
  flush(): Promise<void> {
    return this.queue
  }

  get busy(): boolean {
    return this.pending > 0
  }

  private onCommit = (reason: string) => {
    if (!this.userId) return
    const current = workpulseEngine.exportDatabase()
    if (this.suppress > 0) {
      // Change made optimistically by an RPC-backed action: the RPC is the write.
      this.synced = current
      return
    }
    const changes = diffDatabases(this.synced, current, this.userId)
    this.synced = current
    if (changes.length === 0) return
    this.enqueue(async () => {
      const sb = this.sb!
      for (const c of changes) {
        const q = sb.from(c.table)
        if (c.op === 'notify') {
          const n = c.values as Row
          const { error } = await sb.rpc('notify_member', { p_recipient: n.recipient_id, p_category: n.category, p_title: n.title, p_body: n.body, p_link: n.link_to })
          if (error) throw new Error(`${reason}: ${error.message}`)
          continue
        }
        const { error } =
          c.op === 'insert'
            ? await q.insert(c.values!)
            : c.op === 'update'
              ? await q.update(c.values!).eq('id', c.id)
              : await q.delete().eq('id', c.id)
        if (error) throw new Error(`${reason}: ${error.message}`)
      }
    })
  }

  private enqueue(work: () => Promise<void>) {
    this.pending++
    this.queue = this.queue
      .then(work)
      .catch(async (err: Error) => {
        toast.error('Change not saved', { description: err.message })
        try {
          await this.hydrate('cloud_rollback')
        } catch {
          // keep the local copy; the next successful load will correct it
        }
      })
      .finally(() => {
        this.pending--
      })
  }

  /** Runs the engine's own validation and optimistic update, then performs the real write through an RPC. */
  private routeToRpc<A extends unknown[], R>(local: (...args: A) => R, remote: (...args: A) => Promise<unknown>) {
    return (...args: A): R => {
      this.suppress++
      let result: R
      try {
        result = local(...args)
      } finally {
        this.suppress--
      }
      this.enqueue(async () => {
        await remote(...args)
        await this.hydrate('cloud_rpc')
      })
      return result
    }
  }

  private install() {
    if (this.installed) return
    this.installed = true
    const e = workpulseEngine
    e.setCommitHook(this.onCommit)
    e.submitTimesheet = this.routeToRpc(e.submitTimesheet.bind(e), (_a, week) => this.rpc('submit_timesheet', { p_week_start: week }))
    e.reviewTimesheet = this.routeToRpc(e.reviewTimesheet.bind(e), (_a, id, action, comment) =>
      this.rpc('review_timesheet', { p_timesheet: id, p_action: action, p_comment: comment ?? '' })
    )
    e.publishScenario = this.routeToRpc(e.publishScenario.bind(e), (_a, id, note) => this.rpc('publish_scenario', { p_scenario: id, p_note: note ?? null }))
    e.convertIntakeToProject = this.routeToRpc(e.convertIntakeToProject.bind(e), (_a, id, o) =>
      this.rpc('convert_intake_to_project', {
        p_intake: id,
        p_team_id: o?.team_id ?? null,
        p_code: o?.code ?? null,
        p_client_visible: o?.client_visible ?? false,
        p_assign_member: o?.assign_member_id ?? null,
        p_weekly_hours: o?.weekly_hours ?? null,
      })
    )
    e.updateMemberAdmin = this.routeToRpc(e.updateMemberAdmin.bind(e), (_a, id, p) =>
      this.rpc('admin_update_member', {
        p_member: id,
        p_role: p.role ?? null,
        p_active: p.active ?? null,
        p_team_id: p.team_id ?? null,
        p_clear_team: p.team_id === null,
        p_job_title: p.job_title ?? null,
        p_weekly_capacity_hours: p.weekly_capacity_hours ?? null,
        p_internal_cost_rate: p.internal_cost_rate ?? null,
        p_default_bill_rate: p.default_bill_rate ?? null,
      })
    )
  }

  private subscribeRealtime() {
    if (!this.sb || this.channel) return
    this.channel = this.sb
      .channel('workpulse-sync')
      .on('postgres_changes', { event: '*', schema: 'public' }, () => this.scheduleReload())
      .subscribe()
  }

  private scheduleReload() {
    if (this.reloadTimer) clearTimeout(this.reloadTimer)
    this.reloadTimer = setTimeout(() => {
      if (this.busy) return this.scheduleReload()
      this.hydrate('realtime_sync').catch(() => undefined)
    }, 700)
  }
}

export const cloudSync = new CloudSync()
