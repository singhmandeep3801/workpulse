import type {
  CapacityAllocation,
  CapacityScenario,
  Holiday,
  MemberProfile,
  Milestone,
  Project,
  TimeOff,
  WorkItem,
} from '../../types'

export function toIsoDate(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function parseIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function getMondayOfWeek(dateInput: Date | string): string {
  const d = typeof dateInput === 'string' ? parseIsoDate(dateInput) : new Date(dateInput.getFullYear(), dateInput.getMonth(), dateInput.getDate())
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return toIsoDate(d)
}

export function addDaysIso(iso: string, days: number): string {
  const d = parseIsoDate(iso)
  d.setDate(d.getDate() + days)
  return toIsoDate(d)
}

export function generateWeekStarts(startMondayIso: string, count: number): string[] {
  const weeks: string[] = []
  for (let i = 0; i < count; i++) {
    weeks.push(addDaysIso(startMondayIso, i * 7))
  }
  return weeks
}

export interface PersonWeekSummary {
  userId: string
  weekStart: string
  baseCapacityHours: number
  holidayHours: number
  timeOffHours: number
  availableHours: number
  hardBookedHours: number
  softBookedHours: number
  totalBookedHours: number
  remainingHours: number
  utilizationPct: number
  overallocatedHours: number
  status: 'under' | 'balanced' | 'full' | 'overallocated' | 'unavailable'
  allocations: CapacityAllocation[]
}

export function computePersonWeekSummary(
  member: MemberProfile,
  weekStart: string,
  allocations: CapacityAllocation[],
  holidays: Holiday[],
  timeOff: TimeOff[],
  workingDays?: number[]
): PersonWeekSummary {
  // Working days come from the organization settings (1 = Monday ... 7 = Sunday); default Monday to Friday.
  const days = workingDays && workingDays.length > 0 ? workingDays : [1, 2, 3, 4, 5]
  const weekDays = days.filter((d) => d >= 1 && d <= 7).map((d) => addDaysIso(weekStart, d - 1))
  const baseCapacityHours = member.weekly_capacity_hours
  const dailyCapacity = weekDays.length > 0 ? baseCapacityHours / weekDays.length : 0

  // Per day: a holiday removes its share of a standard 8h day, scaled to the person's daily capacity
  // (so part-time staff lose proportionally); PTO removes its hours. Overlaps are not double-counted.
  let holidayHours = 0
  let timeOffHours = 0
  for (const wd of weekDays) {
    const hol = holidays
      .filter((h) => h.org_id === member.org_id && h.date === wd)
      .reduce((sum, h) => sum + Math.min(dailyCapacity, (h.hours / 8) * dailyCapacity), 0)
    const holidayCut = Math.min(dailyCapacity, hol)
    const pto = timeOff
      .filter((off) => off.user_id === member.id && off.status === 'approved' && wd >= off.start_date && wd <= off.end_date)
      .reduce((sum, off) => sum + off.hours_per_day, 0)
    const ptoCut = Math.min(dailyCapacity - holidayCut, pto)
    holidayHours += holidayCut
    timeOffHours += ptoCut
  }
  holidayHours = Math.round(holidayHours * 100) / 100
  timeOffHours = Math.round(timeOffHours * 100) / 100
  const availableHours = Math.max(0, Math.round((baseCapacityHours - holidayHours - timeOffHours) * 100) / 100)

  const matching = allocations.filter((a) => a.user_id === member.id && a.week_start === weekStart)
  const hardBookedHours = matching.filter((a) => a.allocation_type === 'hard').reduce((s, a) => s + a.hours, 0)
  const softBookedHours = matching.filter((a) => a.allocation_type === 'soft').reduce((s, a) => s + a.hours, 0)
  const totalBookedHours = hardBookedHours + softBookedHours
  const remainingHours = availableHours - totalBookedHours
  const overallocatedHours = Math.max(0, totalBookedHours - availableHours)
  const utilizationPct = availableHours > 0 ? Math.round((totalBookedHours / availableHours) * 100) : totalBookedHours > 0 ? 999 : 0

  let status: PersonWeekSummary['status'] = 'under'
  if (availableHours === 0 && totalBookedHours === 0) status = 'unavailable'
  else if (overallocatedHours > 0) status = 'overallocated'
  else if (utilizationPct >= 95) status = 'full'
  else if (utilizationPct >= 70) status = 'balanced'

  return {
    userId: member.id,
    weekStart,
    baseCapacityHours,
    holidayHours,
    timeOffHours,
    availableHours,
    hardBookedHours,
    softBookedHours,
    totalBookedHours,
    remainingHours,
    utilizationPct,
    overallocatedHours,
    status,
    allocations: matching,
  }
}

export interface DependencyConflict {
  id: string
  kind: 'milestone' | 'work_item'
  projectId: string
  itemId: string
  itemTitle: string
  predecessorTitle: string
  itemDate: string
  predecessorDate: string
  message: string
}

export function detectDependencyConflicts(
  milestones: Milestone[],
  workItems: WorkItem[]
): DependencyConflict[] {
  const conflicts: DependencyConflict[] = []
  const milestoneMap = new Map(milestones.map((m) => [m.id, m]))
  const taskMap = new Map(workItems.map((t) => [t.id, t]))

  for (const m of milestones) {
    if (!m.depends_on_milestone_id) continue
    const pred = milestoneMap.get(m.depends_on_milestone_id)
    if (pred && m.due_date < pred.due_date) {
      conflicts.push({
        id: `mc-${m.id}`,
        kind: 'milestone',
        projectId: m.project_id,
        itemId: m.id,
        itemTitle: m.title,
        predecessorTitle: pred.title,
        itemDate: m.due_date,
        predecessorDate: pred.due_date,
        message: `Milestone "${m.title}" (${m.due_date}) is scheduled before predecessor "${pred.title}" (${pred.due_date}).`,
      })
    }
  }

  for (const t of workItems) {
    if (!t.depends_on_task_id || !t.due_date) continue
    const pred = taskMap.get(t.depends_on_task_id)
    if (pred && pred.due_date && t.due_date < pred.due_date) {
      conflicts.push({
        id: `tc-${t.id}`,
        kind: 'work_item',
        projectId: t.project_id,
        itemId: t.id,
        itemTitle: t.title,
        predecessorTitle: pred.title,
        itemDate: t.due_date,
        predecessorDate: pred.due_date,
        message: `Work item "${t.title}" (${t.due_date}) is due before dependency "${pred.title}" (${pred.due_date}).`,
      })
    }
  }

  return conflicts
}

export interface UnstaffedDemandItem {
  id: string
  kind: 'placeholder_allocation' | 'unassigned_work_item'
  projectId: string
  projectName: string
  label: string
  weekStart: string | null
  hours: number
  allocationId?: string
  workItemId?: string
}

export function getUnstaffedDemandQueue(
  projects: Project[],
  allocations: CapacityAllocation[],
  workItems: WorkItem[]
): UnstaffedDemandItem[] {
  const projectMap = new Map(projects.map((p) => [p.id, p]))
  const queue: UnstaffedDemandItem[] = []

  for (const a of allocations) {
    if (a.user_id !== null) continue
    const proj = projectMap.get(a.project_id)
    if (!proj) continue
    queue.push({
      id: `alloc-${a.id}`,
      kind: 'placeholder_allocation',
      projectId: proj.id,
      projectName: proj.name,
      label: a.placeholder_role || 'Unstaffed Role Placeholder',
      weekStart: a.week_start,
      hours: a.hours,
      allocationId: a.id,
    })
  }

  for (const w of workItems) {
    if (w.assignee_id !== null || w.status === 'completed') continue
    const proj = projectMap.get(w.project_id)
    if (!proj) continue
    queue.push({
      id: `work-${w.id}`,
      kind: 'unassigned_work_item',
      projectId: proj.id,
      projectName: proj.name,
      label: `${w.title}${w.placeholder_role ? ` (${w.placeholder_role})` : ''}`,
      weekStart: w.due_date ? getMondayOfWeek(w.due_date) : null,
      hours: w.estimated_hours,
      workItemId: w.id,
    })
  }

  return queue
}

export interface ScenarioProjectImpact {
  projectId: string
  projectName: string
  publishedEndDate: string
  scenarioEndDate: string
  dateDeltaDays: number
  publishedHours: number
  scenarioHours: number
  publishedForecastCost: number
  scenarioForecastCost: number
  costDelta: number
  publishedForecastRevenue: number
  scenarioForecastRevenue: number
  marginDeltaPct: number
}

export interface ScenarioComparison {
  scenarioId: string
  scenarioName: string
  publishedOverallocatedHours: number
  scenarioOverallocatedHours: number
  overallocatedHoursDelta: number
  publishedConflictCount: number
  scenarioConflictCount: number
  publishedUnstaffedHours: number
  scenarioUnstaffedHours: number
  publishedTotalCost: number
  scenarioTotalCost: number
  totalCostDelta: number
  publishedTotalRevenue: number
  scenarioTotalRevenue: number
  totalRevenueDelta: number
  projectImpacts: ScenarioProjectImpact[]
  changedAllocationsCount: number
  assumptionsSummary: string[]
}

export function compareScenarioToPublished(params: {
  scenario: CapacityScenario
  publishedAllocations: CapacityAllocation[]
  members: MemberProfile[]
  projects: Project[]
  holidays: Holiday[]
  timeOff: TimeOff[]
  weeks: string[]
}): ScenarioComparison {
  const { scenario, publishedAllocations, members, projects, holidays, timeOff, weeks } = params
  const memberMap = new Map(members.map((m) => [m.id, m]))
  const deliveryMembers = members.filter((m) => m.active && m.role !== 'client_guest')

  const computeTotals = (allocs: CapacityAllocation[]) => {
    let overHours = 0
    let conflictCount = 0
    const overByProject = new Map<string, number>()

    for (const m of deliveryMembers) {
      for (const w of weeks) {
        const s = computePersonWeekSummary(m, w, allocs, holidays, timeOff)
        if (s.overallocatedHours > 0) {
          overHours += s.overallocatedHours
          conflictCount += 1
          const totalInWeek = s.totalBookedHours || 1
          for (const a of s.allocations) {
            const share = (a.hours / totalInWeek) * s.overallocatedHours
            overByProject.set(a.project_id, (overByProject.get(a.project_id) ?? 0) + share)
          }
        }
      }
    }

    const unstaffedHours = allocs.filter((a) => !a.user_id).reduce((s, a) => s + a.hours, 0)
    return { overHours, conflictCount, unstaffedHours, overByProject }
  }

  const pubStats = computeTotals(publishedAllocations)
  const scnStats = computeTotals(scenario.allocations)

  const rateForAlloc = (a: CapacityAllocation, proj: Project) => {
    const member = a.user_id ? memberMap.get(a.user_id) : null
    const costRate = a.cost_rate_override ?? member?.internal_cost_rate ?? scenario.assumptions.blended_placeholder_cost_rate
    const billRate = a.bill_rate_override ?? member?.default_bill_rate ?? proj.default_bill_rate ?? scenario.assumptions.blended_placeholder_bill_rate
    return { costRate, billRate }
  }

  let publishedTotalCost = 0
  let scenarioTotalCost = 0
  let publishedTotalRevenue = 0
  let scenarioTotalRevenue = 0
  const projectImpacts: ScenarioProjectImpact[] = []

  for (const proj of projects) {
    const pubProj = publishedAllocations.filter((a) => a.project_id === proj.id)
    const scnProj = scenario.allocations.filter((a) => a.project_id === proj.id)

    const pubHours = pubProj.reduce((s, a) => s + a.hours, 0)
    const scnHours = scnProj.reduce((s, a) => s + a.hours, 0)

    const pubCost = pubProj.reduce((s, a) => s + a.hours * rateForAlloc(a, proj).costRate, 0)
    const scnCost = scnProj.reduce((s, a) => s + a.hours * rateForAlloc(a, proj).costRate, 0)

    const pubRev =
      proj.billing_model === 'fixed_fee'
        ? proj.budget_amount
        : proj.billing_model === 'non_billable'
          ? 0
          : pubProj.reduce((s, a) => s + a.hours * rateForAlloc(a, proj).billRate, 0)

    const scnRev =
      proj.billing_model === 'fixed_fee'
        ? proj.budget_amount
        : proj.billing_model === 'non_billable'
          ? 0
          : scnProj.reduce((s, a) => s + a.hours * rateForAlloc(a, proj).billRate, 0)

    publishedTotalCost += pubCost
    scenarioTotalCost += scnCost
    publishedTotalRevenue += pubRev
    scenarioTotalRevenue += scnRev

    // Projected delivery date shift based on explicit override OR overallocation slip delta
    const pubOver = pubStats.overByProject.get(proj.id) ?? 0
    const scnOver = scnStats.overByProject.get(proj.id) ?? 0
    const slipWeeksDelta = ((scnOver - pubOver) / 40) * scenario.assumptions.overallocation_slip_factor
    const autoDeltaDays = Math.round(slipWeeksDelta * 7)
    const explicitEnd = scenario.project_date_overrides[proj.id]?.end_date
    const scenarioEndDate = explicitEnd ?? addDaysIso(proj.end_date, autoDeltaDays)
    const dateDeltaDays = Math.round(
      (parseIsoDate(scenarioEndDate).getTime() - parseIsoDate(proj.end_date).getTime()) / (1000 * 60 * 60 * 24)
    )

    const pubMargin = pubRev > 0 ? ((pubRev - pubCost) / pubRev) * 100 : 0
    const scnMargin = scnRev > 0 ? ((scnRev - scnCost) / scnRev) * 100 : 0

    projectImpacts.push({
      projectId: proj.id,
      projectName: proj.name,
      publishedEndDate: proj.end_date,
      scenarioEndDate,
      dateDeltaDays,
      publishedHours: pubHours,
      scenarioHours: scnHours,
      publishedForecastCost: Math.round(pubCost),
      scenarioForecastCost: Math.round(scnCost),
      costDelta: Math.round(scnCost - pubCost),
      publishedForecastRevenue: Math.round(pubRev),
      scenarioForecastRevenue: Math.round(scnRev),
      marginDeltaPct: Number((scnMargin - pubMargin).toFixed(1)),
    })
  }

  // Count changed allocations
  const pubMap = new Map(publishedAllocations.map((a) => [a.id, `${a.user_id}|${a.week_start}|${a.hours}|${a.project_id}|${a.allocation_type}`]))
  const scnMap = new Map(scenario.allocations.map((a) => [a.id, `${a.user_id}|${a.week_start}|${a.hours}|${a.project_id}|${a.allocation_type}`]))
  let changedAllocationsCount = 0
  for (const [id, sig] of scnMap) {
    if (pubMap.get(id) !== sig) changedAllocationsCount++
  }
  for (const id of pubMap.keys()) {
    if (!scnMap.has(id)) changedAllocationsCount++
  }

  return {
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    publishedOverallocatedHours: Number(pubStats.overHours.toFixed(1)),
    scenarioOverallocatedHours: Number(scnStats.overHours.toFixed(1)),
    overallocatedHoursDelta: Number((scnStats.overHours - pubStats.overHours).toFixed(1)),
    publishedConflictCount: pubStats.conflictCount,
    scenarioConflictCount: scnStats.conflictCount,
    publishedUnstaffedHours: Number(pubStats.unstaffedHours.toFixed(1)),
    scenarioUnstaffedHours: Number(scnStats.unstaffedHours.toFixed(1)),
    publishedTotalCost: Math.round(publishedTotalCost),
    scenarioTotalCost: Math.round(scenarioTotalCost),
    totalCostDelta: Math.round(scenarioTotalCost - publishedTotalCost),
    publishedTotalRevenue: Math.round(publishedTotalRevenue),
    scenarioTotalRevenue: Math.round(scenarioTotalRevenue),
    totalRevenueDelta: Math.round(scenarioTotalRevenue - publishedTotalRevenue),
    projectImpacts,
    changedAllocationsCount,
    assumptionsSummary: [
      `Named staff use individual internal cost & bill rates; unstaffed placeholders use blended $${scenario.assumptions.blended_placeholder_cost_rate}/h cost and $${scenario.assumptions.blended_placeholder_bill_rate}/h bill.`,
      `Overallocated hours on competing projects project a schedule slip of ${scenario.assumptions.overallocation_slip_factor} week(s) per 40h of contention unless overridden.`,
      `Fixed-fee project revenue remains capped at contract budget; T&M revenue scales with booked billable hours.`,
    ],
  }
}
