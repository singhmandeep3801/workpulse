export type OrgRole =
  | 'org_owner'
  | 'admin'
  | 'delivery_lead'
  | 'project_manager'
  | 'worker'
  | 'finance_reviewer'
  | 'client_guest'

export type LegacyRole = 'worker' | 'manager'
export type Role = OrgRole

export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'in_review' | 'completed'
export type Priority = 'low' | 'medium' | 'high' | 'critical'
export type BillingModel = 'time_and_materials' | 'fixed_fee' | 'non_billable'
export type ProjectHealth = 'on_track' | 'at_risk' | 'off_track' | 'completed' | 'paused'
export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'archived'
export type IntakeStatus = 'new' | 'triaging' | 'approved' | 'converted' | 'rejected'
export type TimesheetStatus = 'draft' | 'submitted' | 'returned' | 'approved' | 'reopened'
export type TimeEntryApprovalStatus = 'draft' | 'submitted' | 'returned' | 'approved'
export type ScenarioStatus = 'draft' | 'published' | 'archived'
export type InvitationStatus = 'pending' | 'accepted' | 'expired' | 'revoked'

export interface OrganizationSettings {
  timezone: string
  working_days: number[] // 1=Mon .. 5=Fri
  default_weekly_hours: number
  currency: string
  retention_days: number
  notifications_enabled: boolean
  require_timesheet_notes: boolean
}

export interface Organization {
  id: string
  name: string
  slug: string
  settings: OrganizationSettings
  created_at: string
  version: number
}

export interface Workspace {
  id: string
  org_id: string
  name: string
  description: string
  created_at: string
}

export interface Team {
  id: string
  org_id: string
  workspace_id: string
  name: string
  lead_id: string | null
  created_at: string
}

export interface UserAccount {
  id: string
  email: string
  password_hash: string // only used in local mode; Supabase Auth stores hashes in auth.users
  full_name: string
  created_at: string
}

export interface MemberProfile {
  id: string
  org_id: string
  workspace_id: string | null
  team_id: string | null
  client_id: string | null // populated for client_guest
  full_name: string
  email: string
  role: OrgRole
  job_title: string
  skills: string[]
  weekly_capacity_hours: number
  internal_cost_rate: number // hourly cost rate in org currency
  default_bill_rate: number // hourly bill rate in org currency
  timezone: string
  active: boolean
  created_at: string
  version: number
}

export interface Invitation {
  id: string
  org_id: string
  workspace_id: string
  team_id: string | null
  client_id: string | null
  email: string
  role: OrgRole
  token: string
  status: InvitationStatus
  invited_by: string
  expires_at: string
  accepted_at: string | null
  created_at: string
}

export interface Holiday {
  id: string
  org_id: string
  name: string
  date: string // YYYY-MM-DD
  hours: number
}

export interface TimeOff {
  id: string
  org_id: string
  user_id: string
  type: 'pto' | 'sick' | 'parental' | 'company_offsite'
  start_date: string // YYYY-MM-DD
  end_date: string // YYYY-MM-DD
  hours_per_day: number
  status: 'approved' | 'pending'
  notes: string
}

export interface Client {
  id: string
  org_id: string
  name: string
  code: string
  industry: string
  primary_contact_name: string
  primary_contact_email: string
  portal_enabled: boolean
  created_at: string
}

export interface Portfolio {
  id: string
  org_id: string
  workspace_id: string
  name: string
  program_name: string
  owner_id: string | null
  description: string
  created_at: string
}

export interface ProjectTemplate {
  id: string
  org_id: string
  name: string
  description: string
  billing_model: BillingModel
  default_phases: { name: string; duration_weeks: number; milestone_title: string }[]
  default_roles: { role_label: string; hours_per_week: number; weeks: number; bill_rate: number; cost_rate: number }[]
  default_tasks: { title: string; phase_index: number; estimated_hours: number; priority: Priority }[]
}

export interface IntakeRequest {
  id: string
  org_id: string
  workspace_id: string
  client_id: string
  portfolio_id: string
  title: string
  summary: string
  requester_name: string
  owner_id: string | null
  priority: Priority
  status: IntakeStatus
  estimated_budget: number
  billing_model: BillingModel
  desired_start_date: string
  desired_end_date: string
  template_id: string | null
  converted_project_id: string | null
  created_at: string
  version: number
}

export interface Project {
  id: string
  org_id: string
  workspace_id: string
  portfolio_id: string
  client_id: string
  team_id: string | null
  code: string
  name: string
  description: string
  status: ProjectStatus
  health: ProjectHealth
  billing_model: BillingModel
  budget_amount: number
  planned_hours: number
  default_bill_rate: number
  start_date: string // YYYY-MM-DD
  end_date: string // YYYY-MM-DD
  baseline_start_date: string
  baseline_end_date: string
  manager_id: string | null
  client_visible: boolean
  created_at: string
  version: number
}

export interface ProjectPhase {
  id: string
  org_id: string
  project_id: string
  name: string
  order_index: number
  start_date: string
  end_date: string
  baseline_end_date: string
}

export interface Milestone {
  id: string
  org_id: string
  project_id: string
  phase_id: string | null
  title: string
  due_date: string
  baseline_due_date: string
  status: 'upcoming' | 'at_risk' | 'completed' | 'missed'
  depends_on_milestone_id: string | null
  client_published: boolean
  deliverable_summary: string
}

export interface Subtask {
  id: string
  title: string
  completed: boolean
}

export interface WorkItemComment {
  id: string
  author_id: string
  author_name: string
  body: string
  created_at: string
}

export interface WorkItemActivity {
  id: string
  actor_id: string
  actor_name: string
  action: string
  created_at: string
}

