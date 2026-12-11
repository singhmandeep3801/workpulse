import type {
  CapacityAllocation,
  Holiday,
  MemberProfile,
  Milestone,
  Project,
  TimeEntry,
  TimeOff,
  WorkItem,
} from '../../types'
import { computePersonWeekSummary, generateWeekStarts, getMondayOfWeek } from './capacity'

export interface PeriodBounds {
  from: string // YYYY-MM-DD
  to: string   // YYYY-MM-DD
  label: string
}

export interface TruthfulTaskCohortReport {
  period: PeriodBounds
  /** Tasks whose completed_at timestamp falls inside [from, to], regardless of when created */
  completedInPeriod: WorkItem[]
  /** Tasks created inside [from, to] (the created cohort) */
  createdInPeriodCohort: WorkItem[]
  /** Subset of createdInPeriodCohort that are currently completed */
  createdCohortCompleted: WorkItem[]
  /** Completion rate strictly for the created-in-period cohort */
  cohortCompletionRatePct: number
  /** Tasks incomplete as of period.to (created on or before period.to, and either not completed or completed after period.to) */
  outstandingAsOfEndDate: WorkItem[]
  /** Tasks overdue as of period.to */
  overdueAsOfEndDate: WorkItem[]
}

export function computeTruthfulTaskCohorts(workItems: WorkItem[], period: PeriodBounds): TruthfulTaskCohortReport {
  const fromStart = `${period.from}T00:00:00.000Z`
  const toEnd = `${period.to}T23:59:59.999Z`

  const completedInPeriod = workItems.filter(
    (w) => w.status === 'completed' && w.completed_at !== null && w.completed_at >= fromStart && w.completed_at <= toEnd
  )

  const createdInPeriodCohort = workItems.filter(
    (w) => w.created_at >= fromStart && w.created_at <= toEnd
  )

  const createdCohortCompleted = createdInPeriodCohort.filter((w) => w.status === 'completed')
  const cohortCompletionRatePct =
    createdInPeriodCohort.length === 0
      ? 0
      : Math.round((createdCohortCompleted.length / createdInPeriodCohort.length) * 100)

  const outstandingAsOfEndDate = workItems.filter((w) => {
    const existedByEnd = w.created_at <= toEnd
    if (!existedByEnd) return false
    if (w.status !== 'completed') return true
    return w.completed_at !== null && w.completed_at > toEnd
  })

  const overdueAsOfEndDate = outstandingAsOfEndDate.filter(
    (w) => w.due_date !== null && w.due_date < period.to
  )

  return {
    period,
    completedInPeriod,
    createdInPeriodCohort,
    createdCohortCompleted,
    cohortCompletionRatePct,
    outstandingAsOfEndDate,
    overdueAsOfEndDate,
  }
}

export interface UtilizationRow {
  memberId: string
  memberName: string
  roleTitle: string
  teamId: string | null
  availableHours: number
  bookedHours: number
  loggedHours: number
  approvedHours: number
  billableApprovedHours: number
  scheduledUtilizationPct: number
  actualUtilizationPct: number
  billableUtilizationPct: number
}

export function computeUtilizationReport(params: {
  members: MemberProfile[]
  allocations: CapacityAllocation[]
  timeEntries: TimeEntry[]
  holidays: Holiday[]
  timeOff: TimeOff[]
  period: PeriodBounds
}): UtilizationRow[] {
  const { members, allocations, timeEntries, holidays, timeOff, period } = params
  const firstMonday = getMondayOfWeek(period.from)
  const lastMonday = getMondayOfWeek(period.to)
  const weeks: string[] = []
  let cursor = firstMonday
  let guard = 0
  while (cursor <= lastMonday && guard < 26) {
    weeks.push(cursor)
    cursor = generateWeekStarts(cursor, 2)[1]
    guard++
  }

  return members
    .filter((m) => m.active && m.role !== 'client_guest')
    .map((m) => {
      let availableHours = 0
      let bookedHours = 0
      for (const w of weeks) {
        const summary = computePersonWeekSummary(m, w, allocations, holidays, timeOff)
        availableHours += summary.availableHours
        bookedHours += summary.totalBookedHours
      }
      const userEntries = timeEntries.filter(
        (e) => e.user_id === m.id && e.entry_date >= period.from && e.entry_date <= period.to
      )
      const loggedHours = userEntries.reduce((s, e) => s + e.duration_seconds / 3600, 0)
      const approvedHours = userEntries
        .filter((e) => e.approval_status === 'approved')
        .reduce((s, e) => s + e.duration_seconds / 3600, 0)
      const billableApprovedHours = userEntries
        .filter((e) => e.approval_status === 'approved' && e.billable)
        .reduce((s, e) => s + e.duration_seconds / 3600, 0)

      return {
        memberId: m.id,
        memberName: m.full_name,
        roleTitle: m.job_title,
        teamId: m.team_id,
        availableHours: Number(availableHours.toFixed(1)),
        bookedHours: Number(bookedHours.toFixed(1)),
        loggedHours: Number(loggedHours.toFixed(2)),
        approvedHours: Number(approvedHours.toFixed(2)),
        billableApprovedHours: Number(billableApprovedHours.toFixed(2)),
        scheduledUtilizationPct: availableHours > 0 ? Math.round((bookedHours / availableHours) * 100) : 0,
        actualUtilizationPct: availableHours > 0 ? Math.round((loggedHours / availableHours) * 100) : 0,
        billableUtilizationPct: availableHours > 0 ? Math.round((billableApprovedHours / availableHours) * 100) : 0,
      }
    })
}

export interface MilestoneHealthSummary {
  total: number
  completed: number
  onTrack: number
  atRiskOrMissed: number
  slippedFromBaseline: number
  items: (Milestone & { projectName: string; baselineSlipDays: number })[]
}

export function computeMilestoneReport(milestones: Milestone[], projects: Project[]): MilestoneHealthSummary {
  const projMap = new Map(projects.map((p) => [p.id, p]))
  const items = milestones.map((m) => {
    const slipMs = new Date(m.due_date).getTime() - new Date(m.baseline_due_date).getTime()
    return {
      ...m,
      projectName: projMap.get(m.project_id)?.name ?? 'Unknown Project',
      baselineSlipDays: Math.round(slipMs / (1000 * 60 * 60 * 24)),
    }
  })

  return {
    total: items.length,
    completed: items.filter((i) => i.status === 'completed').length,
    onTrack: items.filter((i) => i.status === 'upcoming').length,
    atRiskOrMissed: items.filter((i) => i.status === 'at_risk' || i.status === 'missed').length,
    slippedFromBaseline: items.filter((i) => i.baselineSlipDays > 0).length,
    items,
  }
}

export function serializeToCsv(headers: string[], rows: (string | number | boolean | null | undefined)[][]): string {
  const escape = (val: string | number | boolean | null | undefined): string => {
    let str = val === null || val === undefined ? '' : String(val)
    // Neutralise spreadsheet formulas (CSV injection): text starting with = + - @ tab or CR is prefixed with '
    if (typeof val === 'string' && /^[=+\-@\t\r]/.test(str)) str = `'${str}`
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`
    }
    return str
  }
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n')
}
