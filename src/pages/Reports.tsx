import { useMemo, useState } from 'react'
import { Bookmark, Download, Eye, Info, Trash2 } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { AvatarChip, HorizontalMeter, RadialGauge } from '@/components/VisualPrimitives'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { hasPermission } from '@/lib/domain/permissions'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { addDaysIso, getMondayOfWeek } from '@/lib/domain/capacity'
import { computeProjectFinancials } from '@/lib/domain/financials'
import {
  computeMilestoneReport,
  computeTruthfulTaskCohorts,
  computeUtilizationReport,
  serializeToCsv,
  type PeriodBounds,
} from '@/lib/domain/reporting'
import { downloadCsv, formatCurrency, TaskStatusBadge } from '@/components/StatusPrimitives'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { WorkItem } from '@/types'

type RangePreset = 'this_week' | 'last_week' | 'this_month' | 'last_30_days'
type ReportTab = 'delivery' | 'overdue' | 'utilization' | 'time' | 'budget'

function buildBounds(preset: RangePreset): PeriodBounds {
  const today = new Date()
  const thisMon = getMondayOfWeek(today)
  if (preset === 'this_week') return { from: thisMon, to: addDaysIso(thisMon, 6), label: 'This week' }
  if (preset === 'last_week') {
    const prev = addDaysIso(thisMon, -7)
    return { from: prev, to: addDaysIso(prev, 6), label: 'Last week' }
  }
  if (preset === 'this_month') {
    const start = new Date(today.getFullYear(), today.getMonth(), 1).toISOString().slice(0, 10)
    const end = new Date(today.getFullYear(), today.getMonth() + 1, 0).toISOString().slice(0, 10)
    return { from: start, to: end, label: 'This month' }
  }
  return { from: addDaysIso(today.toISOString().slice(0, 10), -30), to: today.toISOString().slice(0, 10), label: 'Last 30 days' }
}

