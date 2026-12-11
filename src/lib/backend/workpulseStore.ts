import type {
  ActiveTimer,
  AutomationRule,
  AutomationRun,
  AutomationTrigger,
  ClientEvent,
  IntegrationConnection,
  IntegrationProvider,
  PlanId,
  ProjectDocument,
  Subscription,
  AuditLogEntry,
  BillingModel,
  CapacityAllocation,
  CapacityScenario,
  Client,
  Holiday,
  IntakeRequest,
  Invitation,
  MemberProfile,
  Milestone,
  NotificationItem,
  Organization,
  OrganizationSettings,
  OrgRole,
  Portfolio,
  Priority,
  Project,
  ProjectHealth,
  ProjectPhase,
  ProjectStatus,
  ProjectStatusUpdate,
  RateCard,
  RiskIssue,
  SavedView,
  SessionContext,
  TaskStatus,
  Team,
  TimeEntry,
  TimeOff,
  Timesheet,
  WorkItem,
  WorkPulseDatabase,
  Workspace,
} from '../../types'
import {
  assertCanAccessTeamOrProject,
  assertPermission,
  assertSameOrg,
  ConflictError,
  filterMilestonesForActor,
  filterProjectsForActor,
  filterStatusUpdatesForActor,
  filterTimeEntriesForActor,
  filterWorkItemsForActor,
  InvalidInvitationError,
  PermissionDeniedError,
  ROLE_LABELS,
  SaveFailureError,
  ValidationError,
} from '../domain/permissions'
import { addDaysIso, getMondayOfWeek } from '../domain/capacity'
import { assertTimeEntryEditable, assertValidTimesheetTransition, computeActiveTimerSeconds } from '../domain/timesheets'
import { createSeedDatabase, hashLocalPassword } from './seedData'
import { activeBackendMode } from '../supabase'
import { FEATURE_LABELS, getEntitlements, PLANS, type Feature } from '../domain/plans'

const DB_STORAGE_KEY = 'workpulse_commercial_db_v2'
const SESSION_STORAGE_KEY = 'workpulse_session_member_id_v2'
const BROADCAST_CHANNEL = 'workpulse-realtime-sync-v2'

function genId(prefix: string): string {
  // UUIDs so that records created in the browser are valid primary keys in Supabase.
  if (typeof globalThis.crypto?.randomUUID === 'function') return globalThis.crypto.randomUUID()
  const rand = Math.random().toString(36).slice(2, 10)
  return `${prefix}-${Date.now().toString(36)}-${rand}`
}

export function createEmptyDatabase(): WorkPulseDatabase {
  return {
    schema_version: 2, accounts: [], organizations: [], workspaces: [], teams: [], members: [], invitations: [],
    holidays: [], time_off: [], clients: [], portfolios: [], templates: [], intake_requests: [], projects: [],
    phases: [], milestones: [], work_items: [], risks_issues: [], status_updates: [], allocations: [], scenarios: [],
    billable_codes: [], active_timers: [], time_entries: [], timesheets: [], rate_cards: [], notifications: [],
    saved_views: [], audit_logs: [], integrations: [], automation_rules: [], automation_runs: [], documents: [],
    subscriptions: [], client_events: [],
  }
}

/** Older saved data (before integrations/subscriptions existed) gains the new empty collections. */
export function normalizeDatabase(db: WorkPulseDatabase): WorkPulseDatabase {
  const empty = createEmptyDatabase()
  for (const key of Object.keys(empty) as (keyof WorkPulseDatabase)[]) {
    if (key !== 'schema_version' && !Array.isArray(db[key])) (db as unknown as Record<string, unknown>)[key] = []
  }
  return db
}

export type CommitHook = (reason: string) => void

