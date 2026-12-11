import type { MemberProfile, OrgRole, Project, Milestone, ProjectStatusUpdate, WorkItem, TimeEntry } from '../../types'

export class WorkPulseError extends Error {
  code: string
  status: number
  constructor(message: string, code: string, status = 400) {
    super(message)
    this.name = this.constructor.name
    this.code = code
    this.status = status
  }
}

export class PermissionDeniedError extends WorkPulseError {
  constructor(message = 'You do not have permission to perform this action.') {
    super(message, 'PERMISSION_DENIED', 403)
  }
}

export class TenantIsolationError extends WorkPulseError {
  constructor(message = 'Access denied: cross-organization record access is prohibited.') {
    super(message, 'TENANT_ISOLATION_VIOLATION', 403)
  }
}

export class ConflictError extends WorkPulseError {
  expectedVersion: number
  currentVersion: number
  constructor(message: string, expectedVersion: number, currentVersion: number) {
    super(message, 'CONFLICT', 409)
    this.expectedVersion = expectedVersion
    this.currentVersion = currentVersion
  }
}

export class InvalidInvitationError extends WorkPulseError {
  constructor(message: string) {
    super(message, 'INVALID_INVITATION', 400)
  }
}

export class SaveFailureError extends WorkPulseError {
  constructor(message = 'Save failed due to a transient backend error. Your local changes were preserved; please retry.') {
    super(message, 'SAVE_FAILURE', 503)
  }
}

export class ValidationError extends WorkPulseError {
  constructor(message: string) {
    super(message, 'VALIDATION_ERROR', 422)
  }
}

export type Permission =
  | 'nav.overview'
  | 'nav.portfolio'
  | 'nav.projects'
  | 'nav.capacity'
  | 'nav.my_work'
  | 'nav.timesheets'
  | 'nav.finance'
  | 'nav.reports'
  | 'nav.admin'
  | 'nav.client_portal'
  | 'intake.create'
  | 'intake.triage'
  | 'intake.convert'
  | 'project.create'
  | 'project.edit'
  | 'project.publish_client'
  | 'work_item.create'
  | 'work_item.edit_any'
  | 'work_item.edit_own'
  | 'capacity.view'
  | 'capacity.edit'
  | 'scenario.manage'
  | 'scenario.publish'
  | 'time.log_own'
  | 'timesheet.review'
  | 'timesheet.reopen'
  | 'finance.view'
  | 'finance.edit_rates'
  | 'finance.export'
  | 'reports.view'
  | 'reports.export'
  | 'admin.manage_org'
  | 'admin.manage_members'
  | 'admin.invite'
  | 'admin.audit_view'

export const ROLE_LABELS: Record<OrgRole, string> = {
  org_owner: 'Org Owner',
  admin: 'Admin',
  delivery_lead: 'Delivery Lead',
  project_manager: 'Project Manager',
  worker: 'Worker',
  finance_reviewer: 'Finance Reviewer',
  client_guest: 'Client Guest',
}

const ROLE_PERMISSIONS: Record<OrgRole, Permission[]> = {
  org_owner: [
    'nav.overview', 'nav.portfolio', 'nav.projects', 'nav.capacity', 'nav.my_work',
    'nav.timesheets', 'nav.finance', 'nav.reports', 'nav.admin', 'nav.client_portal',
    'intake.create', 'intake.triage', 'intake.convert',
    'project.create', 'project.edit', 'project.publish_client',
    'work_item.create', 'work_item.edit_any', 'work_item.edit_own',
    'capacity.view', 'capacity.edit', 'scenario.manage', 'scenario.publish',
    'time.log_own', 'timesheet.review', 'timesheet.reopen',
    'finance.view', 'finance.edit_rates', 'finance.export',
    'reports.view', 'reports.export',
    'admin.manage_org', 'admin.manage_members', 'admin.invite', 'admin.audit_view',
  ],
  admin: [
    'nav.overview', 'nav.portfolio', 'nav.projects', 'nav.capacity', 'nav.my_work',
    'nav.timesheets', 'nav.finance', 'nav.reports', 'nav.admin', 'nav.client_portal',
    'intake.create', 'intake.triage', 'intake.convert',
    'project.create', 'project.edit', 'project.publish_client',
    'work_item.create', 'work_item.edit_any', 'work_item.edit_own',
    'capacity.view', 'capacity.edit', 'scenario.manage', 'scenario.publish',
    'time.log_own', 'timesheet.review', 'timesheet.reopen',
    'finance.view', 'finance.edit_rates', 'finance.export',
    'reports.view', 'reports.export',
    'admin.manage_org', 'admin.manage_members', 'admin.invite', 'admin.audit_view',
  ],
  delivery_lead: [
    'nav.overview', 'nav.portfolio', 'nav.projects', 'nav.capacity', 'nav.my_work',
    'nav.timesheets', 'nav.finance', 'nav.reports', 'nav.client_portal',
    'intake.create', 'intake.triage', 'intake.convert',
    'project.create', 'project.edit', 'project.publish_client',
    'work_item.create', 'work_item.edit_any', 'work_item.edit_own',
    'capacity.view', 'capacity.edit', 'scenario.manage', 'scenario.publish',
    'time.log_own', 'timesheet.review', 'timesheet.reopen',
    'finance.view', 'finance.export',
    'reports.view', 'reports.export',
  ],
  project_manager: [
    'nav.overview', 'nav.portfolio', 'nav.projects', 'nav.capacity', 'nav.my_work',
    'nav.timesheets', 'nav.reports', 'nav.client_portal',
    'intake.create', 'intake.triage', 'intake.convert',
    'project.create', 'project.edit', 'project.publish_client',
    'work_item.create', 'work_item.edit_any', 'work_item.edit_own',
    'capacity.view', 'capacity.edit', 'scenario.manage',
    'time.log_own', 'timesheet.review',
    'reports.view', 'reports.export',
  ],
  worker: [
    'nav.my_work', 'nav.projects', 'nav.capacity', 'nav.timesheets', 'nav.reports',
    'intake.create',
    'work_item.create', 'work_item.edit_own',
    'capacity.view',
    'time.log_own',
    'reports.view',
  ],
  finance_reviewer: [
    'nav.overview', 'nav.projects', 'nav.timesheets', 'nav.finance', 'nav.reports',
    'timesheet.review', 'timesheet.reopen',
    'finance.view', 'finance.edit_rates', 'finance.export',
    'reports.view', 'reports.export',
    'admin.audit_view',
  ],
  client_guest: [
    'nav.client_portal',
  ],
}

