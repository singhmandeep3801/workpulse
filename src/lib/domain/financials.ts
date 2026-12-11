import type {
  BillableCode,
  CapacityAllocation,
  MemberProfile,
  Project,
  RateCard,
  TimeEntry,
  WorkItem,
} from '../../types'

export interface ProjectFinancialSummary {
  projectId: string
  projectCode: string
  projectName: string
  billingModel: Project['billing_model']
  budgetAmount: number
  estimatedHours: number
  plannedAllocatedHours: number
  loggedHours: number
  approvedHours: number
  unapprovedHours: number
  billableApprovedHours: number
  nonBillableApprovedHours: number
  plannedCost: number
  actualLoggedCost: number
  actualApprovedCost: number
  billableApprovedAmount: number
  recognizedRevenue: number
  forecastRemainingCost: number
  forecastTotalCost: number
  forecastMarginAmount: number
  forecastMarginPct: number
  budgetVarianceAmount: number
  burnRatePct: number
  derivationNotes: {
    estimatedHoursFormula: string
    loggedVsApprovedFormula: string
    actualCostFormula: string
    billableRevenueFormula: string
    forecastMarginFormula: string
  }
}

export function resolveMemberRates(
  member: MemberProfile | undefined,
  project: Project,
  rateCards: RateCard[],
  billableCode: BillableCode | undefined
): { costRate: number; billRate: number } {
  const projectCard = rateCards.find(
    (rc) => rc.project_id === project.id && member && rc.role_label.toLowerCase() === member.job_title.toLowerCase()
  )
  const orgCard = rateCards.find(
    (rc) => rc.project_id === null && member && rc.role_label.toLowerCase() === member.job_title.toLowerCase()
  )
  const costRate = projectCard?.internal_cost_rate ?? member?.internal_cost_rate ?? orgCard?.internal_cost_rate ?? 85
  const baseBill = projectCard?.bill_rate ?? member?.default_bill_rate ?? orgCard?.bill_rate ?? project.default_bill_rate ?? 165
  const multiplier = billableCode ? billableCode.rate_multiplier : 1
  return { costRate, billRate: baseBill * multiplier }
}