export interface WorkItem {
  id: string
  org_id: string
  project_id: string
  phase_id: string | null
  team_id: string | null
  title: string
  description: string | null
  assignee_id: string | null
  placeholder_role: string | null
  status: TaskStatus
  priority: Priority
  estimated_hours: number
  due_date: string | null
  completed_at: string | null
  blocker_reason: string | null
  depends_on_task_id: string | null
  subtasks: Subtask[]
  comments: WorkItemComment[]
  activity: WorkItemActivity[]
  client_published: boolean
  created_at: string
  version: number
}

export interface RiskIssue {
  id: string
  org_id: string
  project_id: string
  type: 'risk' | 'issue'
  title: string
  description: string
  severity: Priority
  status: 'open' | 'mitigating' | 'resolved'
  owner_id: string | null
  mitigation_plan: string
  due_date: string | null
  created_at: string
}

export interface ProjectStatusUpdate {
  id: string
  org_id: string
  project_id: string
  author_id: string
  health: ProjectHealth
  summary: string
  accomplishments: string
  next_steps: string
  published_to_client: boolean
  created_at: string
}

export interface CapacityAllocation {
  id: string
  org_id: string
  project_id: string
  user_id: string | null // null = role placeholder (unstaffed)
  placeholder_role: string | null
  week_start: string // YYYY-MM-DD (Monday)
  hours: number
  allocation_type: 'hard' | 'soft'
  bill_rate_override: number | null
  cost_rate_override: number | null
  notes: string
  version: number
}

export interface CapacityScenario {
  id: string
  org_id: string
  name: string
  description: string
  status: ScenarioStatus
  created_by: string
  created_at: string
  published_at: string | null
  published_by: string | null
  assumptions: {
    blended_placeholder_cost_rate: number
    blended_placeholder_bill_rate: number
    overallocation_slip_factor: number // weeks of slip per 40h overbooked on a project
    notes: string
  }
  allocations: CapacityAllocation[]
  /** Snapshot of the live allocations the draft was cloned from; publish applies only the difference. */
  base_allocations?: CapacityAllocation[]
  project_date_overrides: Record<string, { end_date: string }>
  publish_history: {
    published_at: string
    published_by_name: string
    summary: string
    hours_delta: number
    cost_delta: number
  }[]
  version: number
}

export interface BillableCode {
  id: string
  org_id: string
  code: string
  label: string
  billable: boolean
  rate_multiplier: number
}

export interface ActiveTimer {
  id: string
  org_id: string
  user_id: string
  project_id: string
  task_id: string | null
  billable_code_id: string | null
  notes: string
  status: 'running' | 'paused'
  started_at: string // ISO timestamp when timer originally started
  last_resumed_at: string | null // ISO timestamp of current running segment
  accumulated_seconds: number // seconds accumulated before current segment
  updated_at: string
}

export interface TimeEntryRevision {
  id: string
  changed_by: string
  changed_by_name: string
  changed_at: string
  reason: string
  previous_duration_seconds: number
  new_duration_seconds: number
  previous_notes: string | null
  new_notes: string | null
}

export interface TimeEntry {
  id: string
  org_id: string
  user_id: string
  project_id: string
  task_id: string | null
  timesheet_id: string | null
  billable_code_id: string | null
  billable: boolean
  entry_date: string // YYYY-MM-DD
  start_time: string // ISO
  end_time: string // ISO
  duration_seconds: number
  notes: string | null
  source: 'timer' | 'manual'
  approval_status: TimeEntryApprovalStatus
  idempotency_key: string | null
  revisions: TimeEntryRevision[]
  created_at: string
  version: number
}

export interface Timesheet {
  id: string
  org_id: string
  user_id: string
  week_start: string // YYYY-MM-DD (Monday)
  status: TimesheetStatus
  submitted_at: string | null
  reviewed_by: string | null
  reviewed_at: string | null
  review_comment: string | null
  version: number
}

export interface RateCard {
  id: string
  org_id: string
  project_id: string | null // null = org default for role
  role_label: string
  internal_cost_rate: number
  bill_rate: number
}

export interface NotificationItem {
  id: string
  org_id: string
  recipient_id: string
  category: 'assignment' | 'blocker' | 'approval' | 'mention' | 'schedule_change' | 'invite'
  title: string
  body: string
  link_to: string
  read: boolean
  created_at: string
}

export interface SavedView {
  id: string
  org_id: string
  user_id: string
  scope: 'portfolio' | 'projects' | 'capacity' | 'reports'
  name: string
  filters: Record<string, string>
  created_at: string
}

export interface AuditLogEntry {
  id: string
  org_id: string
  actor_id: string
  actor_name: string
  action: string
  entity_type: string
  entity_id: string
  details: string
  created_at: string
}

export interface WorkPulseDatabase {
  schema_version: number
  accounts: UserAccount[]
  organizations: Organization[]
  workspaces: Workspace[]
  teams: Team[]
  members: MemberProfile[]
  invitations: Invitation[]
  holidays: Holiday[]
  time_off: TimeOff[]
  clients: Client[]
  portfolios: Portfolio[]
  templates: ProjectTemplate[]
  intake_requests: IntakeRequest[]
  projects: Project[]
  phases: ProjectPhase[]
  milestones: Milestone[]
  work_items: WorkItem[]
  risks_issues: RiskIssue[]
  status_updates: ProjectStatusUpdate[]
  allocations: CapacityAllocation[]
  scenarios: CapacityScenario[]
  billable_codes: BillableCode[]
  active_timers: ActiveTimer[]
  time_entries: TimeEntry[]
  timesheets: Timesheet[]
  rate_cards: RateCard[]
  notifications: NotificationItem[]
  saved_views: SavedView[]
  audit_logs: AuditLogEntry[]
}

export interface SessionContext {
  accountId: string
  member: MemberProfile
  organization: Organization
}