export function hasPermission(role: OrgRole | null | undefined, perm: Permission): boolean {
  if (!role) return false
  return ROLE_PERMISSIONS[role].includes(perm)
}

export function assertPermission(actor: MemberProfile, perm: Permission, detail?: string): void {
  if (!actor.active) {
    throw new PermissionDeniedError('Your account access has been deactivated by an organization administrator.')
  }
  if (!hasPermission(actor.role, perm)) {
    throw new PermissionDeniedError(detail ?? `Role "${ROLE_LABELS[actor.role]}" does not have permission "${perm}".`)
  }
}

export function assertSameOrg(actor: MemberProfile, targetOrgId: string): void {
  if (actor.org_id !== targetOrgId) {
    throw new TenantIsolationError()
  }
}

export function assertCanAccessTeamOrProject(actor: MemberProfile, teamId: string | null, ownerOrAssigneeId?: string | null): void {
  if (actor.role === 'client_guest') {
    throw new PermissionDeniedError('Client guests cannot access internal team delivery records.')
  }
  if (actor.role === 'worker') {
    const sameTeam = teamId && actor.team_id && teamId === actor.team_id
    const isOwn = ownerOrAssigneeId && ownerOrAssigneeId === actor.id
    if (!sameTeam && !isOwn) {
      throw new PermissionDeniedError('Workers cannot edit records outside their team or assignments.')
    }
  }
}

export function filterProjectsForActor(actor: MemberProfile, projects: Project[]): Project[] {
  const orgScoped = projects.filter((p) => p.org_id === actor.org_id)
  if (actor.role === 'client_guest') {
    return orgScoped.filter((p) => p.client_visible && p.client_id === actor.client_id)
  }
  return orgScoped
}

export function filterMilestonesForActor(actor: MemberProfile, milestones: Milestone[], visibleProjectIds: Set<string>): Milestone[] {
  const scoped = milestones.filter((m) => m.org_id === actor.org_id && visibleProjectIds.has(m.project_id))
  if (actor.role === 'client_guest') {
    return scoped.filter((m) => m.client_published)
  }
  return scoped
}

export function filterStatusUpdatesForActor(
  actor: MemberProfile,
  updates: ProjectStatusUpdate[],
  visibleProjectIds: Set<string>
): ProjectStatusUpdate[] {
  const scoped = updates.filter((u) => u.org_id === actor.org_id && visibleProjectIds.has(u.project_id))
  if (actor.role === 'client_guest') {
    return scoped.filter((u) => u.published_to_client)
  }
  return scoped
}

export function filterWorkItemsForActor(actor: MemberProfile, items: WorkItem[], visibleProjectIds: Set<string>): WorkItem[] {
  const scoped = items.filter((w) => w.org_id === actor.org_id && visibleProjectIds.has(w.project_id))
  if (actor.role === 'client_guest') {
    return scoped.filter((w) => w.client_published)
  }
  return scoped
}

export function filterTimeEntriesForActor(actor: MemberProfile, entries: TimeEntry[], visibleProjectIds: Set<string>): TimeEntry[] {
  const scoped = entries.filter((e) => e.org_id === actor.org_id && visibleProjectIds.has(e.project_id))
  if (actor.role === 'client_guest') {
    // Client guests only see approved billable totals (never raw unapproved or internal entries)
    // and never internal notes, edit history or who worked on what.
    return scoped
      .filter((e) => e.approval_status === 'approved' && e.billable)
      .map((e) => ({ ...e, user_id: '', notes: null, revisions: [], idempotency_key: null, task_id: null, billable_code_id: null }))
  }
  if (actor.role === 'worker') {
    return scoped.filter((e) => e.user_id === actor.id)
  }
  return scoped
}