export function computeProjectFinancials(params: {
  project: Project
  workItems: WorkItem[]
  allocations: CapacityAllocation[]
  timeEntries: TimeEntry[]
  members: MemberProfile[]
  rateCards: RateCard[]
  billableCodes: BillableCode[]
  asOfDate?: string
}): ProjectFinancialSummary {
  const { project, workItems, allocations, timeEntries, members, rateCards, billableCodes, asOfDate } = params
  const memberMap = new Map(members.map((m) => [m.id, m]))
  const codeMap = new Map(billableCodes.map((b) => [b.id, b]))

  const projTasks = workItems.filter((w) => w.project_id === project.id)
  const projAllocs = allocations.filter((a) => a.project_id === project.id)
  const projEntries = timeEntries.filter((e) => e.project_id === project.id)

  const estimatedHours = projTasks.reduce((s, t) => s + t.estimated_hours, 0)
  const plannedAllocatedHours = projAllocs.reduce((s, a) => s + a.hours, 0)

  let loggedHours = 0
  let approvedHours = 0
  let unapprovedHours = 0
  let billableApprovedHours = 0
  let nonBillableApprovedHours = 0
  let actualLoggedCost = 0
  let actualApprovedCost = 0
  let billableApprovedAmount = 0

  for (const e of projEntries) {
    const hrs = e.duration_seconds / 3600
    const member = memberMap.get(e.user_id)
    const bCode = e.billable_code_id ? codeMap.get(e.billable_code_id) : undefined
    const { costRate, billRate } = resolveMemberRates(member, project, rateCards, bCode)

    loggedHours += hrs
    actualLoggedCost += hrs * costRate

    if (e.approval_status === 'approved') {
      approvedHours += hrs
      actualApprovedCost += hrs * costRate
      const isBillable = e.billable && (bCode ? bCode.billable : true) && project.billing_model !== 'non_billable'
      if (isBillable) {
        billableApprovedHours += hrs
        billableApprovedAmount += hrs * billRate
      } else {
        nonBillableApprovedHours += hrs
      }
    } else {
      unapprovedHours += hrs
    }
  }

  const todayIso = asOfDate ?? new Date().toISOString().slice(0, 10)
  let plannedCost = 0
  let forecastRemainingCost = 0
  for (const a of projAllocs) {
    const member = a.user_id ? memberMap.get(a.user_id) : undefined
    const costRate = a.cost_rate_override ?? member?.internal_cost_rate ?? 85
    plannedCost += a.hours * costRate
    if (a.week_start >= todayIso) {
      forecastRemainingCost += a.hours * costRate
    }
  }

  // Recognized / projected revenue depends strictly on billing model
  // Fixed fee: recognise revenue by percentage of completion (approved hours against the planned effort),
  // never more than the fee, instead of booking the whole fee on day one.
  const plannedEffort = Math.max(project.planned_hours || 0, estimatedHours, plannedAllocatedHours)
  const completionPct = plannedEffort > 0 ? Math.min(1, approvedHours / plannedEffort) : 0
  const recognizedRevenue =
    project.billing_model === 'fixed_fee'
      ? Math.round(project.budget_amount * completionPct * 100) / 100
      : project.billing_model === 'non_billable'
        ? 0
        : billableApprovedAmount

  const forecastRevenue =
    project.billing_model === 'fixed_fee'
      ? project.budget_amount
      : project.billing_model === 'non_billable'
        ? 0
        : Math.max(billableApprovedAmount, project.budget_amount)

  const forecastTotalCost = actualApprovedCost + forecastRemainingCost
  const forecastMarginAmount = forecastRevenue - forecastTotalCost
  const forecastMarginPct = forecastRevenue > 0 ? (forecastMarginAmount / forecastRevenue) * 100 : 0
  const budgetVarianceAmount = project.budget_amount - forecastTotalCost
  const burnRatePct = project.budget_amount > 0 ? (actualApprovedCost / project.budget_amount) * 100 : 0

  return {
    projectId: project.id,
    projectCode: project.code,
    projectName: project.name,
    billingModel: project.billing_model,
    budgetAmount: project.budget_amount,
    estimatedHours: Number(estimatedHours.toFixed(1)),
    plannedAllocatedHours: Number(plannedAllocatedHours.toFixed(1)),
    loggedHours: Number(loggedHours.toFixed(2)),
    approvedHours: Number(approvedHours.toFixed(2)),
    unapprovedHours: Number(unapprovedHours.toFixed(2)),
    billableApprovedHours: Number(billableApprovedHours.toFixed(2)),
    nonBillableApprovedHours: Number(nonBillableApprovedHours.toFixed(2)),
    plannedCost: Math.round(plannedCost),
    actualLoggedCost: Math.round(actualLoggedCost),
    actualApprovedCost: Math.round(actualApprovedCost),
    billableApprovedAmount: Math.round(billableApprovedAmount),
    recognizedRevenue: Math.round(recognizedRevenue),
    forecastRemainingCost: Math.round(forecastRemainingCost),
    forecastTotalCost: Math.round(forecastTotalCost),
    forecastMarginAmount: Math.round(forecastMarginAmount),
    forecastMarginPct: Number(forecastMarginPct.toFixed(1)),
    budgetVarianceAmount: Math.round(budgetVarianceAmount),
    burnRatePct: Number(burnRatePct.toFixed(1)),
    derivationNotes: {
      estimatedHoursFormula: `Sum of estimated_hours across ${projTasks.length} work items (${estimatedHours.toFixed(1)}h); planned bookings total ${plannedAllocatedHours.toFixed(1)}h.`,
      loggedVsApprovedFormula: `Total logged ${loggedHours.toFixed(2)}h = Approved ${approvedHours.toFixed(2)}h + Pending/Draft ${unapprovedHours.toFixed(2)}h.`,
      actualCostFormula: `Approved hours × member/project internal cost rate = $${Math.round(actualApprovedCost).toLocaleString()} (all logged = $${Math.round(actualLoggedCost).toLocaleString()}).`,
      billableRevenueFormula:
        project.billing_model === 'fixed_fee'
          ? `Fixed-fee contract capped at budget ($${project.budget_amount.toLocaleString()}); billable approved value tracked at $${Math.round(billableApprovedAmount).toLocaleString()}.`
          : project.billing_model === 'non_billable'
            ? `Internal non-billable project ($0 client billable).`
            : `T&M: ${billableApprovedHours.toFixed(2)}h approved billable × rate card = $${Math.round(billableApprovedAmount).toLocaleString()}.`,
      forecastMarginFormula: `Forecast Revenue ($${Math.round(forecastRevenue).toLocaleString()}) − [Approved Cost ($${Math.round(actualApprovedCost).toLocaleString()}) + Future Booked Cost ($${Math.round(forecastRemainingCost).toLocaleString()})] = $${Math.round(forecastMarginAmount).toLocaleString()} (${forecastMarginPct.toFixed(1)}%).`,
    },
  }
}