export default function Reports() {
  const { member, role } = useAuth()
  const { data } = useWorkspaceData()
  const [rangePreset, setRangePreset] = useState<RangePreset>('this_week')
  const [clientFilter, setClientFilter] = useState('all')
  const [teamFilter, setTeamFilter] = useState('all')
  const [projectFilter, setProjectFilter] = useState('all')
  const [tab, setTab] = useState<ReportTab>('delivery')
  const [savedName, setSavedName] = useState('')
  const [drilldown, setDrilldown] = useState<{ title: string; subtitle: string; items: WorkItem[] } | null>(null)

  const period = useMemo(() => buildBounds(rangePreset), [rangePreset])

  if (!data || !member) return null

  const canFinance = hasPermission(role, 'finance.view')
  const canExport = hasPermission(role, 'reports.export')

  const scopedProjects = data.projects.filter((p) => {
    if (clientFilter !== 'all' && p.client_id !== clientFilter) return false
    if (teamFilter !== 'all' && p.team_id !== teamFilter) return false
    if (projectFilter !== 'all' && p.id !== projectFilter) return false
    return true
  })
  const scopedProjectIds = new Set(scopedProjects.map((p) => p.id))

  const scopedWorkItems = data.work_items.filter((w) => scopedProjectIds.has(w.project_id))
  const scopedMilestones = data.milestones.filter((m) => scopedProjectIds.has(m.project_id))
  const scopedTimeEntries = data.time_entries.filter(
    (e) => scopedProjectIds.has(e.project_id) && e.entry_date >= period.from && e.entry_date <= period.to
  )
  const scopedMembers = data.members.filter(
    (m) => m.active && m.role !== 'client_guest' && (teamFilter === 'all' || m.team_id === teamFilter)
  )

  const cohort = computeTruthfulTaskCohorts(scopedWorkItems, period)
  const milestoneSummary = computeMilestoneReport(scopedMilestones, scopedProjects)
  const utilizationRows = computeUtilizationReport({
    members: scopedMembers,
    allocations: data.allocations.filter((a) => scopedProjectIds.has(a.project_id)),
    timeEntries: data.time_entries.filter((e) => scopedProjectIds.has(e.project_id)),
    holidays: data.holidays,
    timeOff: data.time_off,
    period,
  })
  const financialRows = canFinance
    ? scopedProjects.map((project) =>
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

  const totalLoggedHours = scopedTimeEntries.reduce((s, e) => s + e.duration_seconds / 3600, 0)
  const totalApprovedHours = scopedTimeEntries.filter((e) => e.approval_status === 'approved').reduce((s, e) => s + e.duration_seconds / 3600, 0)
  const totalBillableApproved = scopedTimeEntries.filter((e) => e.approval_status === 'approved' && e.billable).reduce((s, e) => s + e.duration_seconds / 3600, 0)

  const hoursByProjectChart = scopedProjects.map((p) => {
    const entries = scopedTimeEntries.filter((e) => e.project_id === p.id)
    return {
      code: p.code,
      logged: Number((entries.reduce((s, e) => s + e.duration_seconds, 0) / 3600).toFixed(1)),
      approved: Number((entries.filter((e) => e.approval_status === 'approved').reduce((s, e) => s + e.duration_seconds, 0) / 3600).toFixed(1)),
    }
  })

  const savedReports = data.saved_views.filter((v) => v.scope === 'reports')

  const handleSaveReport = () => {
    if (!savedName.trim()) return
    workpulseEngine.saveView(member, {
      scope: 'reports',
      name: savedName,
      filters: { range: rangePreset, client: clientFilter, team: teamFilter, project: projectFilter, tab },
    })
    toast.success(`Saved report preset "${savedName}".`)
    setSavedName('')
  }

  const handleExportCsv = () => {
    if (!canExport) return toast.error('Your role does not include report CSV export.')
    if (tab === 'utilization') {
      const csv = serializeToCsv(
        ['Person', 'Role', 'Available Hours', 'Booked Hours', 'Logged Hours', 'Approved Hours', 'Scheduled Util %', 'Billable Util %'],
        utilizationRows.map((u) => [
          u.memberName, u.roleTitle, u.availableHours, u.bookedHours, u.loggedHours, u.approvedHours, u.scheduledUtilizationPct, u.billableUtilizationPct,
        ])
      )
      downloadCsv(`workpulse-utilization-${period.from}-to-${period.to}.csv`, csv)
    } else if (tab === 'budget' && canFinance) {
      const csv = serializeToCsv(
        ['Code', 'Project', 'Budget', 'Approved Cost', 'Forecast Total Cost', 'Budget Variance', 'Forecast Margin %'],
        financialRows.map((f) => [f.projectCode, f.projectName, f.budgetAmount, f.actualApprovedCost, f.forecastTotalCost, f.budgetVarianceAmount, f.forecastMarginPct])
      )
      downloadCsv(`workpulse-budget-variance-${period.from}.csv`, csv)
    } else {
      const csv = serializeToCsv(
        ['Metric Period', 'Task Title', 'Project', 'Status', 'Created At', 'Completed At', 'Due Date', 'Estimate (h)'],
        scopedWorkItems.map((w) => [
          `${period.from}..${period.to}`,
          w.title,
          data.projects.find((p) => p.id === w.project_id)?.code ?? '',
          w.status,
          w.created_at.slice(0, 10),
          w.completed_at?.slice(0, 10) ?? '',
          w.due_date ?? '',
          w.estimated_hours,
        ])
      )
      downloadCsv(`workpulse-delivery-report-${period.from}-to-${period.to}.csv`, csv)
    }
    toast.success('Report exported to CSV.')
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight">Portfolio Reports</h1>
          <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
            {period.from} → {period.to}
          </span>
        </div>
        {canExport && (
          <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" /> Export Current Report CSV
          </Button>
        )}
      </div>

      {/* Filters + Saved Reports */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-xs">
        <select aria-label="Report period" value={rangePreset} onChange={(e) => setRangePreset(e.target.value as RangePreset)} className="h-8 rounded border bg-background px-2 text-xs font-medium">
          <option value="this_week">This week</option>
          <option value="last_week">Last week</option>
          <option value="this_month">This month</option>
          <option value="last_30_days">Last 30 days</option>
        </select>

        <select aria-label="Filter report by client" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="h-8 rounded border bg-background px-2 text-xs">
          <option value="all">All Clients</option>
          {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <select aria-label="Filter report by team" value={teamFilter} onChange={(e) => setTeamFilter(e.target.value)} className="h-8 rounded border bg-background px-2 text-xs">
          <option value="all">All Teams</option>
          {data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>

        <select aria-label="Filter report by project" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="h-8 rounded border bg-background px-2 text-xs">
          <option value="all">All Projects</option>
          {data.projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
        </select>

        <div className="ml-auto flex items-center gap-1">
          <Input value={savedName} onChange={(e) => setSavedName(e.target.value)} placeholder="Save report preset…" className="h-8 w-40 text-xs" />
          <Button type="button" size="sm" variant="outline" className="h-8 px-2" onClick={handleSaveReport} aria-label="Save report preset">
            <Bookmark className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {savedReports.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-muted-foreground">Saved reports:</span>
          {savedReports.map((sr) => (
            <span key={sr.id} className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-0.5">
              <button
                type="button"
                className="font-medium text-blue-700 hover:underline"
                onClick={() => {
                  if (sr.filters.range) setRangePreset(sr.filters.range as RangePreset)
                  setClientFilter(sr.filters.client ?? sr.filters.clientId ?? 'all')
                  setTeamFilter(sr.filters.team ?? 'all')
                  setProjectFilter(sr.filters.project ?? 'all')
                  if (sr.filters.tab) setTab(sr.filters.tab as ReportTab)
                }}
              >
                {sr.name}
              </button>
              <button type="button" onClick={() => workpulseEngine.deleteSavedView(member, sr.id)} className="text-muted-foreground hover:text-destructive" aria-label={`Delete saved report ${sr.name}`}>
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Truthful Task Cohort Strip (Explicitly Fixes Original Reporting Bug!) */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => setDrilldown({
            title: `Tasks Completed in Period (${period.from} → ${period.to})`,
            subtitle: 'Filtered strictly by completed_at falling inside the selected period, regardless of creation date.',
            items: cohort.completedInPeriod,
          })}
          className="flex items-center gap-3 rounded-lg border bg-card p-3.5 text-left transition hover:border-blue-400"
        >
          <RadialGauge value={cohort.completedInPeriod.length} max={Math.max(1, scopedWorkItems.length)} size={54} color="#10b981" centerLabel={`${cohort.completedInPeriod.length}`} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>Tasks Completed in Period</span>
              <Eye className="h-3.5 w-3.5 text-blue-600 shrink-0" />
            </div>
            <div className="text-lg font-bold font-mono">{cohort.completedInPeriod.length}</div>
            <div className="text-[11px] text-muted-foreground">Completed in {period.label}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDrilldown({
            title: `Created-in-Period Cohort (${period.from} → ${period.to})`,
            subtitle: `Tasks created during ${period.label}: ${cohort.createdCohortCompleted.length} completed out of ${cohort.createdInPeriodCohort.length} created.`,
            items: cohort.createdInPeriodCohort,
          })}
          className="flex items-center gap-3 rounded-lg border bg-card p-3.5 text-left transition hover:border-blue-400"
        >
          <RadialGauge value={cohort.cohortCompletionRatePct} size={54} color="#2563eb" centerLabel={`${cohort.cohortCompletionRatePct}%`} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>Created-Cohort Completion</span>
              <Eye className="h-3.5 w-3.5 text-blue-600 shrink-0" />
            </div>
            <div className="text-lg font-bold font-mono">{cohort.createdCohortCompleted.length}/{cohort.createdInPeriodCohort.length}</div>
            <div className="text-[11px] text-muted-foreground">Created in {period.label}</div>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDrilldown({
            title: `Outstanding Work as of ${period.to}`,
            subtitle: 'All work items existing on or before the period end date that were not yet completed as of that date.',
            items: cohort.outstandingAsOfEndDate,
          })}
          className="flex items-center gap-3 rounded-lg border bg-card p-3.5 text-left transition hover:border-blue-400"
        >
          <RadialGauge value={cohort.overdueAsOfEndDate.length} max={Math.max(1, cohort.outstandingAsOfEndDate.length)} size={54} color="#f59e0b" centerLabel={`${cohort.outstandingAsOfEndDate.length}`} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>Outstanding as of {period.to}</span>
              <Eye className="h-3.5 w-3.5 text-blue-600 shrink-0" />
            </div>
            <div className="text-lg font-bold font-mono">{cohort.outstandingAsOfEndDate.length} open</div>
            <div className="text-[11px] text-amber-800">{cohort.overdueAsOfEndDate.length} overdue</div>
          </div>
        </button>

        <div className="flex items-center gap-3 rounded-lg border bg-card p-3.5 text-left">
          <RadialGauge value={totalApprovedHours} max={Math.max(1, totalLoggedHours)} size={54} color="#4f46e5" centerLabel={`${totalApprovedHours.toFixed(0)}h`} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
              <span>Approved vs Logged</span>
              <Info className="h-3.5 w-3.5 text-slate-400 shrink-0" />
            </div>
            <div className="text-lg font-bold font-mono">{totalApprovedHours.toFixed(1)}h / {totalLoggedHours.toFixed(1)}h</div>
            <div className="text-[11px] text-muted-foreground">{totalBillableApproved.toFixed(1)}h billable</div>
          </div>
        </div>
      </div>

      {/* Report Sub-tabs */}
      <div className="flex flex-wrap gap-1 border-b pb-2" role="tablist">
        {([
          ['delivery', 'Milestones & Delivery'],
          ['overdue', `Overdue Work (${cohort.overdueAsOfEndDate.length})`],
          ['utilization', 'Utilization & Capacity'],
          ['time', 'Time Breakdown'],
          ...(canFinance ? [['budget', 'Budget Variance & Forecast'] as const] : []),
        ] as [ReportTab, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'delivery' && (
        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="min-w-0 lg:col-span-4">
            <CardHeader className="pb-1"><CardTitle className="text-sm">Milestone Health</CardTitle></CardHeader>
            <CardContent className="flex h-52 items-center gap-3">
              {(() => {
                const donut = [
                  { name: 'Completed', value: milestoneSummary.completed, color: '#10b981' },
                  { name: 'On Track', value: milestoneSummary.onTrack, color: '#2563eb' },
                  { name: 'At Risk', value: milestoneSummary.atRiskOrMissed, color: '#f59e0b' },
                ].filter((d) => d.value > 0)
                return (
                  <>
                    <div className="h-40 w-40 shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie data={donut} dataKey="value" nameKey="name" innerRadius={38} outerRadius={62} paddingAngle={3}>
                            {donut.map((d) => <Cell key={d.name} fill={d.color} />)}
                          </Pie>
                          <Tooltip />
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <div className="flex-1 space-y-2 text-xs">
                      {donut.map((d) => (
                        <div key={d.name} className="flex justify-between">
                          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: d.color }} />{d.name}</span>
                          <span className="font-mono font-bold">{d.value}</span>
                        </div>
                      ))}
                      <div className="border-t pt-1.5 text-[11px] text-amber-700 font-medium">
                        {milestoneSummary.slippedFromBaseline} slipped vs baseline
                      </div>
                    </div>
                  </>
                )
              })()}
            </CardContent>
          </Card>

          <Card className="min-w-0 lg:col-span-8">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Milestone Schedule &amp; Baseline Variance</CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-y bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Project</th>
                    <th className="px-3 py-2 font-medium">Milestone</th>
                    <th className="px-3 py-2 font-medium">Target</th>
                    <th className="px-3 py-2 text-right font-medium">Slip</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {milestoneSummary.items.map((m) => (
                    <tr key={m.id}>
                      <td className="px-4 py-2 font-medium">{m.projectName}</td>
                      <td className="px-3 py-2">{m.title}</td>
                      <td className="px-3 py-2 font-mono whitespace-nowrap">{m.due_date}</td>
                      <td className={`px-3 py-2 text-right font-mono font-semibold ${m.baselineSlipDays > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>
                        {m.baselineSlipDays > 0 ? `+${m.baselineSlipDays}d` : `${m.baselineSlipDays}d`}
                      </td>
                      <td className="px-3 py-2 uppercase">{m.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'overdue' && (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Work Item</th>
                  <th className="px-3 py-2 font-medium">Project</th>
                  <th className="px-3 py-2 font-medium">Assignee</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {cohort.overdueAsOfEndDate.length === 0 ? (
                  <tr><td colSpan={5} className="p-6 text-center text-muted-foreground">No overdue work items as of {period.to}.</td></tr>
                ) : (
                  cohort.overdueAsOfEndDate.map((w) => (
                    <tr key={w.id}>
                      <td className="px-4 py-2 font-medium">{w.title}</td>
                      <td className="px-3 py-2">{data.projects.find((p) => p.id === w.project_id)?.name}</td>
                      <td className="px-3 py-2">{data.members.find((m) => m.id === w.assignee_id)?.full_name ?? 'Unassigned'}</td>
                      <td className="px-3 py-2"><TaskStatusBadge status={w.status} /></td>
                      <td className="px-3 py-2 font-mono text-red-700 font-semibold">{w.due_date}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'utilization' && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-1"><CardTitle className="text-sm">Scheduled vs Actual Utilization % (Operational Capacity Balance)</CardTitle></CardHeader>
            <CardContent className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={utilizationRows.map((u) => ({ name: u.memberName.split(' ')[0], Scheduled: u.scheduledUtilizationPct, Actual: u.actualUtilizationPct, Billable: u.billableUtilizationPct }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" fontSize={11} />
                  <YAxis fontSize={11} unit="%" />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <ReferenceLine y={100} stroke="#dc2626" strokeDasharray="4 4" />
                  <Bar dataKey="Scheduled" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={30} />
                  <Bar dataKey="Actual" fill="#64748b" radius={[4, 4, 0, 0]} maxBarSize={30} />
                  <Bar dataKey="Billable" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={30} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Member</th>
                    <th className="px-3 py-2 text-right font-medium">Avail / Booked</th>
                    <th className="px-3 py-2 font-medium w-40">Load</th>
                    <th className="px-3 py-2 text-right font-medium">Logged / Appr</th>
                    <th className="px-4 py-2 text-right font-medium">Billable %</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {utilizationRows.map((u) => (
                    <tr key={u.memberId}>
                      <td className="px-4 py-2"><AvatarChip name={u.memberName} subtitle={u.roleTitle} size="xs" alert={u.scheduledUtilizationPct > 100} /></td>
                      <td className="px-3 py-2 text-right font-mono">{u.availableHours}h / <strong>{u.bookedHours}h</strong></td>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2">
                          <HorizontalMeter value={u.bookedHours} max={Math.max(1, u.availableHours)} tone={u.scheduledUtilizationPct > 100 ? 'red' : 'blue'} height="h-1.5" />
                          <span className={`font-mono text-[11px] font-bold ${u.scheduledUtilizationPct > 100 ? 'text-red-700' : ''}`}>{u.scheduledUtilizationPct}%</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right font-mono">{u.loggedHours}h / {u.approvedHours}h</td>
                      <td className="px-4 py-2 text-right font-mono font-semibold text-emerald-700">{u.billableUtilizationPct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {tab === 'time' && (
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Logged vs Approved Hours by Project ({period.from} → {period.to})</CardTitle></CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={hoursByProjectChart}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="code" fontSize={11} />
                <YAxis fontSize={11} />
                <Tooltip />
                <Bar dataKey="logged" name="Logged Hours" fill="#94a3b8" radius={[3, 3, 0, 0]} />
                <Bar dataKey="approved" name="Approved Hours" fill="#2563eb" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {tab === 'budget' && canFinance && (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Project</th>
                  <th className="px-3 py-2 text-right font-medium">Budget</th>
                  <th className="px-3 py-2 text-right font-medium">Approved Cost</th>
                  <th className="px-3 py-2 text-right font-medium">Forecast Total Cost</th>
                  <th className="px-3 py-2 text-right font-medium">Budget Variance</th>
                  <th className="px-4 py-2 text-right font-medium">Forecast Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {financialRows.map((f) => (
                  <tr key={f.projectId}>
                    <td className="px-4 py-2 font-medium">{f.projectCode} · {f.projectName}</td>
                    <td className="px-3 py-2 text-right font-mono">{formatCurrency(f.budgetAmount)}</td>
                    <td className="px-3 py-2 text-right font-mono">{formatCurrency(f.actualApprovedCost)}</td>
                    <td className="px-3 py-2 text-right font-mono">{formatCurrency(f.forecastTotalCost)}</td>
                    <td className={`px-3 py-2 text-right font-mono font-semibold ${f.budgetVarianceAmount < 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                      {formatCurrency(f.budgetVarianceAmount)}
                    </td>
                    <td className="px-4 py-2 text-right font-mono font-semibold">{f.forecastMarginPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Drill-Down Records Dialog */}
      <Dialog open={Boolean(drilldown)} onOpenChange={(o) => !o && setDrilldown(null)}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          {drilldown && (
            <div className="space-y-3 text-xs">
              <DialogHeader>
                <DialogTitle className="text-base">{drilldown.title}</DialogTitle>
              </DialogHeader>
              <p className="text-muted-foreground">{drilldown.subtitle}</p>
              {drilldown.items.length === 0 ? (
                <p className="rounded border p-6 text-center text-muted-foreground">No records in this cohort.</p>
              ) : (
                <div className="overflow-x-auto rounded border">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-muted/50 text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 font-medium">Work Item</th>
                        <th className="px-3 py-2 font-medium">Project</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Created</th>
                        <th className="px-3 py-2 font-medium">Completed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {drilldown.items.map((w) => (
                        <tr key={w.id}>
                          <td className="px-3 py-2 font-medium">{w.title}</td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">{data.projects.find((p) => p.id === w.project_id)?.code}</td>
                          <td className="px-3 py-2 whitespace-nowrap"><TaskStatusBadge status={w.status} /></td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">{w.created_at.slice(0, 10)}</td>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">{w.completed_at?.slice(0, 10) ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
