import { useMemo, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CalendarRange,
  Clock,
  DollarSign,
  FolderKanban,
  GitBranch,
  Globe,
  Inbox,
  Lock,
  Plus,
  Timer,
} from 'lucide-react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  Pie,
  PieChart,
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
import { formatCurrency } from '@/components/StatusPrimitives'
import { EmptyNote, Gauge, MiniBar, PALETTE, PageHeader, Panel, StatusDot, useChartTheme } from '@/components/command/primitives'
import { Skeleton } from '@/components/ui/skeleton'
import { OnboardingChecklist } from '@/components/OnboardingChecklist'
import { cn } from '@/lib/utils'

type StageKey = 'intake' | 'projects' | 'capacity' | 'time' | 'finance' | 'client'
type Tone = 'ok' | 'warn' | 'crit' | 'info' | 'idle'

interface Stage {
  key: StageKey
  label: string
  icon: typeof Inbox
  to: string
  value: string
  metric: string
  tone: Tone
  locked?: boolean
  items: { id: string; title: string; meta: string; to: string; tone: Tone }[]
}

const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

export default function Overview() {
  const { member, role, organization } = useAuth()
  const { data, isLoading } = useWorkspaceData()
  const navigate = useNavigate()
  const chart = useChartTheme()
  const [stage, setStage] = useState<StageKey>('projects')

  const thisMonday = useMemo(() => getMondayOfWeek(new Date()), [])
  const today = useMemo(() => new Date().toISOString().slice(0, 10), [])

  const model = useMemo(() => {
    if (!data) return null
    const workingDays = data.organization.settings.working_days
    const currency = data.organization.settings.currency || 'USD'
    const canFinance = hasPermission(role, 'finance.view')
    const nextWeeks = generateWeekStarts(thisMonday, 6)
    const pastWeeks = generateWeekStarts(addDaysIso(thisMonday, -49), 8)

    const activeProjects = data.projects.filter((p) => p.status === 'active' || p.status === 'planning')
    const openIntakes = data.intake_requests.filter((r) => r.status !== 'converted' && r.status !== 'rejected')
    const approvedIntakes = openIntakes.filter((r) => r.status === 'approved')
    const people = data.members.filter((m) => m.active && m.role !== 'client_guest' && m.weekly_capacity_hours > 0)

    // Capacity heatmap: people × next six weeks
    const heat = people.map((m) => ({
      member: m,
      cells: nextWeeks.map((w) => computePersonWeekSummary(m, w, data.allocations, data.holidays, data.time_off, workingDays)),
    }))
    const nowCells = heat.map((h) => h.cells[0])
    const bookedNow = nowCells.reduce((s, c) => s + c.totalBookedHours, 0)
    const availNow = nowCells.reduce((s, c) => s + c.availableHours, 0)
    const utilPct = availNow > 0 ? Math.round((bookedNow / availNow) * 100) : 0
    const overPeopleWeeks = heat.flatMap((h) => h.cells.filter((c) => c.overallocatedHours > 0).map((c) => ({ m: h.member, c })))
    const unstaffed = getUnstaffedDemandQueue(data.projects, data.allocations, data.work_items)

    // Hours logged vs capacity, last eight weeks
    const hoursTrend = pastWeeks.map((w) => {
      const end = addDaysIso(w, 6)
      const entries = data.time_entries.filter((e) => e.entry_date >= w && e.entry_date <= end)
      const logged = entries.reduce((s, e) => s + e.duration_seconds, 0) / 3600
      const approved = entries.filter((e) => e.approval_status === 'approved').reduce((s, e) => s + e.duration_seconds, 0) / 3600
      const capacity = people.reduce((s, m) => s + computePersonWeekSummary(m, w, [], data.holidays, data.time_off, workingDays).availableHours, 0)
      return { week: shortDate(w), logged: Math.round(logged * 10) / 10, approved: Math.round(approved * 10) / 10, capacity: Math.round(capacity) }
    })
    const weekEnd = addDaysIso(thisMonday, 6)
    const loggedThisWeek = data.time_entries.filter((e) => e.entry_date >= thisMonday && e.entry_date <= weekEnd).reduce((s, e) => s + e.duration_seconds, 0) / 3600

    // Timesheets
    const tsCounts = { draft: 0, submitted: 0, returned: 0, approved: 0 } as Record<string, number>
    for (const t of data.timesheets) tsCounts[t.status] = (tsCounts[t.status] ?? 0) + 1
    const reviewed = (tsCounts.approved ?? 0) + (tsCounts.returned ?? 0)
    const approvalRate = reviewed + (tsCounts.submitted ?? 0) > 0 ? Math.round(((tsCounts.approved ?? 0) / (reviewed + (tsCounts.submitted ?? 0))) * 100) : 100
    const pendingTs = data.timesheets.filter((t) => t.status === 'submitted')

    // Delivery
    const onTrack = activeProjects.filter((p) => p.health === 'on_track').length
    const healthPct = activeProjects.length ? Math.round((onTrack / activeProjects.length) * 100) : 100
    const progress = activeProjects
      .map((p) => {
        const items = data.work_items.filter((w) => w.project_id === p.id)
        const done = items.filter((w) => w.status === 'completed').length
        return { project: p, pct: items.length ? Math.round((done / items.length) * 100) : 0, total: items.length }
      })
      .sort((a, b) => a.project.end_date.localeCompare(b.project.end_date))
    const statusMix = [
      { name: 'Completed', value: data.work_items.filter((w) => w.status === 'completed').length, color: PALETTE.emerald },
      { name: 'In progress', value: data.work_items.filter((w) => w.status === 'in_progress' || w.status === 'in_review').length, color: PALETTE.blue },
      { name: 'To do', value: data.work_items.filter((w) => w.status === 'todo').length, color: PALETTE.slate },
      { name: 'Blocked', value: data.work_items.filter((w) => w.status === 'blocked').length, color: PALETTE.red },
    ].filter((d) => d.value > 0)
    const blocked = data.work_items.filter((w) => w.status === 'blocked')
    const milestones = data.milestones
      .filter((m) => m.status !== 'completed' && m.due_date >= addDaysIso(today, -14) && m.due_date <= addDaysIso(today, 60))
      .sort((a, b) => a.due_date.localeCompare(b.due_date))
    const conflicts = detectDependencyConflicts(data.milestones, data.work_items)

    // Finance (finance roles only)
    const fin = canFinance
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
    const totals = fin.reduce(
      (s, f) => ({
        budget: s.budget + f.budgetAmount,
        recognized: s.recognized + f.recognizedRevenue,
        actualCost: s.actualCost + f.actualApprovedCost,
        remainingCost: s.remainingCost + f.forecastRemainingCost,
        forecastRevenue: s.forecastRevenue + f.forecastMarginAmount + f.forecastTotalCost,
        margin: s.margin + f.forecastMarginAmount,
      }),
      { budget: 0, recognized: 0, actualCost: 0, remainingCost: 0, forecastRevenue: 0, margin: 0 }
    )
    const marginPct = totals.forecastRevenue > 0 ? Math.round((totals.margin / totals.forecastRevenue) * 1000) / 10 : 0
    let running = 0
    const waterfall = [
      { name: 'Forecast revenue', delta: totals.forecastRevenue, kind: 'total' },
      { name: 'Approved cost', delta: -totals.actualCost, kind: 'neg' },
      { name: 'Remaining cost', delta: -totals.remainingCost, kind: 'neg' },
      { name: 'Forecast margin', delta: totals.margin, kind: 'result' },
    ].map((step) => {
      if (step.kind === 'total') {
        running = step.delta
        return { name: step.name, base: 0, value: step.delta, kind: step.kind }
      }
      if (step.kind === 'result') return { name: step.name, base: Math.min(0, step.delta), value: Math.abs(step.delta), kind: step.delta >= 0 ? 'result' : 'neg' }
      const top = running
      running += step.delta
      return { name: step.name, base: Math.min(top, running), value: Math.abs(step.delta), kind: step.kind }
    })
    const projectFinance = fin
      .map((f) => ({ name: f.projectCode, revenue: f.forecastMarginAmount + f.forecastTotalCost, cost: f.forecastTotalCost, margin: f.forecastMarginPct }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8)

    // Client publication
    const published = data.projects.filter((p) => p.client_visible)
    const publishedMilestones = data.milestones.filter((m) => m.client_published)

    const pipelineValue = openIntakes.reduce((s, r) => s + r.estimated_budget, 0)

    const stages: Stage[] = [
      {
        key: 'intake', label: 'Intake', icon: Inbox, to: '/intake',
        value: String(openIntakes.length), metric: canFinance ? `${formatCurrency(pipelineValue, currency)} pipeline` : `${approvedIntakes.length} ready to convert`,
        tone: approvedIntakes.length > 0 ? 'info' : openIntakes.length ? 'ok' : 'idle',
        items: openIntakes.slice(0, 5).map((r) => ({ id: r.id, title: r.title, meta: `${r.status.replace('_', ' ')} · ${r.priority}`, to: '/intake', tone: r.status === 'approved' ? 'info' : 'idle' })),
      },
      {
        key: 'projects', label: 'Projects', icon: FolderKanban, to: '/projects',
        value: String(activeProjects.length), metric: `${healthPct}% on track`,
        tone: healthPct >= 75 ? 'ok' : healthPct >= 50 ? 'warn' : 'crit',
        items: activeProjects.filter((p) => p.health !== 'on_track').concat(activeProjects.filter((p) => p.health === 'on_track')).slice(0, 5).map((p) => ({
          id: p.id, title: `${p.code} · ${p.name}`, meta: `${p.health.replace('_', ' ')} · ends ${shortDate(p.end_date)}`, to: `/projects/${p.id}`,
          tone: p.health === 'on_track' ? 'ok' : p.health === 'at_risk' ? 'warn' : 'crit',
        })),
      },
      {
        key: 'capacity', label: 'Capacity', icon: CalendarRange, to: '/capacity',
        value: `${utilPct}%`, metric: `${overPeopleWeeks.length} overbooked · ${unstaffed.length} unstaffed`,
        tone: overPeopleWeeks.length ? 'crit' : utilPct > 90 ? 'warn' : 'ok',
        items: overPeopleWeeks.slice(0, 5).map(({ m, c }) => ({ id: `${m.id}-${c.weekStart}`, title: m.full_name, meta: `${c.utilizationPct}% · week of ${shortDate(c.weekStart)} · +${c.overallocatedHours}h`, to: '/capacity', tone: 'crit' as Tone })),
      },
      {
        key: 'time', label: 'Time', icon: Clock, to: '/timesheets',
        value: `${Math.round(loggedThisWeek)}h`, metric: `${pendingTs.length} timesheet${pendingTs.length === 1 ? '' : 's'} awaiting review`,
        tone: pendingTs.length ? 'warn' : 'ok',
        items: pendingTs.slice(0, 5).map((t) => ({ id: t.id, title: data.members.find((m) => m.id === t.user_id)?.full_name ?? 'Member', meta: `Week of ${shortDate(t.week_start)} · submitted`, to: '/timesheets', tone: 'warn' as Tone })),
      },
      {
        key: 'finance', label: 'Finance', icon: DollarSign, to: '/finance', locked: !canFinance,
        value: canFinance ? `${marginPct}%` : '—', metric: canFinance ? `${formatCurrency(totals.recognized, currency)} recognised` : 'Restricted to finance roles',
        tone: !canFinance ? 'idle' : marginPct >= 25 ? 'ok' : marginPct >= 10 ? 'warn' : 'crit',
        items: fin.slice().sort((a, b) => a.forecastMarginPct - b.forecastMarginPct).slice(0, 5).map((f) => ({
          id: f.projectId, title: `${f.projectCode} · ${f.projectName}`, meta: `${f.forecastMarginPct}% forecast margin`, to: '/finance',
          tone: f.forecastMarginPct >= 25 ? 'ok' : f.forecastMarginPct >= 10 ? 'warn' : 'crit',
        })),
      },
      {
        key: 'client', label: 'Client', icon: Globe, to: hasPermission(role, 'nav.client_portal') ? '/client-portal' : '/projects',
        value: String(published.length), metric: `${publishedMilestones.length} milestones shared`,
        tone: published.length ? 'ok' : 'idle',
        items: published.slice(0, 5).map((p) => ({ id: p.id, title: `${p.code} · ${p.name}`, meta: 'Published to client portal', to: `/projects/${p.id}`, tone: 'ok' as Tone })),
      },
    ]

    // Attention queue
    const attention: { id: string; tone: Tone; tag: string; title: string; to: string }[] = []
    for (const o of overPeopleWeeks.slice(0, 2)) attention.push({ id: `o-${o.m.id}-${o.c.weekStart}`, tone: 'crit', tag: 'Capacity', title: `${o.m.full_name} at ${o.c.utilizationPct}% (week of ${shortDate(o.c.weekStart)})`, to: '/capacity' })
    for (const b of blocked.slice(0, 3)) attention.push({ id: `b-${b.id}`, tone: 'crit', tag: 'Blocked', title: b.title, to: `/projects/${b.project_id}` })
    for (const c of conflicts.slice(0, 2)) attention.push({ id: c.id, tone: 'warn', tag: 'Schedule', title: c.message || `${c.itemTitle} starts before ${c.predecessorTitle}`, to: `/projects/${c.projectId}` })
    if (pendingTs.length && hasPermission(role, 'timesheet.review')) attention.push({ id: 'ts', tone: 'info', tag: 'Approvals', title: `${pendingTs.length} timesheet(s) to review`, to: '/timesheets' })
    if (approvedIntakes.length) attention.push({ id: 'in', tone: 'info', tag: 'Intake', title: `${approvedIntakes.length} approved request(s) ready to convert`, to: '/intake' })
    if (unstaffed.length) attention.push({ id: 'un', tone: 'warn', tag: 'Unstaffed', title: `${unstaffed.length} open role / task demand(s)`, to: '/capacity' })

    const activity = data.audit_logs.length
      ? [...data.audit_logs].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 7).map((a) => ({ id: a.id, who: a.actor_name, what: a.details || a.action, when: a.created_at }))
      : [...data.status_updates].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 7).map((s) => ({ id: s.id, who: data.members.find((m) => m.id === s.author_id)?.full_name ?? 'Team', what: s.summary, when: s.created_at }))

    return {
      canFinance, currency, stages, heat, nextWeeks, hoursTrend, statusMix, progress, milestones, conflicts, attention, activity,
      tsCounts, approvalRate, healthPct, utilPct, marginPct, totals, waterfall, projectFinance, bookedNow, availNow, activeProjects,
    }
  }, [data, role, thisMonday, today])

  if (role === 'client_guest') return <Navigate to="/client-portal" replace />
  if (role === 'worker') return <Navigate to="/my-work" replace />

  if (isLoading || !data || !member || !model) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}</div>
      </div>
    )
  }

  const selected = model.stages.find((s) => s.key === stage)!
  const toneText: Record<Tone, string> = { ok: 'text-emerald-400', warn: 'text-amber-400', crit: 'text-red-400', info: 'text-blue-400', idle: 'text-muted-foreground' }
  const heatColor = (pct: number, available: number) => {
    if (available === 0) return 'bg-slate-500/15 text-muted-foreground'
    if (pct > 100) return 'bg-red-500/70 text-white'
    if (pct >= 95) return 'bg-amber-400/70 text-slate-950'
    if (pct >= 70) return 'bg-emerald-500/60 text-white'
    if (pct >= 40) return 'bg-blue-500/45 text-white'
    return 'bg-blue-500/15 text-foreground'
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Operations command centre"
        title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${member.full_name.split(' ')[0]}`}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusDot tone="ok" /> {organization?.name} · {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
          </span>
        }
        actions={
          <>
            {hasPermission(role, 'nav.portfolio') && (
              <Link to="/intake?new=1" className="flex h-9 items-center gap-1.5 rounded-lg border border-[hsl(var(--glass-border))] bg-muted/40 px-3 text-xs font-medium hover:bg-muted"><Plus className="h-3.5 w-3.5" /> New request</Link>
            )}
            <Link to="/my-work" className="flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-medium text-primary-foreground glow-primary hover:bg-primary/90"><Timer className="h-3.5 w-3.5" /> Track time</Link>
          </>
        }
      />

      <OnboardingChecklist data={data} member={member} />

      {/* Six-stage operational flow */}
      <Panel title="Operational flow" subtitle="Intake → Projects → Capacity → Time → Finance → Client. Select a stage to inspect it." bodyClassName="space-y-4">
        <div className="relative grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <svg className="pointer-events-none absolute inset-x-0 top-1/2 hidden h-2 w-full -translate-y-1/2 xl:block" preserveAspectRatio="none" viewBox="0 0 100 2" aria-hidden="true">
            <line x1="4" y1="1" x2="96" y2="1" stroke={PALETTE.blue} strokeOpacity="0.45" strokeWidth="0.25" strokeDasharray="1.2 1.2" className="animate-flow-dash" vectorEffect="non-scaling-stroke" style={{ strokeWidth: 2 }} />
          </svg>
          {model.stages.map((s, i) => {
            const active = s.key === stage
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setStage(s.key)}
                aria-pressed={active}
                className={cn(
                  'group relative z-10 flex flex-col gap-2 rounded-xl border p-3 text-left transition-all',
                  active
                    ? 'border-primary/60 bg-primary/10 shadow-[0_0_0_1px_hsl(var(--primary)/0.3),0_0_28px_-8px_hsl(var(--primary)/0.6)]'
                    : 'border-[hsl(var(--glass-border))] bg-card/60 hover:border-primary/40 hover:bg-card'
                )}
              >
                <div className="flex items-center justify-between">
                  <span className={cn('grid h-8 w-8 place-items-center rounded-lg', active ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground group-hover:text-primary')}>
                    <s.icon className="h-4 w-4" />
                  </span>
                  <span className="flex items-center gap-1.5 font-mono text-[10px] text-muted-foreground">0{i + 1} <StatusDot tone={s.tone} /></span>
                </div>
                <div>
                  <div className="kpi-label">{s.label}</div>
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-semibold tabular-nums">{s.value}</span>
                    {s.locked && <Lock className="h-3.5 w-3.5 text-muted-foreground" />}
                  </div>
                  <div className={cn('truncate text-[11px]', toneText[s.tone] === 'text-muted-foreground' ? 'text-muted-foreground' : toneText[s.tone])}>{s.metric}</div>
                </div>
              </button>
            )
          })}
        </div>
        <div className="rounded-xl border border-[hsl(var(--glass-border))] bg-muted/30 p-3">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold"><selected.icon className="h-4 w-4 text-primary" /> {selected.label}</div>
            {!selected.locked && (
              <Link to={selected.to} className="flex items-center gap-1 text-xs text-primary hover:underline">Open {selected.label} <ArrowRight className="h-3.5 w-3.5" /></Link>
            )}
          </div>
          {selected.locked ? (
            <p className="text-xs text-muted-foreground">Financial figures are visible to owners, admins, delivery leads and finance reviewers.</p>
          ) : selected.items.length === 0 ? (
            <p className="text-xs text-muted-foreground">Nothing needs attention in this stage.</p>
          ) : (
            <ul className="grid gap-1.5 md:grid-cols-2">
              {selected.items.map((it) => (
                <li key={it.id}>
                  <Link to={it.to} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-muted">
                    <StatusDot tone={it.tone} />
                    <span className="min-w-0 flex-1 truncate text-xs font-medium">{it.title}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{it.meta}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      {/* Radial KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel><Gauge value={model.healthPct} label="Delivery health" color={model.healthPct >= 75 ? PALETTE.emerald : PALETTE.amber} caption={`${model.activeProjects.length} active projects`} /></Panel>
        <Panel><Gauge value={Math.min(100, model.utilPct)} display={`${model.utilPct}%`} label="Team utilisation" color={model.utilPct > 100 ? PALETTE.red : model.utilPct >= 70 ? PALETTE.blue : PALETTE.cyan} caption={`${Math.round(model.bookedNow)}h booked of ${Math.round(model.availNow)}h this week`} /></Panel>
        <Panel><Gauge value={model.approvalRate} label="Timesheet approval" color={PALETTE.violet} caption={`${model.tsCounts.submitted ?? 0} awaiting · ${model.tsCounts.returned ?? 0} returned`} /></Panel>
        <Panel>
          {model.canFinance ? (
            <Gauge value={Math.max(0, model.marginPct)} display={`${model.marginPct}%`} label="Forecast margin" color={model.marginPct >= 25 ? PALETTE.emerald : model.marginPct >= 10 ? PALETTE.amber : PALETTE.red} caption={`${formatCurrency(model.totals.margin, model.currency)} on active work`} />
          ) : (
            <Gauge value={model.milestones.length ? Math.round((model.milestones.filter((m) => m.status === 'upcoming').length / model.milestones.length) * 100) : 100} label="Milestones on track" color={PALETTE.cyan} caption={`${model.milestones.length} due in the next 60 days`} />
          )}
        </Panel>
      </div>

      {/* Trend + status mix */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title="Hours logged vs capacity" subtitle="Last eight weeks · approved hours highlighted" to="/reports" className="xl:col-span-2">
          <div className="h-60" role="img" aria-label="Area chart of weekly hours logged and approved against team capacity">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={model.hoursTrend} margin={{ left: -18, right: 6, top: 6 }}>
                <defs>
                  <linearGradient id="loggedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={PALETTE.blue} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={PALETTE.blue} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="approvedFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={PALETTE.cyan} stopOpacity={0.35} />
                    <stop offset="100%" stopColor={PALETTE.cyan} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke={chart.grid} vertical={false} />
                <XAxis dataKey="week" tick={{ fill: chart.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: chart.axis, fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip {...chart.tooltip} />
                <Area type="monotone" dataKey="logged" name="Logged h" stroke={PALETTE.blue} strokeWidth={2} fill="url(#loggedFill)" />
                <Area type="monotone" dataKey="approved" name="Approved h" stroke={PALETTE.cyan} strokeWidth={2} fill="url(#approvedFill)" />
                <Line type="monotone" dataKey="capacity" name="Capacity h" stroke={PALETTE.violet} strokeDasharray="4 4" dot={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel title="Work status" subtitle="All tasks in scope" to="/projects">
          {model.statusMix.length === 0 ? <EmptyNote>No tasks yet.</EmptyNote> : (
            <div className="flex items-center gap-4">
              <div className="h-44 w-44 shrink-0" role="img" aria-label="Donut chart of task status">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={model.statusMix} dataKey="value" innerRadius="62%" outerRadius="92%" paddingAngle={3} stroke="none">
                      {model.statusMix.map((d) => <Cell key={d.name} fill={d.color} />)}
                    </Pie>
                    <Tooltip {...chart.tooltip} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2 text-xs">
                {model.statusMix.map((d) => (
                  <li key={d.name} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: d.color }} /> <span className="text-muted-foreground">{d.name}</span> <span className="font-semibold tabular-nums">{d.value}</span></li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      </div>

      {/* Heatmap + milestones */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title="Capacity heatmap" subtitle="Utilisation by person, next six weeks" to="/capacity" className="xl:col-span-2">
          {model.heat.length === 0 ? <EmptyNote>No people with capacity yet.</EmptyNote> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] border-separate border-spacing-1 text-xs">
                <thead>
                  <tr>
                    <th className="w-40 text-left font-medium text-muted-foreground">Person</th>
                    {model.nextWeeks.map((w) => <th key={w} className="font-medium text-muted-foreground">{shortDate(w)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {model.heat.slice(0, 12).map(({ member: m, cells }) => (
                    <tr key={m.id}>
                      <td className="truncate pr-2 font-medium">{m.full_name}</td>
                      {cells.map((c) => (
                        <td key={c.weekStart}>
                          <button
                            type="button"
                            onClick={() => navigate('/capacity')}
                            title={`${m.full_name}: ${c.totalBookedHours}h booked of ${c.availableHours}h`}
                            className={cn('h-8 w-full rounded-md text-[11px] font-semibold tabular-nums transition-transform hover:scale-105', heatColor(c.utilizationPct, c.availableHours))}
                          >
                            {c.availableHours === 0 ? 'off' : `${Math.min(999, c.utilizationPct)}%`}
                          </button>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-2 flex flex-wrap gap-3 text-[11px] text-muted-foreground">
                {[['<40%', 'bg-blue-500/15'], ['40–69%', 'bg-blue-500/45'], ['70–94%', 'bg-emerald-500/60'], ['95–100%', 'bg-amber-400/70'], ['>100%', 'bg-red-500/70']].map(([l, c]) => (
                  <span key={l} className="flex items-center gap-1.5"><span className={cn('h-2.5 w-4 rounded-sm', c)} /> {l}</span>
                ))}
              </div>
            </div>
          )}
        </Panel>
        <Panel title="Upcoming milestones" subtitle="Interactive timeline · next 60 days" to="/projects">
          {model.milestones.length === 0 ? <EmptyNote>No milestones due soon.</EmptyNote> : (
            <ol className="relative space-y-3 border-l border-[hsl(var(--glass-border))] pl-4">
              {model.milestones.slice(0, 7).map((ms) => {
                const p = data.projects.find((x) => x.id === ms.project_id)
                const overdue = ms.due_date < today
                const tone: Tone = overdue || ms.status === 'missed' ? 'crit' : ms.status === 'at_risk' ? 'warn' : 'info'
                return (
                  <li key={ms.id} className="relative">
                    <span className="absolute -left-[21px] top-1"><StatusDot tone={tone} /></span>
                    <Link to={`/projects/${ms.project_id}`} className="block rounded-lg px-1 hover:bg-muted/60">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-medium">{ms.title}</span>
                        <span className={cn('shrink-0 font-mono text-[11px]', toneText[tone])}>{shortDate(ms.due_date)}</span>
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">{p?.code} · {ms.status.replace('_', ' ')}{ms.client_published ? ' · client-visible' : ''}</div>
                    </Link>
                  </li>
                )
              })}
            </ol>
          )}
        </Panel>
      </div>

      {/* Finance / delivery */}
      <div className="grid gap-3 xl:grid-cols-3">
        {model.canFinance ? (
          <>
            <Panel title="Margin waterfall" subtitle="Active work · forecast revenue to margin" to="/finance">
              <div className="h-56" role="img" aria-label="Waterfall chart from forecast revenue through approved and remaining cost to forecast margin">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={model.waterfall} margin={{ left: 0, right: 6, top: 6 }}>
                    <CartesianGrid stroke={chart.grid} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: chart.axis, fontSize: 10 }} axisLine={false} tickLine={false} interval={0} />
                    <YAxis tick={{ fill: chart.axis, fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                    <Tooltip {...chart.tooltip} formatter={(v: number, n: string) => (n === 'base' ? [null, null] : [formatCurrency(v, model.currency), 'Amount'])} />
                    <Bar dataKey="base" stackId="w" fill="transparent" />
                    <Bar dataKey="value" stackId="w" radius={[6, 6, 0, 0]}>
                      {model.waterfall.map((w) => <Cell key={w.name} fill={w.kind === 'total' ? PALETTE.blue : w.kind === 'result' ? PALETTE.emerald : PALETTE.red} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel title="Revenue and cost by project" subtitle="Forecast, stacked" to="/finance" className="xl:col-span-2">
              <div className="h-56" role="img" aria-label="Bar chart of forecast cost and margin per project">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={model.projectFinance.map((p) => ({ ...p, marginAmt: Math.max(0, p.revenue - p.cost) }))} margin={{ left: 0, right: 6, top: 6 }}>
                    <CartesianGrid stroke={chart.grid} vertical={false} />
                    <XAxis dataKey="name" tick={{ fill: chart.axis, fontSize: 10 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: chart.axis, fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${Math.round(v / 1000)}k`} />
                    <Tooltip {...chart.tooltip} formatter={(v: number) => formatCurrency(v, model.currency)} />
                    <Bar dataKey="cost" name="Cost" stackId="f" fill={PALETTE.violet} />
                    <Bar dataKey="marginAmt" name="Margin" stackId="f" fill={PALETTE.emerald} radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </>
        ) : null}
        <Panel title="Delivery progress" subtitle="Task completion by active project" to="/projects" className={model.canFinance ? 'xl:col-span-2' : 'xl:col-span-2'}>
          {model.progress.length === 0 ? <EmptyNote>No active projects.</EmptyNote> : (
            <ul className="grid gap-x-6 gap-y-3 md:grid-cols-2">
              {model.progress.slice(0, 10).map(({ project: p, pct, total }) => (
                <li key={p.id}>
                  <Link to={`/projects/${p.id}`} className="block rounded-lg px-1 py-0.5 hover:bg-muted/50">
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2"><StatusDot tone={p.health === 'on_track' ? 'ok' : p.health === 'at_risk' ? 'warn' : 'crit'} /><span className="truncate font-medium">{p.code} · {p.name}</span></span>
                      <span className="shrink-0 tabular-nums text-muted-foreground">{pct}% · {total} tasks</span>
                    </div>
                    <MiniBar value={pct} tone={p.health === 'on_track' ? 'info' : p.health === 'at_risk' ? 'warn' : 'crit'} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Timesheet approvals" subtitle="All timesheets by status" to="/timesheets">
          <div className="h-32" role="img" aria-label="Stacked bar of timesheet statuses">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart layout="vertical" data={[{ name: 'Timesheets', ...model.tsCounts }]} margin={{ left: 0, right: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" hide />
                <Tooltip {...chart.tooltip} />
                <Bar dataKey="approved" name="Approved" stackId="t" fill={PALETTE.emerald} radius={[6, 0, 0, 6]} />
                <Bar dataKey="submitted" name="Awaiting review" stackId="t" fill={PALETTE.amber} />
                <Bar dataKey="returned" name="Returned" stackId="t" fill={PALETTE.red} />
                <Bar dataKey="draft" name="Draft" stackId="t" fill={PALETTE.slate} radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="grid grid-cols-4 gap-2 text-center text-[11px]">
            {[['Approved', model.tsCounts.approved, PALETTE.emerald], ['Awaiting', model.tsCounts.submitted, PALETTE.amber], ['Returned', model.tsCounts.returned, PALETTE.red], ['Draft', model.tsCounts.draft, PALETTE.slate]].map(([l, v, c]) => (
              <div key={l as string}><div className="text-base font-semibold tabular-nums" style={{ color: c as string }}>{(v as number) ?? 0}</div><div className="text-muted-foreground">{l}</div></div>
            ))}
          </div>
        </Panel>
      </div>

      {/* Attention, dependencies, activity */}
      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title="Requires attention" subtitle="Operational exceptions, highest impact first">
          {model.attention.length === 0 ? <EmptyNote>All clear. Nothing needs attention.</EmptyNote> : (
            <ul className="space-y-1.5">
              {model.attention.map((a) => (
                <li key={a.id}>
                  <Link to={a.to} className="flex items-center gap-2.5 rounded-lg border border-[hsl(var(--glass-border))] bg-muted/30 px-2.5 py-2 hover:border-primary/40">
                    <AlertTriangle className={cn('h-3.5 w-3.5 shrink-0', toneText[a.tone])} />
                    <span className={cn('shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide', toneText[a.tone], 'bg-current/10')}>{a.tag}</span>
                    <span className="min-w-0 flex-1 truncate text-xs">{a.title}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Dependency conflicts" subtitle="Successors scheduled before their predecessors" to="/projects">
          {model.conflicts.length === 0 ? <EmptyNote><GitBranch className="mx-auto mb-1 h-4 w-4" />No dependency conflicts.</EmptyNote> : (
            <ul className="space-y-2.5">
              {model.conflicts.slice(0, 5).map((c) => (
                <li key={c.id}>
                  <Link to={`/projects/${c.projectId}`} className="block rounded-lg p-1 hover:bg-muted/50">
                    <div className="flex items-center gap-2 text-[11px]">
                      <span className="min-w-0 flex-1 truncate rounded-md border border-[hsl(var(--glass-border))] bg-muted/40 px-2 py-1">{c.predecessorTitle}<span className="block font-mono text-muted-foreground">{shortDate(c.predecessorDate)}</span></span>
                      <svg width="28" height="10" viewBox="0 0 28 10" aria-hidden="true" className="shrink-0 text-amber-400"><path d="M0 5h24m-4-4 4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
                      <span className="min-w-0 flex-1 truncate rounded-md border border-amber-400/40 bg-amber-400/10 px-2 py-1">{c.itemTitle}<span className="block font-mono text-amber-400">{shortDate(c.itemDate)}</span></span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Recent activity" subtitle={data.audit_logs.length ? 'From the audit trail' : 'Latest project status updates'}>
          {model.activity.length === 0 ? <EmptyNote><Activity className="mx-auto mb-1 h-4 w-4" />No activity yet.</EmptyNote> : (
            <ul className="space-y-2.5">
              {model.activity.map((a) => (
                <li key={a.id} className="flex gap-2.5">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full bg-primary/15 text-[10px] font-semibold text-primary">{a.who.split(' ').map((s) => s[0]).slice(0, 2).join('')}</span>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-xs"><span className="font-medium">{a.who}</span> <span className="text-muted-foreground">{a.what}</span></p>
                    <p className="flex items-center gap-1 text-[10px] text-muted-foreground"><CalendarClock className="h-3 w-3" />{new Date(a.when).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