function nowIso(): string {
  return new Date().toISOString()
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

class MemoryStorage implements StorageLike {
  private map = new Map<string, string>()
  getItem(k: string) { return this.map.get(k) ?? null }
  setItem(k: string, v: string) { this.map.set(k, v) }
  removeItem(k: string) { this.map.delete(k) }
}

export type SyncListener = (event: { reason: string; timestamp: number }) => void

export class WorkPulseEngine {
  private storage: StorageLike
  private db: WorkPulseDatabase
  private listeners = new Set<SyncListener>()
  private channel: BroadcastChannel | null = null
  private simulateNextSaveFailure = false
  private commitHook: CommitHook | null = null

  constructor(options?: { storage?: StorageLike; initialDb?: WorkPulseDatabase; enableBroadcast?: boolean }) {
    this.storage = options?.storage ?? (typeof window !== 'undefined' && window.localStorage ? window.localStorage : new MemoryStorage())
    if (options?.initialDb) {
      this.db = normalizeDatabase(structuredClone(options.initialDb))
      this.persist('init', false)
    } else {
      this.db = this.loadFromStorage()
    }

    if ((options?.enableBroadcast ?? true) && typeof window !== 'undefined') {
      if ('BroadcastChannel' in window) {
        try {
          this.channel = new BroadcastChannel(BROADCAST_CHANNEL)
          this.channel.onmessage = (ev) => {
            this.db = this.loadFromStorage()
            this.emit(ev.data?.reason ?? 'remote_sync')
          }
        } catch {
          this.channel = null
        }
      }
      window.addEventListener('storage', (ev) => {
        if (ev.key === DB_STORAGE_KEY) {
          this.db = this.loadFromStorage()
          this.emit('storage_sync')
        }
      })
    }
  }

  private loadFromStorage(): WorkPulseDatabase {
    const raw = this.storage.getItem(DB_STORAGE_KEY)
    if (raw) {
      try {
        const parsed = JSON.parse(raw) as WorkPulseDatabase
        if (parsed && parsed.schema_version === 2 && Array.isArray(parsed.organizations)) {
          return normalizeDatabase(parsed)
        }
      } catch {
        // fall through to seed
      }
    }
    const seeded = createSeedDatabase()
    this.storage.setItem(DB_STORAGE_KEY, JSON.stringify(seeded))
    return seeded
  }

  private persist(reason: string, broadcast = true): void {
    this.storage.setItem(DB_STORAGE_KEY, JSON.stringify(this.db))
    this.commitHook?.(reason)
    this.emit(reason)
    if (broadcast && this.channel) {
      try {
        this.channel.postMessage({ reason, timestamp: Date.now() })
      } catch {
        // ignore closed channel
      }
    }
  }

  private emit(reason: string): void {
    const evt = { reason, timestamp: Date.now() }
    this.listeners.forEach((fn) => fn(evt))
  }

  /** Cloud mode: called after every committed change so it can be written to Supabase. */
  setCommitHook(hook: CommitHook | null): void {
    this.commitHook = hook
  }

  /** Read-only deep copy of the current data (used by the cloud sync to diff changes). */
  exportDatabase(): WorkPulseDatabase {
    return structuredClone(this.db)
  }

  /** Cloud mode: replace local data with the authoritative copy loaded from Supabase. */
  loadExternalDatabase(db: WorkPulseDatabase, sessionMemberId: string | null, reason = 'cloud_sync'): void {
    this.db = db
    this.storage.setItem(DB_STORAGE_KEY, JSON.stringify(db))
    if (sessionMemberId) this.storage.setItem(SESSION_STORAGE_KEY, sessionMemberId)
    else this.storage.removeItem(SESSION_STORAGE_KEY)
    this.emit(reason)
  }

  subscribe(fn: SyncListener): () => void {
    this.listeners.add(fn)
    return () => { this.listeners.delete(fn) }
  }

  setSimulatedSaveFailure(enabled: boolean): void {
    this.simulateNextSaveFailure = enabled
  }

  isSimulatedSaveFailureEnabled(): boolean {
    return this.simulateNextSaveFailure
  }

  private checkSimulatedFailure(): void {
    if (this.simulateNextSaveFailure) {
      this.simulateNextSaveFailure = false
      throw new SaveFailureError()
    }
  }

  resetDemoData(): void {
    this.db = createSeedDatabase()
    this.persist('reset_demo_data')
  }

  exportSnapshotJson(actor: MemberProfile): string {
    assertPermission(actor, 'admin.manage_org', 'Only organization administrators can export a workspace snapshot.')
    const orgId = actor.org_id
    const scoped: Partial<WorkPulseDatabase> = {
      schema_version: this.db.schema_version,
      organizations: this.db.organizations.filter((o) => o.id === orgId),
      workspaces: this.db.workspaces.filter((w) => w.org_id === orgId),
      teams: this.db.teams.filter((t) => t.org_id === orgId),
      members: this.db.members.filter((m) => m.org_id === orgId),
      clients: this.db.clients.filter((c) => c.org_id === orgId),
      portfolios: this.db.portfolios.filter((p) => p.org_id === orgId),
      projects: this.db.projects.filter((p) => p.org_id === orgId),
      milestones: this.db.milestones.filter((m) => m.org_id === orgId),
      work_items: this.db.work_items.filter((w) => w.org_id === orgId),
      allocations: this.db.allocations.filter((a) => a.org_id === orgId),
      timesheets: this.db.timesheets.filter((t) => t.org_id === orgId),
      time_entries: this.db.time_entries.filter((t) => t.org_id === orgId),
      audit_logs: this.db.audit_logs.filter((a) => a.org_id === orgId),
    }
    return JSON.stringify(scoped, null, 2)
  }

  private addAudit(actor: MemberProfile, action: string, entityType: string, entityId: string, details: string): void {
    const entry: AuditLogEntry = {
      id: genId('aud'),
      org_id: actor.org_id,
      actor_id: actor.id,
      actor_name: actor.full_name,
      action,
      entity_type: entityType,
      entity_id: entityId,
      details,
      created_at: nowIso(),
    }
    this.db.audit_logs.unshift(entry)
  }

  private notify(orgId: string, recipientId: string, category: NotificationItem['category'], title: string, body: string, linkTo: string): void {
    this.db.notifications.unshift({
      id: genId('nt'),
      org_id: orgId,
      recipient_id: recipientId,
      category,
      title,
      body,
      link_to: linkTo,
      read: false,
      created_at: nowIso(),
    })
  }

  // ==================== AUTH, SIGNUP, WORKSPACE CREATION & INVITES ====================

  getPersistedSession(): SessionContext | null {
    const memberId = this.storage.getItem(SESSION_STORAGE_KEY)
    if (!memberId) return null
    return this.getSessionByMemberId(memberId)
  }

  getSessionByMemberId(memberId: string): SessionContext | null {
    const member = this.db.members.find((m) => m.id === memberId && m.active)
    if (!member) return null
    const organization = this.db.organizations.find((o) => o.id === member.org_id)
    if (!organization) return null
    return { accountId: member.id, member, organization }
  }

  listDemoPersonas(): { member: MemberProfile; orgName: string }[] {
    return this.db.members
      .filter((m) => m.active)
      .map((member) => ({
        member,
        orgName: this.db.organizations.find((o) => o.id === member.org_id)?.name ?? 'Unknown Org',
      }))
  }

  login(email: string, password: string): SessionContext {
    const normalized = email.trim().toLowerCase()
    const account = this.db.accounts.find((a) => a.email.toLowerCase() === normalized)
    if (!account) {
      throw new ValidationError('No account found for that email address. Check the spelling or create a workspace.')
    }
    if (account.password_hash !== hashLocalPassword(password)) {
      throw new ValidationError('Incorrect password. Please try again or use password recovery.')
    }
    const member = this.db.members.find((m) => m.id === account.id)
    if (!member) {
      throw new PermissionDeniedError('This account is not linked to an active organization membership.')
    }
    if (!member.active) {
      throw new PermissionDeniedError('Your access to this workspace has been revoked by an administrator.')
    }
    const organization = this.db.organizations.find((o) => o.id === member.org_id)!
    this.storage.setItem(SESSION_STORAGE_KEY, member.id)
    this.emit('auth_login')
    return { accountId: account.id, member, organization }
  }

  switchSessionMember(memberId: string): SessionContext {
    const ctx = this.getSessionByMemberId(memberId)
    if (!ctx) throw new PermissionDeniedError('Selected member account is inactive or unavailable.')
    this.storage.setItem(SESSION_STORAGE_KEY, memberId)
    this.emit('auth_switch')
    return ctx
  }

  logout(): void {
    this.storage.removeItem(SESSION_STORAGE_KEY)
    this.emit('auth_logout')
  }

  /**
   * Public signup NEVER allows self-selecting Worker/Manager in an existing org.
   * It provisions a brand new isolated Organization & Workspace with the user as org_owner.
   */
  signupWorkspaceOwner(input: { full_name: string; email: string; password: string; org_name: string; workspace_name?: string }): SessionContext {
    this.checkSimulatedFailure()
    const email = input.email.trim().toLowerCase()
    if (!input.full_name.trim() || input.full_name.trim().length < 2) throw new ValidationError('Full name must be at least 2 characters.')
    if (!email.includes('@')) throw new ValidationError('Enter a valid work email address.')
    if (input.password.length < 8) throw new ValidationError('Password must be at least 8 characters.')
    if (!input.org_name.trim() || input.org_name.trim().length < 2) throw new ValidationError('Organization name is required.')
    if (this.db.accounts.some((a) => a.email.toLowerCase() === email)) {
      throw new ValidationError('An account with this email already exists. Log in instead or ask an admin to invite you.')
    }

    const userId = genId('user')
    const orgId = genId('org')
    const wsId = genId('ws')
    const teamId = genId('team')
    const createdAt = nowIso()

    const org: Organization = {
      id: orgId,
      name: input.org_name.trim(),
      slug: input.org_name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + userId.slice(-4),
      settings: {
        timezone: 'America/New_York',
        working_days: [1, 2, 3, 4, 5],
        default_weekly_hours: 40,
        currency: 'USD',
        retention_days: 730,
        notifications_enabled: true,
        require_timesheet_notes: false,
      },
      created_at: createdAt,
      version: 1,
    }
    const ws: Workspace = {
      id: wsId,
      org_id: orgId,
      name: (input.workspace_name || 'Main Delivery Workspace').trim(),
      description: 'Primary operational workspace',
      created_at: createdAt,
    }
    const team: Team = {
      id: teamId,
      org_id: orgId,
      workspace_id: wsId,
      name: 'Core Delivery',
      lead_id: userId,
      created_at: createdAt,
    }
    const member: MemberProfile = {
      id: userId,
      org_id: orgId,
      workspace_id: wsId,
      team_id: teamId,
      client_id: null,
      full_name: input.full_name.trim(),
      email,
      role: 'org_owner',
      job_title: 'Organization Owner',
      skills: ['Operations'],
      weekly_capacity_hours: 40,
      internal_cost_rate: 110,
      default_bill_rate: 200,
      timezone: 'America/New_York',
      active: true,
      created_at: createdAt,
      version: 1,
    }

    this.db.accounts.push({ id: userId, email, password_hash: hashLocalPassword(input.password), full_name: member.full_name, created_at: createdAt })
    this.db.organizations.push(org)
    this.db.workspaces.push(ws)
    this.db.teams.push(team)
    this.db.members.push(member)
    this.db.billable_codes.push(
      { id: genId('bc'), org_id: orgId, code: 'BILL-STD', label: 'Standard Billable Delivery', billable: true, rate_multiplier: 1.0 },
      { id: genId('bc'), org_id: orgId, code: 'INT-OPS', label: 'Internal Operations', billable: false, rate_multiplier: 0.0 }
    )
    this.addAudit(member, 'organization.created', 'organization', orgId, `Provisioned organization "${org.name}" and workspace "${ws.name}"`)
    this.storage.setItem(SESSION_STORAGE_KEY, member.id)
    this.persist('org_created')
    return { accountId: userId, member, organization: org }
  }

  inspectInvitation(token: string): { invitation: Invitation; orgName: string; teamName: string | null; valid: boolean; reason?: string } {
    const clean = token.trim()
    const inv = this.db.invitations.find((i) => i.token === clean)
    if (!inv) {
      throw new InvalidInvitationError('Invitation link is invalid or could not be found.')
    }
    const orgName = this.db.organizations.find((o) => o.id === inv.org_id)?.name ?? 'Unknown Organization'
    const teamName = inv.team_id ? this.db.teams.find((t) => t.id === inv.team_id)?.name ?? null : null
    if (inv.status === 'revoked') {
      return { invitation: inv, orgName, teamName, valid: false, reason: 'This invitation was revoked by an administrator.' }
    }
    if (inv.status === 'accepted') {
      return { invitation: inv, orgName, teamName, valid: false, reason: 'This invitation has already been accepted.' }
    }
    if (inv.status === 'expired' || new Date(inv.expires_at).getTime() < Date.now()) {
      return { invitation: inv, orgName, teamName, valid: false, reason: 'This invitation has expired. Ask an administrator for a new invite.' }
    }
    return { invitation: inv, orgName, teamName, valid: true }
  }

  createInvitation(
    actor: MemberProfile,
    input: { email: string; role: OrgRole; team_id: string | null; client_id?: string | null; expires_in_days?: number }
  ): Invitation {
    this.checkSimulatedFailure()
    assertPermission(actor, 'admin.invite', 'Only organization owners and admins can send workspace invitations.')
    if (input.role !== 'client_guest') this.assertSeatAvailable(actor.org_id)
    else this.assertFeature(actor.org_id, 'client_portal')
    const email = input.email.trim().toLowerCase()
    if (!email.includes('@')) throw new ValidationError('Enter a valid email address for the invitee.')
    if (input.role === 'client_guest' && !input.client_id) {
      throw new ValidationError('Client guest invitations must specify a client.')
    }
    const ws = this.db.workspaces.find((w) => w.org_id === actor.org_id)
    if (!ws) throw new ValidationError('Workspace not found for organization.')
    if (input.team_id) {
      const team = this.db.teams.find((t) => t.id === input.team_id)
      if (!team) throw new ValidationError('Selected team does not exist.')
      assertSameOrg(actor, team.org_id)
    }

    const days = input.expires_in_days ?? 7
    const expiresDate = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
    const inv: Invitation = {
      id: genId('inv'),
      org_id: actor.org_id,
      workspace_id: ws.id,
      team_id: input.team_id,
      client_id: input.client_id ?? null,
      email,
      role: input.role,
      token: `wp-inv-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
      status: 'pending',
      invited_by: actor.id,
      expires_at: expiresDate,
      accepted_at: null,
      created_at: nowIso(),
    }
    this.db.invitations.unshift(inv)
    this.addAudit(actor, 'invitation.created', 'invitation', inv.id, `Invited ${email} as ${ROLE_LABELS[input.role]}`)
    this.persist('invitation_created')
    return inv
  }

  revokeInvitation(actor: MemberProfile, invitationId: string): void {
    this.checkSimulatedFailure()
    assertPermission(actor, 'admin.invite')
    const inv = this.db.invitations.find((i) => i.id === invitationId)
    if (!inv) throw new ValidationError('Invitation not found.')
    assertSameOrg(actor, inv.org_id)
    inv.status = 'revoked'
    this.addAudit(actor, 'invitation.revoked', 'invitation', inv.id, `Revoked invite for ${inv.email}`)
    this.persist('invitation_revoked')
  }

  acceptInvitation(token: string, input: { full_name: string; password: string; job_title?: string }): SessionContext {
    this.checkSimulatedFailure()
    const info = this.inspectInvitation(token)
    if (!info.valid) {
      throw new InvalidInvitationError(info.reason ?? 'Invitation cannot be accepted.')
    }
    if (input.full_name.trim().length < 2) throw new ValidationError('Enter your full name (min 2 characters).')
    if (input.password.length < 8) throw new ValidationError('Choose a password with at least 8 characters.')

    const inv = info.invitation
    const existingAccount = this.db.accounts.find((a) => a.email.toLowerCase() === inv.email.toLowerCase())
    if (existingAccount) {
      throw new ValidationError('An account with this email already exists.')
    }

    const userId = genId('user')
    const createdAt = nowIso()
    const member: MemberProfile = {
      id: userId,
      org_id: inv.org_id,
      workspace_id: inv.workspace_id,
      team_id: inv.team_id,
      client_id: inv.client_id,
      full_name: input.full_name.trim(),
      email: inv.email,
      role: inv.role,
      job_title: input.job_title?.trim() || ROLE_LABELS[inv.role],
      skills: [],
      weekly_capacity_hours: inv.role === 'client_guest' ? 0 : 40,
      internal_cost_rate: inv.role === 'client_guest' ? 0 : 85,
      default_bill_rate: inv.role === 'client_guest' ? 0 : 165,
      timezone: this.db.organizations.find((o) => o.id === inv.org_id)?.settings.timezone ?? 'America/New_York',
      active: true,
      created_at: createdAt,
      version: 1,
    }
    this.db.accounts.push({ id: userId, email: inv.email, password_hash: hashLocalPassword(input.password), full_name: member.full_name, created_at: createdAt })
    this.db.members.push(member)
    inv.status = 'accepted'
    inv.accepted_at = createdAt
    this.addAudit(member, 'invitation.accepted', 'invitation', inv.id, `${member.email} joined as ${ROLE_LABELS[inv.role]}`)
    this.storage.setItem(SESSION_STORAGE_KEY, member.id)
    this.persist('invitation_accepted')
    const org = this.db.organizations.find((o) => o.id === inv.org_id)!
    return { accountId: userId, member, organization: org }
  }

  requestPasswordRecovery(email: string): { accepted: boolean; message: string } {
    const clean = email.trim().toLowerCase()
    if (!clean.includes('@')) throw new ValidationError('Enter a valid email address.')
    return {
      accepted: true,
      message: 'In Local Demo Mode, SMTP email delivery is not configured. In Supabase Cloud mode, supabase.auth.resetPasswordForEmail() sends a live recovery link. Demo accounts use password "password123".',
    }
  }

  // ==================== SCOPED READ SNAPSHOT (TENANT & ROLE ENFORCED) ====================

  getWorkspaceData(actor: MemberProfile) {
    const org = this.db.organizations.find((o) => o.id === actor.org_id)
    if (!org) throw new PermissionDeniedError('Organization not found.')

    const projects = filterProjectsForActor(actor, this.db.projects)
    const visibleProjectIds = new Set(projects.map((p) => p.id))
    const isClientGuest = actor.role === 'client_guest'
    const canViewFinance = ['org_owner', 'admin', 'delivery_lead', 'finance_reviewer'].includes(actor.role)

    const members = isClientGuest
      ? this.db.members.filter((m) => m.id === actor.id)
      : this.db.members
          .filter((m) => m.org_id === actor.org_id)
          .map((m) =>
            canViewFinance
              ? m
              : { ...m, internal_cost_rate: 0, default_bill_rate: 0 } // redact financial rates for non-finance roles!
          )

    return {
      organization: org,
      workspaces: isClientGuest ? [] : this.db.workspaces.filter((w) => w.org_id === actor.org_id),
      teams: isClientGuest ? [] : this.db.teams.filter((t) => t.org_id === actor.org_id),
      members,
      invitations: ['org_owner', 'admin'].includes(actor.role)
        ? this.db.invitations.filter((i) => i.org_id === actor.org_id)
        : [],
      holidays: this.db.holidays.filter((h) => h.org_id === actor.org_id),
      time_off: isClientGuest ? [] : this.db.time_off.filter((t) => t.org_id === actor.org_id),
      clients: isClientGuest
        ? this.db.clients.filter((c) => c.org_id === actor.org_id && c.id === actor.client_id)
        : this.db.clients.filter((c) => c.org_id === actor.org_id),
      portfolios: isClientGuest ? [] : this.db.portfolios.filter((p) => p.org_id === actor.org_id),
      templates: isClientGuest ? [] : this.db.templates.filter((t) => t.org_id === actor.org_id),
      intake_requests: isClientGuest ? [] : this.db.intake_requests.filter((r) => r.org_id === actor.org_id),
      projects,
      phases: this.db.phases.filter((ph) => ph.org_id === actor.org_id && visibleProjectIds.has(ph.project_id)),
      milestones: filterMilestonesForActor(actor, this.db.milestones, visibleProjectIds),
      work_items: filterWorkItemsForActor(actor, this.db.work_items, visibleProjectIds),
      risks_issues: isClientGuest ? [] : this.db.risks_issues.filter((r) => r.org_id === actor.org_id && visibleProjectIds.has(r.project_id)),
      status_updates: filterStatusUpdatesForActor(actor, this.db.status_updates, visibleProjectIds),
      allocations: isClientGuest
        ? []
        : this.db.allocations
            .filter((a) => a.org_id === actor.org_id)
            .map((a) => (canViewFinance ? a : { ...a, cost_rate_override: null, bill_rate_override: null })),
      scenarios: ['org_owner', 'admin', 'delivery_lead', 'project_manager', 'finance_reviewer'].includes(actor.role)
        ? this.db.scenarios.filter((s) => s.org_id === actor.org_id)
        : [],
      billable_codes: isClientGuest ? [] : this.db.billable_codes.filter((b) => b.org_id === actor.org_id),
      active_timer: this.db.active_timers.find((t) => t.org_id === actor.org_id && t.user_id === actor.id) ?? null,
      time_entries: filterTimeEntriesForActor(actor, this.db.time_entries, visibleProjectIds),
      timesheets: isClientGuest
        ? []
        : actor.role === 'worker'
          ? this.db.timesheets.filter((ts) => ts.org_id === actor.org_id && ts.user_id === actor.id)
          : this.db.timesheets.filter((ts) => ts.org_id === actor.org_id),
      rate_cards: canViewFinance ? this.db.rate_cards.filter((rc) => rc.org_id === actor.org_id) : [],
      notifications: this.db.notifications.filter((n) => n.org_id === actor.org_id && n.recipient_id === actor.id),
      saved_views: this.db.saved_views.filter((sv) => sv.org_id === actor.org_id && sv.user_id === actor.id),
      audit_logs: ['org_owner', 'admin', 'finance_reviewer'].includes(actor.role)
        ? this.db.audit_logs.filter((a) => a.org_id === actor.org_id)
        : [],
      integrations: ['org_owner', 'admin', 'delivery_lead'].includes(actor.role) ? this.db.integrations.filter((c) => c.org_id === actor.org_id) : [],
      automation_rules: ['org_owner', 'admin', 'delivery_lead'].includes(actor.role) ? this.db.automation_rules.filter((r) => r.org_id === actor.org_id) : [],
      automation_runs: ['org_owner', 'admin', 'delivery_lead'].includes(actor.role) ? this.db.automation_runs.filter((r) => r.org_id === actor.org_id) : [],
      documents: this.db.documents.filter(
        (d) => d.org_id === actor.org_id && visibleProjectIds.has(d.project_id) && (!isClientGuest || d.client_visible)
      ),
      subscription: this.db.subscriptions.find((x) => x.org_id === actor.org_id) ?? null,
      entitlements: getEntitlements(this.db.subscriptions.find((x) => x.org_id === actor.org_id)),
      client_events: ['org_owner', 'admin'].includes(actor.role) ? this.db.client_events.filter((e) => e.org_id === actor.org_id) : [],
    }
  }

  /** Strict direct record fetch — enforces tenant isolation and client guest boundaries */
  getProjectById(actor: MemberProfile, projectId: string): Project {
    const project = this.db.projects.find((p) => p.id === projectId)
    if (!project) throw new ValidationError('Project not found.')
    assertSameOrg(actor, project.org_id)
    if (actor.role === 'client_guest' && (!project.client_visible || project.client_id !== actor.client_id)) {
      throw new PermissionDeniedError('This project is not published to your client portal.')
    }
    return project
  }

  // ==================== PLANS & ENTITLEMENTS ====================

  getSubscription(orgId: string): Subscription | undefined {
    return this.db.subscriptions.find((x) => x.org_id === orgId)
  }

  getEntitlementsFor(orgId: string) {
    return getEntitlements(this.getSubscription(orgId))
  }

  private assertFeature(orgId: string, feature: Feature): void {
    const ent = this.getEntitlementsFor(orgId)
    if (!ent.has(feature)) {
      throw new PermissionDeniedError(`${FEATURE_LABELS[feature]} is not included in the ${ent.plan.name} plan. An owner can upgrade under Subscription.`)
    }
  }

  private assertSeatAvailable(orgId: string): void {
    const ent = this.getEntitlementsFor(orgId)
    if (ent.seats === null) return
    const used =
      this.db.members.filter((m) => m.org_id === orgId && m.active && m.role !== 'client_guest').length +
      this.db.invitations.filter((i) => i.org_id === orgId && i.status === 'pending' && i.role !== 'client_guest').length
    if (used >= ent.seats) {
      throw new ValidationError(`All ${ent.seats} seats on the ${ent.plan.name} plan are in use (including pending invitations). Add seats or upgrade under Subscription.`)
    }
  }

  private assertProjectCapacity(orgId: string): void {
    const ent = this.getEntitlementsFor(orgId)
    if (ent.plan.maxActiveProjects === null) return
    const active = this.db.projects.filter((p) => p.org_id === orgId && (p.status === 'active' || p.status === 'planning')).length
    if (active >= ent.plan.maxActiveProjects) {
      throw new ValidationError(`The ${ent.plan.name} plan allows ${ent.plan.maxActiveProjects} active projects. Complete a project or upgrade under Subscription.`)
    }
  }

  /**
   * Local demo billing: changes the plan without any payment. With Supabase, plan changes go through the
   * billing Edge Function (Stripe Checkout, test mode until live keys are approved) and the webhook updates the row.
   */
  changePlanDemo(actor: MemberProfile, plan: PlanId, interval: 'month' | 'year', seats: number): Subscription {
    this.checkSimulatedFailure()
    if (actor.role !== 'org_owner') throw new PermissionDeniedError('Only an organization owner can change the subscription.')
    const def = PLANS[plan]
    if (!Number.isInteger(seats) || seats < 1) throw new ValidationError('Seats must be a whole number of at least 1.')
    if (def.maxSeats !== null && seats > def.maxSeats) throw new ValidationError(`The ${def.name} plan supports up to ${def.maxSeats} seats.`)
    const used = this.db.members.filter((m) => m.org_id === actor.org_id && m.active && m.role !== 'client_guest').length
    if (seats < used) throw new ValidationError(`You have ${used} active members; choose at least ${used} seats or deactivate members first.`)
    let sub = this.getSubscription(actor.org_id)
    if (!sub) {
      sub = {
        id: genId('sub'), org_id: actor.org_id, plan, status: 'active', billing_interval: interval, seats, trial_ends_at: null,
        current_period_end: null, provider: 'none', provider_customer_id: null, provider_mode: null, created_at: nowIso(), version: 1,
      }
      this.db.subscriptions.push(sub)
    }
    const previous = `${sub.plan}/${sub.seats}`
    Object.assign(sub, {
      plan, billing_interval: interval, seats, status: 'active',
      trial_ends_at: null, current_period_end: addDaysIso(nowIso().slice(0, 10), interval === 'year' ? 365 : 30), version: sub.version + 1,
    })
    this.addAudit(actor, 'subscription.changed', 'subscription', sub.id, `Plan ${previous} -> ${plan}/${seats} (${interval}, demo billing, no payment taken)`)
    this.persist('subscription_changed')
    return sub
  }

  // ==================== INTEGRATIONS ====================

  private assertOrgAdmin(actor: MemberProfile, what: string): void {
    if (!['org_owner', 'admin'].includes(actor.role)) throw new PermissionDeniedError(`Only organization owners and admins can manage ${what}.`)
  }

  saveIntegration(actor: MemberProfile, provider: IntegrationProvider, settings: IntegrationConnection['settings'], status: 'configured' | 'pending_authorization' | 'disabled' = 'configured'): IntegrationConnection {
    this.checkSimulatedFailure()
    this.assertOrgAdmin(actor, 'integrations')
    this.assertFeature(actor.org_id, provider === 'xero' || provider === 'quickbooks' ? 'accounting_sync' : 'integrations')
    for (const [k, v] of Object.entries(settings)) {
      if (/secret|token|password|api[_-]?key/i.test(k)) throw new ValidationError(`"${k}" looks like a credential. Secrets are stored server-side by the connection flow, never in settings.`)
      if (typeof v === 'string' && v.length > 500) throw new ValidationError(`Setting "${k}" is too long.`)
    }
    if (provider === 'webhook') {
      const url = String(settings.url ?? '')
      if (!/^https:\/\/[^\s/$.?#].[^\s]*$/i.test(url)) throw new ValidationError('Webhook URL must be an https:// address.')
    }
    let conn = this.db.integrations.find((c) => c.org_id === actor.org_id && c.provider === provider)
    if (!conn) {
      conn = {
        id: genId('int'), org_id: actor.org_id, provider, status, settings, connected_by: null, connected_at: null,
        last_sync_at: null, last_error: null, created_at: nowIso(), version: 1,
      }
      this.db.integrations.push(conn)
    } else {
      // A connection that was authorised stays connected when only settings change.
      Object.assign(conn, { settings, status: conn.status === 'connected' && status === 'configured' ? 'connected' : status, version: conn.version + 1 })
    }
    this.addAudit(actor, 'integration.saved', 'integration', conn.id, `${provider}: ${conn.status}`)
    this.persist('integration_saved')
    return conn
  }

  removeIntegration(actor: MemberProfile, connectionId: string): void {
    this.checkSimulatedFailure()
    this.assertOrgAdmin(actor, 'integrations')
    const conn = this.db.integrations.find((c) => c.id === connectionId)
    if (!conn) throw new ValidationError('Integration not found.')
    assertSameOrg(actor, conn.org_id)
    this.db.integrations = this.db.integrations.filter((c) => c.id !== connectionId)
    this.addAudit(actor, 'integration.removed', 'integration', connectionId, `Disconnected ${conn.provider}`)
    this.persist('integration_removed')
  }

  // ==================== AUTOMATION ====================

  saveAutomationRule(actor: MemberProfile, input: Pick<AutomationRule, 'name' | 'trigger' | 'conditions' | 'actions' | 'enabled'> & { id?: string }): AutomationRule {
    this.checkSimulatedFailure()
    this.assertOrgAdmin(actor, 'automation')
    this.assertFeature(actor.org_id, 'automation')
    if (!input.name.trim()) throw new ValidationError('Give the rule a name.')
    if (input.actions.length === 0) throw new ValidationError('Add at least one action.')
    for (const a of input.actions) {
      if (a.type === 'webhook' && !this.db.integrations.some((c) => c.id === a.target && c.org_id === actor.org_id && c.provider === 'webhook')) {
        throw new ValidationError('Choose a configured webhook integration for the webhook action.')
      }
      if (a.type === 'notify_user' && !this.db.members.some((m) => m.id === a.target && m.org_id === actor.org_id)) {
        throw new ValidationError('Choose a member of this organization to notify.')
      }
    }
    if (input.id) {
      const rule = this.db.automation_rules.find((r) => r.id === input.id)
      if (!rule) throw new ValidationError('Rule not found.')
      assertSameOrg(actor, rule.org_id)
      Object.assign(rule, { name: input.name.trim(), trigger: input.trigger, conditions: input.conditions, actions: input.actions, enabled: input.enabled, version: rule.version + 1 })
      this.addAudit(actor, 'automation.updated', 'automation_rule', rule.id, `Updated rule "${rule.name}"`)
      this.persist('automation_saved')
      return rule
    }
    const ent = this.getEntitlementsFor(actor.org_id)
    if (this.db.automation_rules.filter((r) => r.org_id === actor.org_id).length >= ent.plan.maxAutomationRules) {
      throw new ValidationError(`The ${ent.plan.name} plan allows ${ent.plan.maxAutomationRules} automation rules.`)
    }
    const rule: AutomationRule = {
      id: genId('auto'), org_id: actor.org_id, name: input.name.trim(), trigger: input.trigger, conditions: input.conditions,
      actions: input.actions, enabled: input.enabled, run_count: 0, last_run_at: null, created_by: actor.id, created_at: nowIso(), version: 1,
    }
    this.db.automation_rules.push(rule)
    this.addAudit(actor, 'automation.created', 'automation_rule', rule.id, `Created rule "${rule.name}"`)
    this.persist('automation_saved')
    return rule
  }

  deleteAutomationRule(actor: MemberProfile, ruleId: string): void {
    this.checkSimulatedFailure()
    this.assertOrgAdmin(actor, 'automation')
    const rule = this.db.automation_rules.find((r) => r.id === ruleId)
    if (!rule) throw new ValidationError('Rule not found.')
    assertSameOrg(actor, rule.org_id)
    this.db.automation_rules = this.db.automation_rules.filter((r) => r.id !== ruleId)
    this.addAudit(actor, 'automation.deleted', 'automation_rule', ruleId, `Deleted rule "${rule.name}"`)
    this.persist('automation_deleted')
  }

  /** Evaluates enabled rules for an event. Runs inside the triggering change, so it is saved atomically with it. */
  private runAutomations(actor: MemberProfile, trigger: AutomationTrigger, ctx: { subject: string; projectId?: string; fields?: Record<string, string> }): void {
    const ent = this.getEntitlementsFor(actor.org_id)
    if (!ent.has('automation')) return
    const rules = this.db.automation_rules.filter((r) => r.org_id === actor.org_id && r.enabled && r.trigger === trigger)
    for (const rule of rules) {
      const fields = { actor: actor.full_name, subject: ctx.subject, ...(ctx.fields ?? {}) }
      const matches = rule.conditions.every((c) => {
        const v = String((fields as Record<string, string>)[c.field] ?? '')
        if (c.op === 'equals') return v === c.value
        if (c.op === 'not_equals') return v !== c.value
        if (c.op === 'contains') return v.toLowerCase().includes(c.value.toLowerCase())
        return Number(v) > Number(c.value)
      })
      const record = (status: AutomationRun['status'], detail: string) => {
        this.db.automation_runs.push({ id: genId('run'), org_id: actor.org_id, rule_id: rule.id, trigger, status, detail, created_at: nowIso() })
        if (this.db.automation_runs.length > 500) this.db.automation_runs.splice(0, this.db.automation_runs.length - 500)
      }
      if (!matches) {
        record('skipped', 'Conditions not met')
        continue
      }
      const render = (t: string) => t.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => String((fields as Record<string, string>)[k] ?? ''))
      const details: string[] = []
      let queued = false
      for (const action of rule.actions) {
        const text = render(action.message || `${rule.name}: ${ctx.subject}`)
        const link = ctx.projectId ? `/projects/${ctx.projectId}` : trigger.startsWith('timesheet') ? '/timesheets' : '/'
        let recipients: string[] = []
        if (action.type === 'notify_role') recipients = this.db.members.filter((m) => m.org_id === actor.org_id && m.active && m.role === action.target).map((m) => m.id)
        else if (action.type === 'notify_user') recipients = [action.target]
        else if (action.type === 'notify_project_manager') {
          const pm = this.db.projects.find((p) => p.id === ctx.projectId)?.manager_id
          recipients = pm ? [pm] : []
        } else if (action.type === 'webhook') {
          queued = true
          details.push('webhook queued for server delivery')
        }
        recipients.filter((id) => id !== actor.id).forEach((id) => this.notify(actor.org_id, id, 'schedule_change', rule.name, text, link))
        if (recipients.length) details.push(`notified ${recipients.length}`)
      }
      rule.run_count += 1
      rule.last_run_at = nowIso()
      record(queued ? 'queued' : 'success', details.join('; ') || 'No recipients')
    }
  }

  // ==================== DOCUMENTS ====================

  addDocument(actor: MemberProfile, input: Pick<ProjectDocument, 'project_id' | 'name' | 'mime_type' | 'size_bytes' | 'storage_path' | 'client_visible'>): ProjectDocument {
    this.checkSimulatedFailure()
    if (actor.role === 'client_guest') throw new PermissionDeniedError('Client guests cannot upload documents.')
    this.assertFeature(actor.org_id, 'documents')
    const project = this.db.projects.find((p) => p.id === input.project_id)
    if (!project) throw new ValidationError('Project not found.')
    assertSameOrg(actor, project.org_id)
    if (input.size_bytes > 50 * 1024 * 1024) throw new ValidationError('Files must be 50 MB or smaller.')
    if (!input.name.trim()) throw new ValidationError('File name is required.')
    const doc: ProjectDocument = { id: genId('doc'), org_id: actor.org_id, uploaded_by: actor.id, created_at: nowIso(), version: 1, ...input, name: input.name.trim() }
    this.db.documents.push(doc)
    this.addAudit(actor, 'document.uploaded', 'project_document', doc.id, `Uploaded "${doc.name}" to ${project.code}`)
    this.persist('document_added')
    return doc
  }

  updateDocument(actor: MemberProfile, docId: string, patch: Pick<ProjectDocument, 'client_visible'>): ProjectDocument {
    this.checkSimulatedFailure()
    const doc = this.db.documents.find((d) => d.id === docId)
    if (!doc) throw new ValidationError('Document not found.')
    assertSameOrg(actor, doc.org_id)
    if (doc.uploaded_by !== actor.id && !['org_owner', 'admin', 'delivery_lead', 'project_manager'].includes(actor.role)) {
      throw new PermissionDeniedError('Only the uploader or a project manager can change this document.')
    }
    if (patch.client_visible) this.assertFeature(actor.org_id, 'client_portal')
    Object.assign(doc, patch, { version: doc.version + 1 })
    this.addAudit(actor, 'document.updated', 'project_document', doc.id, `client_visible=${doc.client_visible} on "${doc.name}"`)
    this.persist('document_updated')
    return doc
  }

  deleteDocument(actor: MemberProfile, docId: string): ProjectDocument {
    this.checkSimulatedFailure()
    const doc = this.db.documents.find((d) => d.id === docId)
    if (!doc) throw new ValidationError('Document not found.')
    assertSameOrg(actor, doc.org_id)
    if (doc.uploaded_by !== actor.id && !['org_owner', 'admin', 'delivery_lead', 'project_manager'].includes(actor.role)) {
      throw new PermissionDeniedError('Only the uploader or a project manager can delete this document.')
    }
    this.db.documents = this.db.documents.filter((d) => d.id !== docId)
    this.addAudit(actor, 'document.deleted', 'project_document', doc.id, `Deleted "${doc.name}"`)
    this.persist('document_deleted')
    return doc
  }

  // ==================== GOVERNANCE & MONITORING ====================

  /** Full export of one organization's data (owners and admins) for portability and backups. Credentials are excluded. */
  exportOrganizationData(actor: MemberProfile): Record<string, unknown> {
    this.assertOrgAdmin(actor, 'data exports')
    const org = actor.org_id
    const out: Record<string, unknown> = { exported_at: nowIso(), exported_by: actor.email, format: 'workpulse-export-v1' }
    for (const [key, rows] of Object.entries(this.db)) {
      if (!Array.isArray(rows) || key === 'accounts') continue
      out[key] = (rows as { org_id?: string; id?: string }[]).filter((r) => (key === 'organizations' ? r.id === org : r.org_id === org))
    }
    this.addAudit(actor, 'governance.export', 'organization', org, 'Exported organization data')
    this.persist('governance_export')
    return out
  }

  /** Removes time entries and notifications older than the retention window (owners only). Approved time is kept for finance. */
  applyRetentionPolicy(actor: MemberProfile, days: number): { removedNotifications: number; removedEvents: number } {
    this.checkSimulatedFailure()
    if (actor.role !== 'org_owner') throw new PermissionDeniedError('Only an organization owner can apply data retention.')
    if (!Number.isInteger(days) || days < 30) throw new ValidationError('Retention must be at least 30 days.')
    const cutoff = new Date(Date.now() - days * 86400000).toISOString()
    const beforeN = this.db.notifications.length
    const beforeE = this.db.client_events.length
    this.db.notifications = this.db.notifications.filter((n) => n.org_id !== actor.org_id || n.created_at >= cutoff)
    this.db.client_events = this.db.client_events.filter((e) => e.org_id !== actor.org_id || e.created_at >= cutoff)
    const result = { removedNotifications: beforeN - this.db.notifications.length, removedEvents: beforeE - this.db.client_events.length }
    this.addAudit(actor, 'governance.retention', 'organization', actor.org_id, `Applied ${days}-day retention: ${result.removedNotifications} notifications, ${result.removedEvents} events removed`)
    this.persist('governance_retention')
    return result
  }

  logClientEvent(orgId: string, userId: string | null, level: ClientEvent['level'], source: string, message: string, context: ClientEvent['context'] = {}): void {
    if (!this.db.organizations.some((o) => o.id === orgId)) return
    this.db.client_events.push({ id: genId('evt'), org_id: orgId, user_id: userId, level, source: source.slice(0, 80), message: message.slice(0, 500), context, created_at: nowIso() })
    if (this.db.client_events.length > 300) this.db.client_events.splice(0, this.db.client_events.length - 300)
    this.persist('client_event')
  }

  // ==================== ADMIN: WORKSPACES, TEAMS, MEMBERS, SETTINGS ====================

  createWorkspace(actor: MemberProfile, input: { name: string; description: string }): Workspace {
    this.checkSimulatedFailure()
    assertPermission(actor, 'admin.manage_org')
    if (!input.name.trim()) throw new ValidationError('Workspace name is required.')
    const ws: Workspace = {
      id: genId('ws'),
      org_id: actor.org_id,
      name: input.name.trim(),
      description: input.description.trim(),
      created_at: nowIso(),
    }
    this.db.workspaces.push(ws)
    this.addAudit(actor, 'workspace.created', 'workspace', ws.id, `Created workspace "${ws.name}"`)
    this.persist('workspace_created')
    return ws
  }

  createTeam(actor: MemberProfile, input: { name: string; workspace_id: string; lead_id: string | null }): Team {
    this.checkSimulatedFailure()
    assertPermission(actor, 'admin.manage_members')
    if (!input.name.trim()) throw new ValidationError('Team name is required.')
    const ws = this.db.workspaces.find((w) => w.id === input.workspace_id)
    if (!ws) throw new ValidationError('Workspace not found.')
    assertSameOrg(actor, ws.org_id)
    const team: Team = {
      id: genId('team'),
      org_id: actor.org_id,
      workspace_id: ws.id,
      name: input.name.trim(),
      lead_id: input.lead_id,
      created_at: nowIso(),
    }
    this.db.teams.push(team)
    this.addAudit(actor, 'team.created', 'team', team.id, `Created team "${team.name}"`)
    this.persist('team_created')
    return team
  }

  updateMemberAdmin(
    actor: MemberProfile,
    memberId: string,
    patch: Partial<Pick<MemberProfile, 'role' | 'team_id' | 'job_title' | 'skills' | 'weekly_capacity_hours' | 'internal_cost_rate' | 'default_bill_rate' | 'active'>>
  ): MemberProfile {
    this.checkSimulatedFailure()
    assertPermission(actor, 'admin.manage_members')
    const target = this.db.members.find((m) => m.id === memberId)
    if (!target) throw new ValidationError('Member not found.')
    assertSameOrg(actor, target.org_id)
    if (target.id === actor.id && patch.active === false) {
      throw new ValidationError('You cannot deactivate your own admin account.')
    }
    if (target.id === actor.id && patch.role !== undefined && patch.role !== target.role) {
      throw new PermissionDeniedError('You cannot change your own role. Ask another organization owner.')
    }
    if (patch.role !== undefined && !(patch.role in ROLE_LABELS)) {
      throw new ValidationError('Unknown role.')
    }
    const PRIVILEGED: OrgRole[] = ['org_owner', 'admin']
    const roleChanging = patch.role !== undefined && patch.role !== target.role
    if (actor.role !== 'org_owner') {
      if (target.role === 'org_owner') {
        throw new PermissionDeniedError('Only an organization owner can modify another owner.')
      }
      if (roleChanging && (PRIVILEGED.includes(patch.role as OrgRole) || PRIVILEGED.includes(target.role))) {
        throw new PermissionDeniedError('Only an organization owner can grant or remove Owner or Admin roles.')
      }
    }
    if (roleChanging && (patch.role === 'client_guest' || target.role === 'client_guest')) {
      throw new ValidationError('Client guest access is tied to a specific client. Revoke this member and send a new invitation instead.')
    }
    const losesOwner = target.role === 'org_owner' && ((roleChanging && patch.role !== 'org_owner') || patch.active === false)
    if (losesOwner) {
      const otherOwners = this.db.members.filter((m) => m.org_id === target.org_id && m.role === 'org_owner' && m.active && m.id !== target.id)
      if (otherOwners.length === 0) {
        throw new ValidationError('An organization must keep at least one active owner.')
      }
    }
    const prevRole = target.role
    const prevTeam = target.team_id
    Object.assign(target, patch, { version: target.version + 1 })
    const summary: string[] = []
    if (patch.role && patch.role !== prevRole) summary.push(`role ${prevRole} -> ${patch.role}`)
    if (patch.team_id !== undefined && patch.team_id !== prevTeam) summary.push(`team moved`)
    if (patch.active === false) summary.push(`access revoked`)
    this.addAudit(actor, 'member.updated', 'member', target.id, `Updated ${target.full_name}: ${summary.join(', ') || 'profile settings'}`)
    this.persist('member_updated')
    return target
  }

  updateOwnProfile(actor: MemberProfile, patch: { full_name?: string; timezone?: string; job_title?: string }): MemberProfile {
    this.checkSimulatedFailure()
    const target = this.db.members.find((m) => m.id === actor.id)
    if (!target) throw new ValidationError('Profile not found.')
    if (patch.full_name !== undefined) {
      if (patch.full_name.trim().length < 2) throw new ValidationError('Name must be at least 2 characters.')
      target.full_name = patch.full_name.trim()
      const acct = this.db.accounts.find((a) => a.id === actor.id)
      if (acct) acct.full_name = target.full_name
    }
    if (patch.timezone) target.timezone = patch.timezone
    if (patch.job_title) target.job_title = patch.job_title.trim()
    target.version += 1
    this.persist('profile_updated')
    return target
  }

  updateOrganizationSettings(actor: MemberProfile, patch: Partial<OrganizationSettings>, expectedVersion?: number): Organization {
    this.checkSimulatedFailure()
    assertPermission(actor, 'admin.manage_org')
    const org = this.db.organizations.find((o) => o.id === actor.org_id)!
    if (expectedVersion !== undefined && org.version !== expectedVersion) {
      throw new ConflictError('Organization settings were modified by another admin. Reload and retry.', expectedVersion, org.version)
    }
    org.settings = { ...org.settings, ...patch }
    org.version += 1
    this.addAudit(actor, 'org.settings_updated', 'organization', org.id, `Updated org settings (${Object.keys(patch).join(', ')})`)
    this.persist('org_settings_updated')
    return org
  }

  addHoliday(actor: MemberProfile, input: { name: string; date: string; hours: number }): Holiday {
    this.checkSimulatedFailure()
    assertPermission(actor, 'admin.manage_org')
    const h: Holiday = { id: genId('hol'), org_id: actor.org_id, name: input.name.trim(), date: input.date, hours: input.hours }
    this.db.holidays.push(h)
    this.addAudit(actor, 'holiday.added', 'holiday', h.id, `Added holiday "${h.name}" on ${h.date}`)
    this.persist('holiday_added')
    return h
  }

  addTimeOff(actor: MemberProfile, input: { user_id: string; type: TimeOff['type']; start_date: string; end_date: string; hours_per_day: number; notes: string }): TimeOff {
    this.checkSimulatedFailure()
    if (input.user_id !== actor.id) {
      assertPermission(actor, 'admin.manage_members')
    }
    if (input.end_date < input.start_date) throw new ValidationError('End date must be on or after start date.')
    const target = this.db.members.find((m) => m.id === input.user_id)
    if (!target) throw new ValidationError('Member not found.')
    assertSameOrg(actor, target.org_id)
    const entry: TimeOff = {
      id: genId('pto'),
      org_id: actor.org_id,
      user_id: input.user_id,
      type: input.type,
      start_date: input.start_date,
      end_date: input.end_date,
      hours_per_day: input.hours_per_day,
      status: 'approved',
      notes: input.notes.trim(),
    }
    this.db.time_off.push(entry)
    this.addAudit(actor, 'time_off.recorded', 'time_off', entry.id, `Recorded ${entry.type} for ${target.full_name} (${entry.start_date} to ${entry.end_date})`)
    this.persist('time_off_added')
    return entry
  }

  // ==================== CLIENTS, PORTFOLIOS, INTAKE & PROJECTS ====================

  createClient(actor: MemberProfile, input: { name: string; code: string; industry: string; primary_contact_name: string; primary_contact_email: string; portal_enabled: boolean }): Client {
    this.checkSimulatedFailure()
    assertPermission(actor, 'project.create')
    if (!input.name.trim()) throw new ValidationError('Client name is required.')
    const client: Client = {
      id: genId('client'),
      org_id: actor.org_id,
      name: input.name.trim(),
      code: input.code.trim().toUpperCase() || input.name.trim().slice(0, 3).toUpperCase(),
      industry: input.industry.trim(),
      primary_contact_name: input.primary_contact_name.trim(),
      primary_contact_email: input.primary_contact_email.trim(),
      portal_enabled: input.portal_enabled,
      created_at: nowIso(),
    }
    this.db.clients.push(client)
    this.addAudit(actor, 'client.created', 'client', client.id, `Added client "${client.name}"`)
    this.persist('client_created')
    return client
  }

  createPortfolio(actor: MemberProfile, input: { name: string; program_name: string; description: string }): Portfolio {
    this.checkSimulatedFailure()
    assertPermission(actor, 'project.create')
    const ws = this.db.workspaces.find((w) => w.org_id === actor.org_id)!
    const p: Portfolio = {
      id: genId('port'),
      org_id: actor.org_id,
      workspace_id: ws.id,
      name: input.name.trim(),
      program_name: input.program_name.trim(),
      owner_id: actor.id,
      description: input.description.trim(),
      created_at: nowIso(),
    }
    this.db.portfolios.push(p)
    this.persist('portfolio_created')
    return p
  }

  createIntakeRequest(
    actor: MemberProfile,
    input: {
      title: string
      summary: string
      client_id: string
      portfolio_id: string
      requester_name: string
      priority: Priority
      estimated_budget: number
      billing_model: BillingModel
      desired_start_date: string
      desired_end_date: string
      template_id: string | null
    }
  ): IntakeRequest {
    this.checkSimulatedFailure()
    assertPermission(actor, 'intake.create')
    if (!input.title.trim()) throw new ValidationError('Intake title is required.')
    if (input.desired_end_date < input.desired_start_date) throw new ValidationError('Desired end date must be after start date.')
    const ws = this.db.workspaces.find((w) => w.org_id === actor.org_id)!
    const req: IntakeRequest = {
      id: genId('inq'),
      org_id: actor.org_id,
      workspace_id: ws.id,
      client_id: input.client_id,
      portfolio_id: input.portfolio_id,
      title: input.title.trim(),
      summary: input.summary.trim(),
      requester_name: input.requester_name.trim() || actor.full_name,
      owner_id: actor.id,
      priority: input.priority,
      status: 'new',
      estimated_budget: input.estimated_budget,
      billing_model: input.billing_model,
      desired_start_date: input.desired_start_date,
      desired_end_date: input.desired_end_date,
      template_id: input.template_id,
      converted_project_id: null,
      created_at: nowIso(),
      version: 1,
    }
    this.db.intake_requests.unshift(req)
    this.addAudit(actor, 'intake.created', 'intake_request', req.id, `Created intake request "${req.title}"`)
    this.runAutomations(actor, 'intake_created', { subject: input.title, fields: { priority: input.priority } })
    this.persist('intake_created')
    return req
  }

  triageIntakeRequest(actor: MemberProfile, intakeId: string, patch: { status?: IntakeRequest['status']; priority?: Priority; owner_id?: string | null }): IntakeRequest {
    this.checkSimulatedFailure()
    assertPermission(actor, 'intake.triage')
    const req = this.db.intake_requests.find((r) => r.id === intakeId)
    if (!req) throw new ValidationError('Intake request not found.')
    assertSameOrg(actor, req.org_id)
    if (req.status === 'converted') {
      throw new ValidationError('This request has already been converted into a project and can no longer be triaged.')
    }
    if (patch.status === 'converted') {
      throw new ValidationError('Use "Convert to Project" to convert a request; its status cannot be set directly.')
    }
    Object.assign(req, patch, { version: req.version + 1 })
    this.addAudit(actor, 'intake.triaged', 'intake_request', req.id, `Updated "${req.title}" -> status=${req.status}, priority=${req.priority}`)
    this.persist('intake_triaged')
    return req
  }

  convertIntakeToProject(
    actor: MemberProfile,
    intakeId: string,
    options?: { team_id?: string | null; code?: string; client_visible?: boolean; assign_member_id?: string | null; weekly_hours?: number }
  ): { project: Project; milestones: Milestone[]; workItems: WorkItem[]; allocations: CapacityAllocation[] } {
    this.checkSimulatedFailure()
    assertPermission(actor, 'intake.convert')
    const req = this.db.intake_requests.find((r) => r.id === intakeId)
    if (!req) throw new ValidationError('Intake request not found.')
    assertSameOrg(actor, req.org_id)
    if (req.converted_project_id) throw new ValidationError('This intake request was already converted into a project.')
    this.assertProjectCapacity(actor.org_id)
    if (req.status !== 'approved') {
      throw new ValidationError(`Only approved requests can be converted (this one is "${req.status}"). Approve it first.`)
    }

    const client = this.db.clients.find((c) => c.id === req.client_id)
    const template = req.template_id ? this.db.templates.find((t) => t.id === req.template_id) : null
    const projId = genId('proj')
    const code = options?.code?.trim() || `${client?.code ?? 'PRJ'}-${Math.floor(100 + Math.random() * 899)}`

    const project: Project = {
      id: projId,
      org_id: actor.org_id,
      workspace_id: req.workspace_id,
      portfolio_id: req.portfolio_id,
      client_id: req.client_id,
      team_id: options?.team_id ?? this.db.teams.find((t) => t.org_id === actor.org_id)?.id ?? null,
      code,
      name: req.title,
      description: req.summary,
      status: 'active',
      health: 'on_track',
      billing_model: req.billing_model,
      budget_amount: req.estimated_budget,
      planned_hours: Math.max(80, Math.round(req.estimated_budget / 185)),
      default_bill_rate: 185,
      start_date: req.desired_start_date,
      end_date: req.desired_end_date,
      baseline_start_date: req.desired_start_date,
      baseline_end_date: req.desired_end_date,
      manager_id: req.owner_id ?? actor.id,
      client_visible: options?.client_visible ?? false,
      created_at: nowIso(),
      version: 1,
    }
    this.db.projects.unshift(project)

    const createdPhases: ProjectPhase[] = []
    const createdMilestones: Milestone[] = []
    const createdWorkItems: WorkItem[] = []
    const createdAllocations: CapacityAllocation[] = []

    const startMonday = getMondayOfWeek(req.desired_start_date)

    if (template) {
      let weekCursor = 0
      let prevMilestoneId: string | null = null
      template.default_phases.forEach((ph, idx) => {
        const phStart = addDaysIso(startMonday, weekCursor * 7)
        const phEnd = addDaysIso(startMonday, (weekCursor + ph.duration_weeks) * 7 - 3)
        const phase: ProjectPhase = {
          id: genId('ph'),
          org_id: actor.org_id,
          project_id: projId,
          name: ph.name,
          order_index: idx + 1,
          start_date: phStart,
          end_date: phEnd,
          baseline_end_date: phEnd,
        }
        this.db.phases.push(phase)
        createdPhases.push(phase)

        const ms: Milestone = {
          id: genId('ms'),
          org_id: actor.org_id,
          project_id: projId,
          phase_id: phase.id,
          title: ph.milestone_title,
          due_date: phEnd,
          baseline_due_date: phEnd,
          status: 'upcoming',
          depends_on_milestone_id: prevMilestoneId,
          client_published: false,
          deliverable_summary: `Deliverable for ${ph.name}`,
        }
        this.db.milestones.push(ms)
        createdMilestones.push(ms)
        prevMilestoneId = ms.id
        weekCursor += ph.duration_weeks
      })

      template.default_tasks.forEach((t) => {
        const phase = createdPhases[t.phase_index] ?? createdPhases[0]
        const wi: WorkItem = {
          id: genId('wi'),
          org_id: actor.org_id,
          project_id: projId,
          phase_id: phase?.id ?? null,
          team_id: project.team_id,
          title: t.title,
          description: `Generated from template "${template.name}"`,
          assignee_id: options?.assign_member_id ?? null,
          placeholder_role: options?.assign_member_id ? null : template.default_roles[0]?.role_label ?? 'Engineer',
          status: 'todo',
          priority: t.priority,
          estimated_hours: t.estimated_hours,
          due_date: phase?.end_date ?? req.desired_end_date,
          completed_at: null,
          blocker_reason: null,
          depends_on_task_id: null,
          subtasks: [],
          comments: [],
          activity: [{ id: genId('ac'), actor_id: actor.id, actor_name: actor.full_name, action: 'Created from intake conversion', created_at: nowIso() }],
          client_published: false,
          created_at: nowIso(),
          version: 1,
        }
        this.db.work_items.unshift(wi)
        createdWorkItems.push(wi)
      })

      template.default_roles.forEach((r, idx) => {
        for (let w = 0; w < Math.min(r.weeks, 4); w++) {
          const alloc: CapacityAllocation = {
            id: genId('al'),
            org_id: actor.org_id,
            project_id: projId,
            user_id: idx === 0 && options?.assign_member_id ? options.assign_member_id : null,
            placeholder_role: idx === 0 && options?.assign_member_id ? null : r.role_label,
            week_start: addDaysIso(startMonday, w * 7),
            hours: idx === 0 && options?.weekly_hours ? options.weekly_hours : r.hours_per_week,
            allocation_type: 'soft',
            bill_rate_override: r.bill_rate,
            cost_rate_override: r.cost_rate,
            notes: `Initial demand from ${template.name}`,
            version: 1,
          }
          this.db.allocations.push(alloc)
          createdAllocations.push(alloc)
        }
      })
    } else if (options?.assign_member_id) {
      const alloc: CapacityAllocation = {
        id: genId('al'),
        org_id: actor.org_id,
        project_id: projId,
        user_id: options.assign_member_id,
        placeholder_role: null,
        week_start: startMonday,
        hours: options.weekly_hours ?? 20,
        allocation_type: 'hard',
        bill_rate_override: null,
        cost_rate_override: null,
        notes: 'Initial conversion booking',
        version: 1,
      }
      this.db.allocations.push(alloc)
      createdAllocations.push(alloc)
    }

    req.status = 'converted'
    req.converted_project_id = projId
    req.version += 1

    this.addAudit(actor, 'intake.converted', 'project', projId, `Converted intake "${req.title}" into project ${project.code} (${createdMilestones.length} milestones, ${createdWorkItems.length} work items)`)
    this.persist('intake_converted')
    return { project, milestones: createdMilestones, workItems: createdWorkItems, allocations: createdAllocations }
  }

  updateProject(
    actor: MemberProfile,
    projectId: string,
    patch: Partial<Pick<Project, 'name' | 'description' | 'status' | 'health' | 'billing_model' | 'budget_amount' | 'start_date' | 'end_date' | 'manager_id' | 'team_id' | 'client_visible'>>,
    expectedVersion?: number
  ): Project {
    this.checkSimulatedFailure()
    assertPermission(actor, 'project.edit')
    const proj = this.db.projects.find((p) => p.id === projectId)
    if (!proj) throw new ValidationError('Project not found.')
    assertSameOrg(actor, proj.org_id)
    if (expectedVersion !== undefined && proj.version !== expectedVersion) {
      throw new ConflictError(
        `Project "${proj.name}" was updated by another user (expected v${expectedVersion}, current v${proj.version}). Reload to review changes before saving.`,
        expectedVersion,
        proj.version
      )
    }
    if (patch.client_visible && !proj.client_visible) this.assertFeature(actor.org_id, 'client_portal')
    const prevHealth = proj.health
    Object.assign(proj, patch, { version: proj.version + 1 })
    this.addAudit(actor, 'project.updated', 'project', proj.id, `Updated project ${proj.code} (${Object.keys(patch).join(', ')})`)
    if (patch.health && patch.health !== prevHealth) {
      this.runAutomations(actor, 'project_health_changed', { subject: `${proj.code} ${proj.name}`, projectId: proj.id, fields: { health: patch.health, previous: prevHealth } })
    }
    this.persist('project_updated')
    return proj
  }

  createMilestone(
    actor: MemberProfile,
    input: { project_id: string; phase_id?: string | null; title: string; due_date: string; depends_on_milestone_id?: string | null; client_published?: boolean; deliverable_summary?: string }
  ): Milestone {
    this.checkSimulatedFailure()
    assertPermission(actor, 'project.edit')
    const proj = this.getProjectById(actor, input.project_id)
    if (!input.title.trim()) throw new ValidationError('Milestone title is required.')
    const ms: Milestone = {
      id: genId('ms'),
      org_id: actor.org_id,
      project_id: proj.id,
      phase_id: input.phase_id ?? null,
      title: input.title.trim(),
      due_date: input.due_date,
      baseline_due_date: input.due_date,
      status: 'upcoming',
      depends_on_milestone_id: input.depends_on_milestone_id ?? null,
      client_published: Boolean(input.client_published),
      deliverable_summary: input.deliverable_summary?.trim() ?? '',
    }
    this.db.milestones.push(ms)
    this.addAudit(actor, 'milestone.created', 'milestone', ms.id, `Added milestone "${ms.title}" to ${proj.code}`)
    this.persist('milestone_created')
    return ms
  }

  updateMilestone(actor: MemberProfile, milestoneId: string, patch: Partial<Pick<Milestone, 'title' | 'due_date' | 'status' | 'depends_on_milestone_id' | 'client_published' | 'deliverable_summary'>>): Milestone {
    this.checkSimulatedFailure()
    assertPermission(actor, 'project.edit')
    const ms = this.db.milestones.find((m) => m.id === milestoneId)
    if (!ms) throw new ValidationError('Milestone not found.')
    assertSameOrg(actor, ms.org_id)
    Object.assign(ms, patch)
    if (patch.client_published !== undefined) {
      this.addAudit(actor, 'milestone.client_visibility', 'milestone', ms.id, `Set client_published=${patch.client_published} on "${ms.title}"`)
    }
    if (patch.status === 'at_risk') this.runAutomations(actor, 'milestone_at_risk', { subject: ms.title, projectId: ms.project_id })
    this.persist('milestone_updated')
    return ms
  }

  // ==================== WORK ITEMS, SUBTASKS, COMMENTS, RISKS & STATUS UPDATES ====================

  createWorkItem(
    actor: MemberProfile,
    input: {
      project_id: string
      title: string
      description?: string | null
      assignee_id?: string | null
      placeholder_role?: string | null
      priority: Priority
      status?: TaskStatus
      estimated_hours: number
      due_date?: string | null
      blocker_reason?: string | null
      client_published?: boolean
    }
  ): WorkItem {
    this.checkSimulatedFailure()
    assertPermission(actor, 'work_item.create')
    const proj = this.getProjectById(actor, input.project_id)
    if (!input.title.trim()) throw new ValidationError('Work item title is required.')
    if (actor.role === 'worker' && input.assignee_id && input.assignee_id !== actor.id) {
      throw new PermissionDeniedError('Workers can create tasks assigned to themselves or unassigned.')
    }
    const wi: WorkItem = {
      id: genId('wi'),
      org_id: actor.org_id,
      project_id: proj.id,
      phase_id: null,
      team_id: proj.team_id,
      title: input.title.trim(),
      description: input.description ?? null,
      assignee_id: input.assignee_id ?? (actor.role === 'worker' ? actor.id : null),
      placeholder_role: input.placeholder_role ?? null,
      status: input.status ?? 'todo',
      priority: input.priority,
      estimated_hours: Math.max(0, input.estimated_hours),
      due_date: input.due_date ?? null,
      completed_at: input.status === 'completed' ? nowIso() : null,
      blocker_reason: input.blocker_reason ?? null,
      depends_on_task_id: null,
      subtasks: [],
      comments: [],
      activity: [{ id: genId('ac'), actor_id: actor.id, actor_name: actor.full_name, action: 'Created work item', created_at: nowIso() }],
      client_published: Boolean(input.client_published),
      created_at: nowIso(),
      version: 1,
    }
    this.db.work_items.unshift(wi)
    if (wi.assignee_id && wi.assignee_id !== actor.id) {
      this.notify(actor.org_id, wi.assignee_id, 'assignment', `Assigned: ${wi.title}`, `${actor.full_name} assigned you to "${wi.title}" on ${proj.name}.`, `/projects/${proj.id}`)
    }
    this.persist('work_item_created')
    return wi
  }

  updateWorkItem(
    actor: MemberProfile,
    workItemId: string,
    patch: Partial<Pick<WorkItem, 'title' | 'description' | 'assignee_id' | 'placeholder_role' | 'status' | 'priority' | 'estimated_hours' | 'due_date' | 'blocker_reason' | 'subtasks' | 'client_published'>>,
    expectedVersion?: number
  ): WorkItem {
    this.checkSimulatedFailure()
    const wi = this.db.work_items.find((w) => w.id === workItemId)
    if (!wi) throw new ValidationError('Work item not found.')
    assertSameOrg(actor, wi.org_id)
    if (actor.role === 'worker') {
      assertCanAccessTeamOrProject(actor, wi.team_id, wi.assignee_id)
      if (wi.assignee_id && wi.assignee_id !== actor.id) {
        throw new PermissionDeniedError('Workers can only edit work items assigned to themselves.')
      }
      if (patch.assignee_id !== undefined && patch.assignee_id !== null && patch.assignee_id !== actor.id) {
        throw new PermissionDeniedError('Workers can only assign work items to themselves.')
      }
      if (patch.client_published !== undefined && patch.client_published !== wi.client_published) {
        throw new PermissionDeniedError('Only project managers and delivery leads can publish work to the client portal.')
      }
    } else {
      assertPermission(actor, 'work_item.edit_any')
    }
    if (expectedVersion !== undefined && wi.version !== expectedVersion) {
      throw new ConflictError(
        `Work item "${wi.title}" was modified concurrently (expected v${expectedVersion}, current v${wi.version}). Refresh before saving.`,
        expectedVersion,
        wi.version
      )
    }

    const prevStatus = wi.status
    const prevAssignee = wi.assignee_id
    Object.assign(wi, patch, { version: wi.version + 1 })
    if (patch.status === 'completed' && prevStatus !== 'completed') {
      wi.completed_at = nowIso()
    } else if (patch.status && patch.status !== 'completed') {
      wi.completed_at = null
    }

    wi.activity.unshift({
      id: genId('ac'),
      actor_id: actor.id,
      actor_name: actor.full_name,
      action: patch.status && patch.status !== prevStatus ? `Changed status to ${patch.status}` : 'Updated work item details',
      created_at: nowIso(),
    })

    if (patch.assignee_id && patch.assignee_id !== prevAssignee && patch.assignee_id !== actor.id) {
      this.notify(actor.org_id, patch.assignee_id, 'assignment', `Task assigned: ${wi.title}`, `${actor.full_name} assigned "${wi.title}" to you.`, `/projects/${wi.project_id}`)
    }
    if (patch.status === 'blocked' && prevStatus !== 'blocked') {
      this.runAutomations(actor, 'task_blocked', { subject: wi.title, projectId: wi.project_id, fields: { reason: wi.blocker_reason ?? '' } })
      const proj = this.db.projects.find((p) => p.id === wi.project_id)
      if (proj?.manager_id && proj.manager_id !== actor.id) {
        this.notify(actor.org_id, proj.manager_id, 'blocker', `Blocker flagged: ${wi.title}`, wi.blocker_reason || 'Blocked without detail.', `/projects/${wi.project_id}`)
      }
    }
    this.persist('work_item_updated')
    return wi
  }

  addWorkItemComment(actor: MemberProfile, workItemId: string, body: string): WorkItem {
    this.checkSimulatedFailure()
    if (actor.role === 'client_guest') throw new PermissionDeniedError('Client guests cannot post internal task comments.')
    const wi = this.db.work_items.find((w) => w.id === workItemId)
    if (!wi) throw new ValidationError('Work item not found.')
    assertSameOrg(actor, wi.org_id)
    if (!body.trim()) throw new ValidationError('Comment cannot be empty.')
    wi.comments.push({ id: genId('cm'), author_id: actor.id, author_name: actor.full_name, body: body.trim(), created_at: nowIso() })
    wi.activity.unshift({ id: genId('ac'), actor_id: actor.id, actor_name: actor.full_name, action: 'Added a comment', created_at: nowIso() })
    // Notify @mentioned members or assignee
    for (const m of this.db.members.filter((m) => m.org_id === actor.org_id && m.id !== actor.id)) {
      const first = m.full_name.split(' ')[0].toLowerCase()
      if (body.toLowerCase().includes(`@${first}`)) {
        this.notify(actor.org_id, m.id, 'mention', `Mentioned on "${wi.title}"`, `${actor.full_name}: ${body.trim()}`, `/projects/${wi.project_id}`)
      }
    }
    this.persist('work_item_comment')
    return wi
  }

  bulkUpdateWorkItems(actor: MemberProfile, ids: string[], patch: { status?: TaskStatus; assignee_id?: string | null }): number {
    this.checkSimulatedFailure()
    assertPermission(actor, 'work_item.edit_any', 'Bulk updates require Project Manager or Delivery Lead permissions.')
    let count = 0
    for (const id of ids) {
      const wi = this.db.work_items.find((w) => w.id === id)
      if (!wi) continue
      assertSameOrg(actor, wi.org_id)
      if (patch.status) {
        wi.status = patch.status
        wi.completed_at = patch.status === 'completed' ? nowIso() : null
      }
      if (patch.assignee_id !== undefined) {
        wi.assignee_id = patch.assignee_id
      }
      wi.version += 1
      count++
    }
    this.persist('work_items_bulk')
    return count
  }

  createRiskIssue(actor: MemberProfile, input: Omit<RiskIssue, 'id' | 'org_id' | 'created_at'>): RiskIssue {
    this.checkSimulatedFailure()
    assertPermission(actor, 'project.edit')
    this.getProjectById(actor, input.project_id)
    const item: RiskIssue = { ...input, id: genId('ri'), org_id: actor.org_id, created_at: nowIso() }
    this.db.risks_issues.unshift(item)
    this.persist('risk_created')
    return item
  }

  updateRiskIssueStatus(actor: MemberProfile, id: string, status: RiskIssue['status']): RiskIssue {
    this.checkSimulatedFailure()
    assertPermission(actor, 'project.edit')
    const item = this.db.risks_issues.find((r) => r.id === id)
    if (!item) throw new ValidationError('Risk/Issue not found.')
    assertSameOrg(actor, item.org_id)
    item.status = status
    this.persist('risk_updated')
    return item
  }

  createStatusUpdate(
    actor: MemberProfile,
    input: { project_id: string; health: ProjectHealth; summary: string; accomplishments: string; next_steps: string; published_to_client: boolean }
  ): ProjectStatusUpdate {
    this.checkSimulatedFailure()
    assertPermission(actor, 'project.publish_client')
    const proj = this.getProjectById(actor, input.project_id)
    if (!input.summary.trim()) throw new ValidationError('Status summary is required.')
    const update: ProjectStatusUpdate = {
      id: genId('su'),
      org_id: actor.org_id,
      project_id: proj.id,
      author_id: actor.id,
      health: input.health,
      summary: input.summary.trim(),
      accomplishments: input.accomplishments.trim(),
      next_steps: input.next_steps.trim(),
      published_to_client: input.published_to_client,
      created_at: nowIso(),
    }
    this.db.status_updates.unshift(update)
    proj.health = input.health
    if (input.published_to_client) {
      this.addAudit(actor, 'status_update.published_client', 'project', proj.id, `Published client status update for ${proj.code}`)
    }
    this.persist('status_update_created')
    return update
  }

  // ==================== CAPACITY & SCENARIO PLANNING ====================

  upsertAllocation(
    actor: MemberProfile,
    input: {
      id?: string
      project_id: string
      user_id: string | null
      placeholder_role: string | null
      week_start: string
      hours: number
      allocation_type: 'hard' | 'soft'
      notes?: string
      expectedVersion?: number
      scenarioId?: string | null
    }
  ): CapacityAllocation {
    this.checkSimulatedFailure()
    assertPermission(actor, 'capacity.edit', 'Only Delivery Leads, Project Managers, and Admins can edit staffing allocations.')
    const proj = this.getProjectById(actor, input.project_id)
    if (input.hours < 0 || input.hours > 80) throw new ValidationError('Weekly booked hours must be between 0 and 80.')
    if (!input.user_id && !input.placeholder_role?.trim()) {
      throw new ValidationError('Select either a named team member or a placeholder role.')
    }
    const weekStart = getMondayOfWeek(input.week_start)

    // Scenario isolated edit!
    if (input.scenarioId) {
      assertPermission(actor, 'scenario.manage')
      const scn = this.db.scenarios.find((s) => s.id === input.scenarioId)
      if (!scn) throw new ValidationError('Scenario not found.')
      assertSameOrg(actor, scn.org_id)
      if (scn.status !== 'draft') throw new ValidationError('Only draft scenarios can be edited.')

      if (input.id) {
        const existing = scn.allocations.find((a) => a.id === input.id)
        if (!existing) throw new ValidationError('Allocation not found in draft scenario.')
        existing.project_id = proj.id
        existing.user_id = input.user_id
        existing.placeholder_role = input.user_id ? null : input.placeholder_role
        existing.week_start = weekStart
        existing.hours = input.hours
        existing.allocation_type = input.allocation_type
        existing.notes = input.notes ?? existing.notes
        existing.version += 1
        scn.version += 1
        this.persist('scenario_alloc_updated')
        return existing
      } else {
        const created: CapacityAllocation = {
          id: genId('al'),
          org_id: actor.org_id,
          project_id: proj.id,
          user_id: input.user_id,
          placeholder_role: input.user_id ? null : input.placeholder_role,
          week_start: weekStart,
          hours: input.hours,
          allocation_type: input.allocation_type,
          bill_rate_override: null,
          cost_rate_override: null,
          notes: input.notes ?? '',
          version: 1,
        }
        scn.allocations.push(created)
        scn.version += 1
        this.persist('scenario_alloc_created')
        return created
      }
    }

    // Published plan edit with optimistic concurrency check
    if (input.id) {
      const existing = this.db.allocations.find((a) => a.id === input.id)
      if (!existing) throw new ValidationError('Allocation not found.')
      assertSameOrg(actor, existing.org_id)
      if (input.expectedVersion !== undefined && existing.version !== input.expectedVersion) {
        throw new ConflictError(
          `Allocation was modified concurrently by another planner (expected v${input.expectedVersion}, current v${existing.version}).`,
          input.expectedVersion,
          existing.version
        )
      }
      const prevUser = existing.user_id
      existing.project_id = proj.id
      existing.user_id = input.user_id
      existing.placeholder_role = input.user_id ? null : input.placeholder_role
      existing.week_start = weekStart
      existing.hours = input.hours
      existing.allocation_type = input.allocation_type
      existing.notes = input.notes ?? existing.notes
      existing.version += 1
      if (input.user_id && input.user_id !== prevUser) {
        this.notify(actor.org_id, input.user_id, 'schedule_change', `Booked on ${proj.name}`, `${input.hours}h allocated for week of ${weekStart}.`, '/capacity')
      }
      this.persist('allocation_updated')
      return existing
    }

    const created: CapacityAllocation = {
      id: genId('al'),
      org_id: actor.org_id,
      project_id: proj.id,
      user_id: input.user_id,
      placeholder_role: input.user_id ? null : input.placeholder_role,
      week_start: weekStart,
      hours: input.hours,
      allocation_type: input.allocation_type,
      bill_rate_override: null,
      cost_rate_override: null,
      notes: input.notes ?? '',
      version: 1,
    }
    this.db.allocations.push(created)
    if (created.user_id) {
      this.notify(actor.org_id, created.user_id, 'schedule_change', `New booking: ${proj.name}`, `${created.hours}h booked for week of ${weekStart}.`, '/capacity')
    }
    this.persist('allocation_created')
    return created
  }

  deleteAllocation(actor: MemberProfile, allocationId: string, scenarioId?: string | null): void {
    this.checkSimulatedFailure()
    assertPermission(actor, 'capacity.edit')
    if (scenarioId) {
      assertPermission(actor, 'scenario.manage')
      const scn = this.db.scenarios.find((s) => s.id === scenarioId)
      if (!scn) throw new ValidationError('Scenario not found.')
      assertSameOrg(actor, scn.org_id)
      if (scn.status !== 'draft') throw new ValidationError('Only draft scenarios can be edited.')
      scn.allocations = scn.allocations.filter((a) => a.id !== allocationId)
      scn.version += 1
      this.persist('scenario_alloc_deleted')
      return
    }
    const existing = this.db.allocations.find((a) => a.id === allocationId)
    if (!existing) return
    assertSameOrg(actor, existing.org_id)
    this.db.allocations = this.db.allocations.filter((a) => a.id !== allocationId)
    this.persist('allocation_deleted')
  }

  createScenario(actor: MemberProfile, input: { name: string; description: string; notes?: string }): CapacityScenario {
    this.checkSimulatedFailure()
    assertPermission(actor, 'scenario.manage')
    this.assertFeature(actor.org_id, 'scenarios')
    if (!input.name.trim()) throw new ValidationError('Scenario name is required.')
    const cloned = structuredClone(this.db.allocations.filter((a) => a.org_id === actor.org_id))
    const scenario: CapacityScenario = {
      id: genId('scn'),
      org_id: actor.org_id,
      name: input.name.trim(),
      description: input.description.trim(),
      status: 'draft',
      created_by: actor.id,
      created_at: nowIso(),
      published_at: null,
      published_by: null,
      assumptions: {
        blended_placeholder_cost_rate: 95,
        blended_placeholder_bill_rate: 185,
        overallocation_slip_factor: 1.0,
        notes: input.notes?.trim() || 'Cloned from live published plan; edits remain isolated until published.',
      },
      allocations: cloned,
      base_allocations: structuredClone(cloned),
      project_date_overrides: {},
      publish_history: [],
      version: 1,
    }
    this.db.scenarios.unshift(scenario)
    this.addAudit(actor, 'scenario.created', 'scenario', scenario.id, `Created draft scenario "${scenario.name}"`)
    this.persist('scenario_created')
    return scenario
  }

  updateScenarioProjectDate(actor: MemberProfile, scenarioId: string, projectId: string, endDate: string): CapacityScenario {
    this.checkSimulatedFailure()
    assertPermission(actor, 'scenario.manage')
    const scn = this.db.scenarios.find((s) => s.id === scenarioId)
    if (!scn) throw new ValidationError('Scenario not found.')
    assertSameOrg(actor, scn.org_id)
    if (scn.status !== 'draft') throw new ValidationError('Only draft scenarios can be edited.')
    const proj = this.db.projects.find((p) => p.id === projectId)
    if (!proj) throw new ValidationError('Project not found.')
    assertSameOrg(actor, proj.org_id)
    scn.project_date_overrides[projectId] = { end_date: endDate }
    scn.version += 1
    this.persist('scenario_date_updated')
    return scn
  }

  /**
   * Transactionally publishes an approved draft scenario to the live plan,
   * updates project end dates if overridden, records publish history & audit log,
   * and notifies affected workers of their updated assignments!
   */
  publishScenario(actor: MemberProfile, scenarioId: string, summaryNote?: string): CapacityScenario {
    this.checkSimulatedFailure()
    assertPermission(actor, 'scenario.publish', 'Only Delivery Leads, Admins, or Org Owners can publish capacity scenarios.')
    const scn = this.db.scenarios.find((s) => s.id === scenarioId)
    if (!scn) throw new ValidationError('Scenario not found.')
    assertSameOrg(actor, scn.org_id)
    if (scn.status !== 'draft') throw new ValidationError('This scenario has already been published or archived.')

    const prevOrgAllocs = this.db.allocations.filter((a) => a.org_id === actor.org_id)

    // Apply only what the draft changed relative to the snapshot it was cloned from.
    // Live allocations created or edited by others after the draft was taken are preserved,
    // and a draft edit to a live allocation that has since changed is rejected as a conflict.
    // Scenarios saved before base snapshots existed fall back to the matching live rows,
    // which means such drafts can add or modify allocations but never delete live ones.
    const liveById = new Map(prevOrgAllocs.map((a) => [a.id, a]))
    const base = scn.base_allocations ?? scn.allocations.map((a) => liveById.get(a.id)).filter((a): a is CapacityAllocation => Boolean(a))
    const baseById = new Map(base.map((a) => [a.id, a]))
    const draftById = new Map(scn.allocations.map((a) => [a.id, a]))
    const sameAlloc = (x: CapacityAllocation, y: CapacityAllocation) =>
      x.project_id === y.project_id && x.user_id === y.user_id && x.placeholder_role === y.placeholder_role &&
      x.week_start === y.week_start && x.hours === y.hours && x.allocation_type === y.allocation_type && x.notes === y.notes

    const added: CapacityAllocation[] = []
    const modified: CapacityAllocation[] = []
    const removedIds: string[] = []
    for (const d of scn.allocations) {
      const b = baseById.get(d.id)
      if (!b) added.push(d)
      else if (!sameAlloc(b, d)) modified.push(d)
    }
    for (const b of base) {
      if (!draftById.has(b.id)) removedIds.push(b.id)
    }

    const conflicts: string[] = []
    for (const d of modified) {
      const live = liveById.get(d.id)
      const b = baseById.get(d.id)!
      if (!live) conflicts.push(`${d.id} (deleted from the live plan)`)
      else if (live.version !== b.version) conflicts.push(`${d.id} (edited in the live plan)`)
    }
    for (const id of removedIds) {
      const live = liveById.get(id)
      if (live && live.version !== baseById.get(id)!.version) conflicts.push(`${id} (edited in the live plan)`)
    }
    for (const d of added) {
      if (liveById.has(d.id)) conflicts.push(`${d.id} (already exists in the live plan)`)
    }
    if (conflicts.length > 0) {
      throw new ConflictError(
        `The live plan changed after this draft was created, so it cannot be published safely: ${conflicts.slice(0, 5).join(', ')}${conflicts.length > 5 ? ` and ${conflicts.length - 5} more` : ''}. Create a fresh draft from the current plan.`,
        scn.version,
        scn.version
      )
    }

    const removedSet = new Set(removedIds)
    const modifiedById = new Map(modified.map((d) => [d.id, d]))
    const nextOrgAllocs: CapacityAllocation[] = []
    for (const live of prevOrgAllocs) {
      if (removedSet.has(live.id)) continue
      const d = modifiedById.get(live.id)
      nextOrgAllocs.push(d ? { ...structuredClone(d), version: live.version + 1 } : live)
    }
    for (const d of added) nextOrgAllocs.push({ ...structuredClone(d), version: 1 })

    const prevHours = prevOrgAllocs.reduce((s, a) => s + a.hours, 0)
    const nextHours = nextOrgAllocs.reduce((s, a) => s + a.hours, 0)

    const memberMap = new Map(this.db.members.map((m) => [m.id, m]))
    const costOf = (list: CapacityAllocation[]) =>
      list.reduce((s, a) => s + a.hours * (a.cost_rate_override ?? (a.user_id ? memberMap.get(a.user_id)?.internal_cost_rate ?? 95 : 95)), 0)
    const costDelta = Math.round(costOf(nextOrgAllocs) - costOf(prevOrgAllocs))

    // Track users whose allocations changed so we notify them
    const prevByUser = new Map<string, string>()
    const nextByUser = new Map<string, string>()
    for (const a of prevOrgAllocs) {
      if (a.user_id) prevByUser.set(a.user_id, (prevByUser.get(a.user_id) ?? '') + `${a.project_id}:${a.week_start}:${a.hours}|`)
    }
    for (const a of nextOrgAllocs) {
      if (a.user_id) nextByUser.set(a.user_id, (nextByUser.get(a.user_id) ?? '') + `${a.project_id}:${a.week_start}:${a.hours}|`)
    }

    // Commit (all checks above ran before any mutation)
    this.db.allocations = [
      ...this.db.allocations.filter((a) => a.org_id !== actor.org_id),
      ...nextOrgAllocs,
    ]
    for (const [projId, override] of Object.entries(scn.project_date_overrides)) {
      const proj = this.db.projects.find((p) => p.id === projId && p.org_id === actor.org_id)
      if (proj) {
        proj.end_date = override.end_date
        proj.version += 1
      }
    }

    const publishedAt = nowIso()
    scn.status = 'published'
    scn.published_at = publishedAt
    scn.published_by = actor.id
    scn.version += 1
    scn.publish_history.unshift({
      published_at: publishedAt,
      published_by_name: actor.full_name,
      summary: summaryNote?.trim() || `Published "${scn.name}" to live capacity schedule.`,
      hours_delta: Number((nextHours - prevHours).toFixed(1)),
      cost_delta: costDelta,
    })

    const affectedUsers = new Set([...prevByUser.keys(), ...nextByUser.keys()])
    for (const uid of affectedUsers) {
      if (prevByUser.get(uid) !== nextByUser.get(uid)) {
        this.notify(
          actor.org_id,
          uid,
          'schedule_change',
          `Schedule updated via "${scn.name}"`,
          `${actor.full_name} published a staffing rebalance affecting your upcoming project allocations.`,
          '/my-work'
        )
      }
    }

    this.addAudit(actor, 'scenario.published', 'scenario', scn.id, `Published scenario "${scn.name}" (hours delta: ${nextHours - prevHours}h, cost delta: $${costDelta})`)
    this.runAutomations(actor, 'scenario_published', { subject: scn.name })
    this.persist('scenario_published')
    return scn
  }

  // ==================== PERSISTENT TIMER, MANUAL TIME & WEEKLY TIMESHEETS ====================

  startTimer(actor: MemberProfile, input: { project_id: string; task_id: string | null; billable_code_id: string | null; notes?: string }): ActiveTimer {
    this.checkSimulatedFailure()
    assertPermission(actor, 'time.log_own')
    const existing = this.db.active_timers.find((t) => t.org_id === actor.org_id && t.user_id === actor.id)
    if (existing) {
      throw new ValidationError('A timer is already active. Pause or stop your current timer before starting a new one.')
    }
    const proj = this.getProjectById(actor, input.project_id)
    const now = nowIso()
    const timer: ActiveTimer = {
      id: genId('tmr'),
      org_id: actor.org_id,
      user_id: actor.id,
      project_id: proj.id,
      task_id: input.task_id,
      billable_code_id: input.billable_code_id ?? this.db.billable_codes.find((b) => b.org_id === actor.org_id)?.id ?? null,
      notes: input.notes?.trim() ?? '',
      status: 'running',
      started_at: now,
      last_resumed_at: now,
      accumulated_seconds: 0,
      updated_at: now,
    }
    this.db.active_timers.push(timer)
    this.persist('timer_started')
    return timer
  }

  pauseTimer(actor: MemberProfile): ActiveTimer {
    const timer = this.db.active_timers.find((t) => t.org_id === actor.org_id && t.user_id === actor.id)
    if (!timer) throw new ValidationError('No active timer found.')
    if (timer.status === 'paused') return timer
    timer.accumulated_seconds = computeActiveTimerSeconds(timer)
    timer.status = 'paused'
    timer.last_resumed_at = null
    timer.updated_at = nowIso()
    this.persist('timer_paused')
    return timer
  }

  resumeTimer(actor: MemberProfile): ActiveTimer {
    const timer = this.db.active_timers.find((t) => t.org_id === actor.org_id && t.user_id === actor.id)
    if (!timer) throw new ValidationError('No active timer found.')
    if (timer.status === 'running') return timer
    const now = nowIso()
    timer.status = 'running'
    timer.last_resumed_at = now
    timer.updated_at = now
    this.persist('timer_resumed')
    return timer
  }

  updateActiveTimerNotes(actor: MemberProfile, notes: string): ActiveTimer | null {
    const timer = this.db.active_timers.find((t) => t.org_id === actor.org_id && t.user_id === actor.id)
    if (!timer) return null
    timer.notes = notes
    timer.updated_at = nowIso()
    this.persist('timer_notes_updated')
    return timer
  }

  stopTimerAndSave(actor: MemberProfile, options?: { notes?: string; minimumSecondsOverride?: number; idempotencyKey?: string }): TimeEntry {
    this.checkSimulatedFailure()
    assertPermission(actor, 'time.log_own')
    const timer = this.db.active_timers.find((t) => t.org_id === actor.org_id && t.user_id === actor.id)
    if (!timer) throw new ValidationError('No active timer to stop.')

    const elapsed = Math.max(options?.minimumSecondsOverride ?? 0, computeActiveTimerSeconds(timer))
    // Record the time actually tracked (rounded to the second); rounding rules for billing belong in finance, not in the timer.
    const finalSeconds = Math.max(1, Math.round(elapsed))
    // The working day the timer started on, in the user's local time zone (not UTC).
    const started = new Date(timer.started_at)
    const entryDate = `${started.getFullYear()}-${String(started.getMonth() + 1).padStart(2, '0')}-${String(started.getDate()).padStart(2, '0')}`
    const startMs = new Date(timer.started_at).getTime()
    const endIso = new Date(startMs + finalSeconds * 1000).toISOString()

    const entry = this.logTimeEntryInternal(actor, {
      project_id: timer.project_id,
      task_id: timer.task_id,
      billable_code_id: timer.billable_code_id,
      entry_date: entryDate,
      start_time: timer.started_at,
      end_time: endIso,
      duration_seconds: finalSeconds,
      notes: (options?.notes !== undefined ? options.notes : timer.notes).trim() || null,
      source: 'timer',
      idempotency_key: options?.idempotencyKey ?? `timer-${timer.id}`,
    })

    this.db.active_timers = this.db.active_timers.filter((t) => t.id !== timer.id)
    this.persist('timer_stopped')
    return entry
  }

  discardActiveTimer(actor: MemberProfile): void {
    this.db.active_timers = this.db.active_timers.filter((t) => !(t.org_id === actor.org_id && t.user_id === actor.id))
    this.persist('timer_discarded')
  }

  addManualTimeEntry(
    actor: MemberProfile,
    input: {
      project_id: string
      task_id: string | null
      billable_code_id: string | null
      entry_date: string
      duration_minutes: number
      notes: string | null
      idempotency_key?: string
    }
  ): TimeEntry {
    this.checkSimulatedFailure()
    assertPermission(actor, 'time.log_own')
    if (!Number.isFinite(input.duration_minutes) || input.duration_minutes <= 0 || input.duration_minutes > 24 * 60) {
      throw new ValidationError('Duration must be between 1 minute and 24 hours.')
    }
    const startIso = `${input.entry_date}T09:00:00.000Z`
    const durationSeconds = Math.round(input.duration_minutes * 60)
    const endIso = new Date(new Date(startIso).getTime() + durationSeconds * 1000).toISOString()
    const entry = this.logTimeEntryInternal(actor, {
      project_id: input.project_id,
      task_id: input.task_id,
      billable_code_id: input.billable_code_id,
      entry_date: input.entry_date,
      start_time: startIso,
      end_time: endIso,
      duration_seconds: durationSeconds,
      notes: input.notes?.trim() || null,
      source: 'manual',
      idempotency_key: input.idempotency_key ?? null,
    })
    this.persist('manual_time_added')
    return entry
  }

  private ensureTimesheetForWeek(orgId: string, userId: string, entryDate: string): Timesheet {
    const weekStart = getMondayOfWeek(entryDate)
    let ts = this.db.timesheets.find((t) => t.org_id === orgId && t.user_id === userId && t.week_start === weekStart)
    if (!ts) {
      ts = {
        id: genId('ts'),
        org_id: orgId,
        user_id: userId,
        week_start: weekStart,
        status: 'draft',
        submitted_at: null,
        reviewed_by: null,
        reviewed_at: null,
        review_comment: null,
        version: 1,
      }
      this.db.timesheets.unshift(ts)
    }
    return ts
  }

  private logTimeEntryInternal(
    actor: MemberProfile,
    input: {
      project_id: string
      task_id: string | null
      billable_code_id: string | null
      entry_date: string
      start_time: string
      end_time: string
      duration_seconds: number
      notes: string | null
      source: 'timer' | 'manual'
      idempotency_key: string | null
    }
  ): TimeEntry {
    // Idempotency safeguard prevents duplicate entries on double-submit or retry!
    if (input.idempotency_key) {
      const dup = this.db.time_entries.find((e) => e.org_id === actor.org_id && e.idempotency_key === input.idempotency_key)
      if (dup) return dup
    }
    const proj = this.getProjectById(actor, input.project_id)
    const ts = this.ensureTimesheetForWeek(actor.org_id, actor.id, input.entry_date)
    if (ts.status === 'approved') {
      throw new ValidationError(`Your timesheet for week ${ts.week_start} is already approved and locked. Ask a reviewer to reopen it before adding entries.`)
    }
    if (ts.status === 'submitted') {
      throw new ValidationError(`Your timesheet for week ${ts.week_start} is submitted for review. Wait until it is returned or approved and reopened before adding entries.`)
    }
    const bCode = input.billable_code_id ? this.db.billable_codes.find((b) => b.id === input.billable_code_id) : undefined
    const billable = proj.billing_model !== 'non_billable' && (bCode ? bCode.billable : true)

    const entry: TimeEntry = {
      id: genId('te'),
      org_id: actor.org_id,
      user_id: actor.id,
      project_id: proj.id,
      task_id: input.task_id,
      timesheet_id: ts.id,
      billable_code_id: bCode?.id ?? null,
      billable,
      entry_date: input.entry_date,
      start_time: input.start_time,
      end_time: input.end_time,
      duration_seconds: input.duration_seconds,
      notes: input.notes,
      source: input.source,
      approval_status: ts.status === 'returned' ? 'returned' : 'draft',
      idempotency_key: input.idempotency_key,
      revisions: [],
      created_at: nowIso(),
      version: 1,
    }
    this.db.time_entries.unshift(entry)
    return entry
  }

  correctTimeEntry(
    actor: MemberProfile,
    entryId: string,
    input: { duration_minutes: number; notes: string | null; reason: string; billable_code_id?: string | null }
  ): TimeEntry {
    this.checkSimulatedFailure()
    const entry = this.db.time_entries.find((e) => e.id === entryId)
    if (!entry) throw new ValidationError('Time entry not found.')
    assertSameOrg(actor, entry.org_id)
    if (entry.user_id !== actor.id) {
      throw new PermissionDeniedError('Only the owner of a time entry can edit or correct it.')
    }
    const ts = entry.timesheet_id ? this.db.timesheets.find((t) => t.id === entry.timesheet_id) : undefined
    assertTimeEntryEditable(entry, ts)

    if (!Number.isFinite(input.duration_minutes) || input.duration_minutes <= 0) {
      throw new ValidationError('Corrected duration must be positive.')
    }
    if (!input.reason.trim()) {
      throw new ValidationError('Please provide a brief reason for the time correction (recorded in change history).')
    }

    const newSeconds = Math.round(input.duration_minutes * 60)
    entry.revisions.unshift({
      id: genId('rev'),
      changed_by: actor.id,
      changed_by_name: actor.full_name,
      changed_at: nowIso(),
      reason: input.reason.trim(),
      previous_duration_seconds: entry.duration_seconds,
      new_duration_seconds: newSeconds,
      previous_notes: entry.notes,
      new_notes: input.notes?.trim() || null,
    })

    entry.duration_seconds = newSeconds
    entry.end_time = new Date(new Date(entry.start_time).getTime() + newSeconds * 1000).toISOString()
    entry.notes = input.notes?.trim() || null
    if (input.billable_code_id !== undefined) {
      entry.billable_code_id = input.billable_code_id
      const code = this.db.billable_codes.find((b) => b.id === input.billable_code_id)
      const proj = this.db.projects.find((p) => p.id === entry.project_id)
      entry.billable = proj?.billing_model !== 'non_billable' && (code ? code.billable : true)
    }
    entry.version += 1
    this.persist('time_entry_corrected')
    return entry
  }

  deleteTimeEntry(actor: MemberProfile, entryId: string): void {
    this.checkSimulatedFailure()
    const entry = this.db.time_entries.find((e) => e.id === entryId)
    if (!entry) return
    assertSameOrg(actor, entry.org_id)
    if (entry.user_id !== actor.id) throw new PermissionDeniedError('You can only delete your own time entries.')
    const ts = entry.timesheet_id ? this.db.timesheets.find((t) => t.id === entry.timesheet_id) : undefined
    assertTimeEntryEditable(entry, ts)
    this.db.time_entries = this.db.time_entries.filter((e) => e.id !== entryId)
    this.persist('time_entry_deleted')
  }

  submitTimesheet(actor: MemberProfile, weekStart: string): Timesheet {
    this.checkSimulatedFailure()
    assertPermission(actor, 'time.log_own')
    const normalized = getMondayOfWeek(weekStart)
    const ts = this.ensureTimesheetForWeek(actor.org_id, actor.id, normalized)
    assertValidTimesheetTransition(ts.status, 'submitted')

    const entries = this.db.time_entries.filter(
      (e) => e.org_id === actor.org_id && e.user_id === actor.id && getMondayOfWeek(e.entry_date) === normalized
    )
    if (entries.length === 0) {
      throw new ValidationError('Add at least one time entry before submitting this week’s timesheet.')
    }

    ts.status = 'submitted'
    ts.submitted_at = nowIso()
    ts.version += 1
    entries.forEach((e) => {
      e.timesheet_id = ts.id
      e.approval_status = 'submitted'
    })

    const reviewers = this.db.members.filter(
      (m) => m.org_id === actor.org_id && m.active && ['project_manager', 'delivery_lead', 'finance_reviewer'].includes(m.role)
    )
    const totalHours = (entries.reduce((s, e) => s + e.duration_seconds, 0) / 3600).toFixed(1)
    reviewers.forEach((r) => {
      this.notify(actor.org_id, r.id, 'approval', `Timesheet submitted: ${actor.full_name}`, `${totalHours}h submitted for week of ${normalized}.`, '/timesheets')
    })

    this.addAudit(actor, 'timesheet.submitted', 'timesheet', ts.id, `Submitted week ${normalized} (${totalHours}h)`)
    this.runAutomations(actor, 'timesheet_submitted', { subject: `week of ${normalized}`, fields: { hours: totalHours } })
    this.persist('timesheet_submitted')
    return ts
  }

  reviewTimesheet(actor: MemberProfile, timesheetId: string, action: 'approve' | 'return' | 'reopen', comment: string): Timesheet {
    this.checkSimulatedFailure()
    if (action === 'reopen') {
      assertPermission(actor, 'timesheet.reopen', 'Only Delivery Leads, Finance Reviewers, or Admins can reopen approved timesheets.')
    } else {
      assertPermission(actor, 'timesheet.review', 'You do not have permission to review timesheets.')
    }

    const ts = this.db.timesheets.find((t) => t.id === timesheetId)
    if (!ts) throw new ValidationError('Timesheet not found.')
    assertSameOrg(actor, ts.org_id)
    if (ts.user_id === actor.id) {
      throw new PermissionDeniedError('You cannot review your own timesheet. Another reviewer must approve, return or reopen it.')
    }

    const nextStatus = action === 'approve' ? 'approved' : action === 'return' ? 'returned' : 'reopened'
    assertValidTimesheetTransition(ts.status, nextStatus)

    if ((action === 'return' || action === 'reopen') && !comment.trim()) {
      throw new ValidationError(`A review comment is required when ${action === 'return' ? 'returning' : 'reopening'} a timesheet.`)
    }

    ts.status = nextStatus
    ts.reviewed_by = actor.id
    ts.reviewed_at = nowIso()
    ts.review_comment = comment.trim() || 'Approved'
    ts.version += 1

    const entries = this.db.time_entries.filter((e) => e.timesheet_id === ts.id || (e.org_id === ts.org_id && e.user_id === ts.user_id && getMondayOfWeek(e.entry_date) === ts.week_start))
    entries.forEach((e) => {
      e.timesheet_id = ts.id
      e.approval_status = nextStatus === 'approved' ? 'approved' : nextStatus === 'returned' ? 'returned' : 'draft'
    })

    const owner = this.db.members.find((m) => m.id === ts.user_id)
    this.notify(
      actor.org_id,
      ts.user_id,
      'approval',
      `Timesheet ${nextStatus}: week of ${ts.week_start}`,
      `${actor.full_name}: ${ts.review_comment}`,
      '/timesheets'
    )
    this.addAudit(actor, `timesheet.${nextStatus}`, 'timesheet', ts.id, `${nextStatus.toUpperCase()} ${owner?.full_name ?? ts.user_id} (${ts.week_start}): ${ts.review_comment}`)
    if (nextStatus === 'approved' || nextStatus === 'returned') {
      this.runAutomations(actor, nextStatus === 'approved' ? 'timesheet_approved' : 'timesheet_returned', {
        subject: `${owner?.full_name ?? 'member'} · week of ${ts.week_start}`,
        fields: { member: owner?.full_name ?? '' },
      })
    }
    this.persist('timesheet_reviewed')
    return ts
  }

  // ==================== FINANCE RATE CARDS, SAVED VIEWS & NOTIFICATIONS ====================

  upsertRateCard(actor: MemberProfile, input: { id?: string; project_id: string | null; role_label: string; internal_cost_rate: number; bill_rate: number }): RateCard {
    this.checkSimulatedFailure()
    assertPermission(actor, 'finance.edit_rates')
    if (input.internal_cost_rate < 0 || input.bill_rate < 0) throw new ValidationError('Rates cannot be negative.')
    if (input.id) {
      const existing = this.db.rate_cards.find((r) => r.id === input.id)
      if (!existing) throw new ValidationError('Rate card not found.')
      assertSameOrg(actor, existing.org_id)
      Object.assign(existing, { role_label: input.role_label.trim(), internal_cost_rate: input.internal_cost_rate, bill_rate: input.bill_rate, project_id: input.project_id })
      this.addAudit(actor, 'rate_card.updated', 'rate_card', existing.id, `Updated ${existing.role_label}: cost $${existing.internal_cost_rate}/h, bill $${existing.bill_rate}/h`)
      this.persist('rate_card_updated')
      return existing
    }
    const created: RateCard = {
      id: genId('rc'),
      org_id: actor.org_id,
      project_id: input.project_id,
      role_label: input.role_label.trim(),
      internal_cost_rate: input.internal_cost_rate,
      bill_rate: input.bill_rate,
    }
    this.db.rate_cards.push(created)
    this.addAudit(actor, 'rate_card.created', 'rate_card', created.id, `Created rate card ${created.role_label}: cost $${created.internal_cost_rate}/h, bill $${created.bill_rate}/h`)
    this.persist('rate_card_created')
    return created
  }

  saveView(actor: MemberProfile, input: { scope: SavedView['scope']; name: string; filters: Record<string, string> }): SavedView {
    if (!input.name.trim()) throw new ValidationError('View name is required.')
    const view: SavedView = {
      id: genId('sv'),
      org_id: actor.org_id,
      user_id: actor.id,
      scope: input.scope,
      name: input.name.trim(),
      filters: input.filters,
      created_at: nowIso(),
    }
    this.db.saved_views.unshift(view)
    this.persist('saved_view_created')
    return view
  }

  deleteSavedView(actor: MemberProfile, id: string): void {
    this.db.saved_views = this.db.saved_views.filter((v) => !(v.id === id && v.user_id === actor.id && v.org_id === actor.org_id))
    this.persist('saved_view_deleted')
  }

  markNotificationRead(actor: MemberProfile, id: string): void {
    const n = this.db.notifications.find((item) => item.id === id && item.recipient_id === actor.id && item.org_id === actor.org_id)
    if (n) {
      n.read = true
      this.persist('notification_read')
    }
  }

  markAllNotificationsRead(actor: MemberProfile): void {
    this.db.notifications.forEach((n) => {
      if (n.recipient_id === actor.id && n.org_id === actor.org_id) n.read = true
    })
    this.persist('notifications_read_all')
  }
}

// With Supabase configured, tenant data lives only in memory (loaded from and written to the database);
// localStorage is used only by the local demo engine.
export const workpulseEngine =
  activeBackendMode === 'supabase'
    ? new WorkPulseEngine({ storage: new MemoryStorage(), initialDb: createEmptyDatabase(), enableBroadcast: false })
    : new WorkPulseEngine()
