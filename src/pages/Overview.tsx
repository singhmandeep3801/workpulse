import { useMemo } from 'react'
import { Link, Navigate } from 'react-router-dom'
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
} from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { hasPermission } from '@/lib/domain/permissions'
import {
  addDaysIso,
  computePersonWeekSummary,
  detectDependencyConflicts,
  generateWeekStarts,
  getMondayOfWeek,
  getUnstaffedDemandQueue,
} from '@/lib/domain/capacity'
import { computeProjectFinancials } from '@/lib/domain/financials'
import { computeTruthfulTaskCohorts } from '@/lib/domain/reporting'
import { BillingModelBadge, formatCurrency, HealthBadge } from '@/components/StatusPrimitives'
import {
  AvatarChip,
  HorizontalMeter,
  RadialGauge,
  WorkflowPipelineDiagram,
} from '@/components/VisualPrimitives'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

export default function Overview() {
  const { member, role } = useAuth()
  const { data, isLoading } = useWorkspaceData()

  const thisMonday = useMemo(() => getMondayOfWeek(new Date()), [])
  const weeks = useMemo(() => generateWeekStarts(thisMonday, 4), [thisMonday])

  if (role === 'client_guest') return <Navigate to="/client-portal" replace />
  if (role === 'worker') return <Navigate to="/my-work" replace />

  if (isLoading || !data || !member) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-72" />
      </div>
    )
  }

  const canFinance = hasPermission(role, 'finance.view')
  const activeProjects = data.projects.filter((p) => p.status === 'active' || p.status === 'planning')
  const openIntakes = data.intake_requests.filter((r) => r.status !== 'converted' && r.status !== 'rejected')

  const cohort = computeTruthfulTaskCohorts(data.work_items, {
    from: thisMonday,
    to: addDaysIso(thisMonday, 6),
    label: 'This week',
  })

  const deliveryMembers = data.members.filter((m) => m.active && m.role !== 'client_guest' && m.weekly_capacity_hours > 0)

  // Current week workload chart data per person
  const teamLoadChart = deliveryMembers.map((m) => {
    const s = computePersonWeekSummary(m, thisMonday, data.allocations, data.holidays, data.time_off, data.organization.settings.working_days)
    return {
      name: m.full_name.split(' ')[0],
      fullName: m.full_name,
      booked: s.totalBookedHours,
      available: s.availableHours,
      over: s.overallocatedHours > 0,
      pct: s.utilizationPct,
    }
  })

  const overallocations: { memberName: string; week: string; overHours: number; pct: number }[] = []
  for (const m of deliveryMembers) {
    for (const w of weeks) {
      const s = computePersonWeekSummary(m, w, data.allocations, data.holidays, data.time_off, data.organization.settings.working_days)
      if (s.overallocatedHours > 0) {
        overallocations.push({ memberName: m.full_name, week: w, overHours: s.overallocatedHours, pct: s.utilizationPct })
      }
    }
  }
  const totalOverHours = overallocations.reduce((s, o) => s + o.overHours, 0)
  const unstaffedQueue = getUnstaffedDemandQueue(data.projects, data.allocations, data.work_items)
  const depConflicts = detectDependencyConflicts(data.milestones, data.work_items)
  const blockedTasks = data.work_items.filter((w) => w.status === 'blocked')
  const submittedTimesheets = data.timesheets.filter((t) => t.status === 'submitted')

  // Task status donut chart
  const statusDonut = [
    { name: 'Completed', value: data.work_items.filter((w) => w.status === 'completed').length, color: '#10b981' },
    { name: 'In Progress', value: data.work_items.filter((w) => w.status === 'in_progress' || w.status === 'in_review').length, color: '#2563eb' },
    { name: 'To Do', value: data.work_items.filter((w) => w.status === 'todo').length, color: '#94a3b8' },
    { name: 'Blocked', value: blockedTasks.length, color: '#dc2626' },
  ].filter((d) => d.value > 0)

  const projectFinancials = canFinance
    ? activeProjects.map((project) =>
        computeProjectFinancials({
          project,
          workItems: data.work_items,
          allocations: data.allocations,
          timeEntries: data.time_entries,
          members: data.members,
          rateCards: data.rate_cards,
          billableCodes: data.billable_codes,
        })
      )
    : []

  const totalBudget = projectFinancials.reduce((s, f) => s + f.budgetAmount, 0)
  const totalForecastMargin = projectFinancials.reduce((s, f) => s + f.forecastMarginAmount, 0)
  const avgMarginPct = totalBudget > 0 ? Math.round((totalForecastMargin / totalBudget) * 100) : 0
  const onTrackCount = activeProjects.filter((p) => p.health === 'on_track').length
  const onTrackPct = activeProjects.length > 0 ? Math.round((onTrackCount / activeProjects.length) * 100) : 100
  const totalBookedNow = teamLoadChart.reduce((s, t) => s + t.booked, 0)
  const totalAvailNow = teamLoadChart.reduce((s, t) => s + t.available, 0)
  const teamUtilPct = totalAvailNow > 0 ? Math.round((totalBookedNow / totalAvailNow) * 100) : 0

  // Compact visual attention pills
  const alerts: { id: string; tone: 'red' | 'amber' | 'blue'; tag: string; title: string; to: string }[] = []
  if (overallocations.length > 0) {
    alerts.push({
      id: 'ex-overalloc',
      tone: 'red',
      tag: 'Capacity',
      title: `${overallocations[0].memberName} at ${overallocations[0].pct}% (+${totalOverHours}h total)`,
      to: '/capacity',
    })
  }
  for (const c of depConflicts.slice(0, 1)) {
    alerts.push({ id: c.id, tone: 'amber', tag: 'Schedule', title: `Conflict: ${c.itemTitle}`, to: `/projects/${c.projectId}` })
  }
  for (const b of blockedTasks.slice(0, 2)) {
    alerts.push({ id: `blk-${b.id}`, tone: 'red', tag: 'Blocked', title: b.title, to: `/projects/${b.project_id}` })
  }
  if (submittedTimesheets.length > 0) {
    alerts.push({ id: 'ex-ts', tone: 'blue', tag: 'Approvals', title: `${submittedTimesheets.length} timesheet(s) to review`, to: '/timesheets' })
  }
  if (unstaffedQueue.length > 0) {
    alerts.push({ id: 'ex-unstaffed', tone: 'amber', tag: 'Unstaffed', title: `${unstaffedQueue.length} open role / task(s)`, to: '/capacity' })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight">Operations Overview</h1>
        <div className="flex gap-2">
          {hasPermission(role, 'nav.capacity') && (
            <Button asChild size="sm" className="h-8 text-xs">
              <Link to="/capacity">Capacity Grid →</Link>
            </Button>
          )}
          {hasPermission(role, 'nav.portfolio') && (
            <Button asChild size="sm" variant="outline" className="h-8 text-xs">
              <Link to="/portfolio">Intake ({openIntakes.length})</Link>
            </Button>
          )}
        </div>
      </div>

      {/* Interactive Visual Workflow Map */}
      <WorkflowPipelineDiagram
        intakeCount={openIntakes.length}
        activeProjects={activeProjects.length}
        overallocatedCount={overallocations.length}
        pendingTimesheets={submittedTimesheets.length}
        marginPct={canFinance ? avgMarginPct : null}
        publishedProjects={data.projects.filter((p) => p.client_visible).length}
        canFinance={canFinance}
      />

      {/* 4 Visual Radial Gauge Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3.5 p-4">
            <RadialGauge
              value={onTrackPct}
              color={onTrackPct >= 70 ? '#10b981' : '#f59e0b'}
              centerLabel={`${onTrackPct}%`}
              subLabel="healthy"
            />
            <div className="min-w-0">
              <div className="text-xs font-medium text-muted-foreground">Active Portfolio</div>
              <div className="text-xl font-bold">{activeProjects.length} projects</div>
              <div className="text-[11px] text-muted-foreground">{activeProjects.length - onTrackCount} need attention</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3.5 p-4">
            <RadialGauge
              value={Math.min(100, teamUtilPct)}
              color={totalOverHours > 0 ? '#dc2626' : '#2563eb'}
              centerLabel={`${teamUtilPct}%`}
              subLabel="load"
            />
            <div className="min-w-0">
              <div className="text-xs font-medium text-muted-foreground">This Week Load</div>
              <div className="text-xl font-bold">{totalOverHours > 0 ? `+${totalOverHours}h over` : 'Balanced'}</div>
              <div className="text-[11px] text-muted-foreground">{unstaffedQueue.length} unstaffed items</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3.5 p-4">
            <RadialGauge
              value={cohort.cohortCompletionRatePct}
              color="#10b981"
              centerLabel={`${cohort.completedInPeriod.length}`}
              subLabel="done"
            />
            <div className="min-w-0">
              <div className="text-xs font-medium text-muted-foreground">Completed This Week</div>
              <div className="text-xl font-bold">{cohort.cohortCompletionRatePct}% cohort</div>
              <div className="text-[11px] text-muted-foreground">{cohort.outstandingAsOfEndDate.length} still open</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center gap-3.5 p-4">
            <RadialGauge
              value={canFinance ? Math.max(0, avgMarginPct) : Math.max(0, 100 - submittedTimesheets.length * 20)}
              color={canFinance ? '#4f46e5' : '#2563eb'}
              centerLabel={canFinance ? `${avgMarginPct}%` : `${submittedTimesheets.length}`}
              subLabel={canFinance ? 'margin' : 'pending'}
            />
            <div className="min-w-0">
              <div className="text-xs font-medium text-muted-foreground">{canFinance ? 'Forecast Margin' : 'Timesheets'}</div>
              <div className="text-xl font-bold">
                {canFinance ? formatCurrency(totalForecastMargin) : `${submittedTimesheets.length} to review`}
              </div>
              <div className="text-[11px] text-muted-foreground">
                {canFinance ? `of ${formatCurrency(totalBudget)}` : `${data.timesheets.filter((t) => t.status === 'approved').length} approved`}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Visual Charts Row: Team Workload Bars + Work Status Donut */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
            <CardTitle className="text-sm font-semibold">Team Workload vs 40h Capacity</CardTitle>
            <Link to="/capacity" className="shrink-0 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline">Rebalance →</Link>
          </CardHeader>
          <CardContent className="h-56 pt-2">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={teamLoadChart} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="name" fontSize={11} />
                <YAxis fontSize={11} unit="h" />
                <Tooltip
                  formatter={(val: number, _k, item) => [`${val}h (${item.payload.pct}%)`, 'Booked']}
                />
                <ReferenceLine y={40} stroke="#64748b" strokeDasharray="4 4" label={{ value: '40h cap', position: 'insideTopRight', fontSize: 10, fill: '#475569' }} />
                <Bar dataKey="booked" radius={[6, 6, 0, 0]} maxBarSize={42}>
                  {teamLoadChart.map((entry) => (
                    <Cell key={entry.name} fill={entry.over ? '#dc2626' : entry.pct >= 70 ? '#2563eb' : '#10b981'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-1">
            <CardTitle className="text-sm font-semibold">Work Health Breakdown</CardTitle>
            <Link to="/reports" className="shrink-0 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline">Reports →</Link>
          </CardHeader>
          <CardContent className="flex h-56 items-center gap-3">
            <div className="h-44 w-44 shrink-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusDonut} dataKey="value" nameKey="name" innerRadius={42} outerRadius={68} paddingAngle={3}>
                    {statusDonut.map((s) => <Cell key={s.name} fill={s.color} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-2 text-xs">
              {statusDonut.map((s) => (
                <div key={s.name} className="flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: s.color }} />
                    <span className="font-medium">{s.name}</span>
                  </span>
                  <span className="font-mono font-bold">{s.value}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Compact Attention Queue + Visual Project Progress Cards */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-semibold">Needs Attention</CardTitle>
            <span className="shrink-0 whitespace-nowrap rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 border border-red-200">
              {alerts.length} open
            </span>
          </CardHeader>
          <CardContent className="space-y-2">
            {alerts.length === 0 ? (
              <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed p-6 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4" /> Everything on track
              </div>
            ) : (
              alerts.map((ex) => (
                <Link
                  key={ex.id}
                  to={ex.to}
                  className="group flex min-w-0 items-center justify-between gap-2 rounded-lg border bg-background px-3 py-2.5 transition hover:border-blue-400 hover:bg-blue-50/40"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {ex.tone === 'red' ? (
                      <AlertOctagon className="h-4 w-4 shrink-0 text-red-600" />
                    ) : ex.tone === 'amber' ? (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    ) : (
                      <CalendarClock className="h-4 w-4 shrink-0 text-blue-600" />
                    )}
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase text-muted-foreground shrink-0">
                      {ex.tag}
                    </span>
                    <span className="truncate text-xs font-semibold">{ex.title}</span>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground group-hover:translate-x-0.5 group-hover:text-blue-600" />
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="text-sm font-semibold">Active Projects</CardTitle>
            <Link to="/projects" className="shrink-0 whitespace-nowrap text-xs font-medium text-blue-700 hover:underline">View all →</Link>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2">
            {activeProjects.slice(0, 6).map((p) => {
              const client = data.clients.find((c) => c.id === p.client_id)
              const pm = data.members.find((m) => m.id === p.manager_id)
              const tasks = data.work_items.filter((w) => w.project_id === p.id)
              const done = tasks.filter((w) => w.status === 'completed').length
              const pct = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0
              return (
                <Link
                  key={p.id}
                  to={`/projects/${p.id}`}
                  className="min-w-0 rounded-lg border bg-background p-3 transition hover:border-blue-400 hover:shadow-sm space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[10px] font-mono font-semibold text-muted-foreground">{p.code} · {client?.name ?? 'Internal'}</div>
                      <div className="truncate text-xs font-bold text-foreground">{p.name}</div>
                    </div>
                    <HealthBadge health={p.health} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-[10px] text-muted-foreground">
                      <span>Delivery ({done}/{tasks.length})</span>
                      <span className="font-mono font-semibold">{pct}%</span>
                    </div>
                    <HorizontalMeter value={done} max={Math.max(1, tasks.length)} tone={p.health === 'at_risk' ? 'amber' : 'blue'} />
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    {pm ? <AvatarChip name={pm.full_name} size="xs" /> : <span className="text-[10px] text-muted-foreground">Unassigned</span>}
                    <div className="flex items-center gap-1.5">
                      <BillingModelBadge model={p.billing_model} />
                      {canFinance && <span className="font-mono text-[11px] font-semibold">{formatCurrency(p.budget_amount)}</span>}
                    </div>
                  </div>
                </Link>
              )
            })}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
