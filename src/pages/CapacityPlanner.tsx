import { Fragment, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertOctagon,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FolderKanban,
  GitBranch,
  History,
  Layers,
  Plus,
  Send,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { hasPermission } from '@/lib/domain/permissions'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import {
  addDaysIso,
  compareScenarioToPublished,
  computePersonWeekSummary,
  detectDependencyConflicts,
  generateWeekStarts,
  getMondayOfWeek,
  getUnstaffedDemandQueue,
  parseIsoDate,
} from '@/lib/domain/capacity'
import { formatCurrency, HealthBadge } from '@/components/StatusPrimitives'
import { AvatarChip, HorizontalMeter, RadialGauge } from '@/components/VisualPrimitives'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'
import type { CapacityAllocation } from '@/types'

export default function CapacityPlanner() {
  const { member, role, organization } = useAuth()
  const { data } = useWorkspaceData()

  const [viewMode, setViewMode] = useState<'people' | 'projects'>('people')
  const [windowStart, setWindowStart] = useState<string>(() => getMondayOfWeek(new Date()))
  const [weekCount, setWeekCount] = useState<number>(6)
  const [density, setDensity] = useState<'comfortable' | 'compact'>('comfortable')
  const [teamFilter, setTeamFilter] = useState<string>('all')
  const [activeScenarioId, setActiveScenarioId] = useState<string | null>(null)
  const [sideTab, setSideTab] = useState<'inspector' | 'unstaffed' | 'scenario'>('inspector')
  const [selectedAllocationId, setSelectedAllocationId] = useState<string | null>(null)
  const [selectedCell, setSelectedCell] = useState<{ userId?: string; projectId?: string; weekStart: string } | null>(null)

  // Modals
  const [newBookingOpen, setNewBookingOpen] = useState(false)
  const [bkProjectId, setBkProjectId] = useState('')
  const [bkUserId, setBkUserId] = useState('')
  const [bkPlaceholder, setBkPlaceholder] = useState('')
  const [bkWeekStart, setBkWeekStart] = useState(windowStart)
  const [bkHours, setBkHours] = useState('16')
  const [bkType, setBkType] = useState<'hard' | 'soft'>('hard')
  const [bkNotes, setBkNotes] = useState('')

  const [newScenarioOpen, setNewScenarioOpen] = useState(false)
  const [scnName, setScnName] = useState('')
  const [scnDesc, setScnDesc] = useState('')
  const [publishSummary, setPublishSummary] = useState('')

  const weeks = useMemo(() => generateWeekStarts(windowStart, weekCount), [windowStart, weekCount])

  const activeScenario = useMemo(
    () => (activeScenarioId && data ? data.scenarios.find((s) => s.id === activeScenarioId) ?? null : null),
    [activeScenarioId, data]
  )

  const displayedAllocations = useMemo(() => {
    if (!data) return []
    return activeScenario ? activeScenario.allocations : data.allocations
  }, [data, activeScenario])

  const comparison = useMemo(() => {
    if (!data || !activeScenario) return null
    return compareScenarioToPublished({
      scenario: activeScenario,
      publishedAllocations: data.allocations,
      members: data.members,
      projects: data.projects,
      holidays: data.holidays,
      timeOff: data.time_off,
      weeks,
    })
  }, [data, activeScenario, weeks])

  if (!data || !member) return null

  const canEditCapacity = hasPermission(role, 'capacity.edit')
  const canManageScenario = hasPermission(role, 'scenario.manage')
  const canPublishScenario = hasPermission(role, 'scenario.publish')
  const canFinance = hasPermission(role, 'finance.view')

  const deliveryMembers = data.members.filter(
    (m) => m.active && m.role !== 'client_guest' && (teamFilter === 'all' || m.team_id === teamFilter)
  )
  const activeProjects = data.projects.filter((p) => p.status !== 'archived')
  const unstaffedQueue = getUnstaffedDemandQueue(activeProjects, displayedAllocations, data.work_items)
  const depConflicts = detectDependencyConflicts(data.milestones, data.work_items)
  const selectedAllocation = selectedAllocationId
    ? displayedAllocations.find((a) => a.id === selectedAllocationId) ?? null
    : null

  const draftScenarios = data.scenarios.filter((s) => s.status === 'draft')
  const publishedScenarios = data.scenarios.filter((s) => s.status === 'published')

  // Group members by team
  const teamGroups = data.teams
    .filter((t) => teamFilter === 'all' || t.id === teamFilter)
    .map((team) => ({
      team,
      members: deliveryMembers.filter((m) => m.team_id === team.id),
    }))
    .filter((g) => g.members.length > 0)

  const handleOpenAddBooking = (defaults?: { userId?: string; projectId?: string; weekStart?: string }) => {
    setBkProjectId(defaults?.projectId ?? activeProjects[0]?.id ?? '')
    setBkUserId(defaults?.userId ?? '')
    setBkPlaceholder(defaults?.userId ? '' : 'Senior Engineer')
    setBkWeekStart(defaults?.weekStart ?? windowStart)
    setBkHours('16')
    setBkType('hard')
    setBkNotes('')
    setNewBookingOpen(true)
  }

  const handleCreateBooking = (e: FormEvent) => {
    e.preventDefault()
    try {
      const created = workpulseEngine.upsertAllocation(member, {
        project_id: bkProjectId,
        user_id: bkUserId || null,
        placeholder_role: bkUserId ? null : bkPlaceholder,
        week_start: bkWeekStart,
        hours: Number(bkHours),
        allocation_type: bkType,
        notes: bkNotes,
        scenarioId: activeScenario?.id ?? null,
      })
      toast.success(activeScenario ? 'Booking added to draft scenario (isolated).' : 'Booking saved to live schedule.')
      setSelectedAllocationId(created.id)
      setNewBookingOpen(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save booking')
    }
  }

  const handleUpdateSelectedAllocation = (patch: Partial<CapacityAllocation>) => {
    if (!selectedAllocation) return
    try {
      workpulseEngine.upsertAllocation(member, {
        id: selectedAllocation.id,
        project_id: patch.project_id ?? selectedAllocation.project_id,
        user_id: patch.user_id !== undefined ? patch.user_id : selectedAllocation.user_id,
        placeholder_role: patch.placeholder_role !== undefined ? patch.placeholder_role : selectedAllocation.placeholder_role,
        week_start: patch.week_start ?? selectedAllocation.week_start,
        hours: patch.hours ?? selectedAllocation.hours,
        allocation_type: patch.allocation_type ?? selectedAllocation.allocation_type,
        notes: patch.notes ?? selectedAllocation.notes,
        expectedVersion: selectedAllocation.version,
        scenarioId: activeScenario?.id ?? null,
      })
      toast.success(activeScenario ? 'Updated allocation inside draft scenario.' : 'Updated published allocation.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update allocation')
    }
  }

  const handleCreateScenario = (e: FormEvent) => {
    e.preventDefault()
    try {
      const scn = workpulseEngine.createScenario(member, { name: scnName, description: scnDesc })
      setActiveScenarioId(scn.id)
      setSideTab('scenario')
      setNewScenarioOpen(false)
      setScnName('')
      setScnDesc('')
      toast.success(`Created isolated draft scenario "${scn.name}".`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create scenario')
    }
  }

  const handlePublishScenario = () => {
    if (!activeScenario) return
    try {
      workpulseEngine.publishScenario(member, activeScenario.id, publishSummary)
      toast.success(`Published "${activeScenario.name}" to the live schedule! Affected team members were notified.`)
      setPublishSummary('')
      setActiveScenarioId(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Publish failed')
    }
  }

  return (
    <div className="space-y-4">
      {/* Top Planner Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight">Capacity Planner</h1>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
            {organization?.settings.timezone}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Scenario Selector */}
          {canManageScenario && (
            <div className="flex items-center gap-1.5">
              <GitBranch className={cn('h-4 w-4', activeScenario ? 'text-violet-700' : 'text-muted-foreground')} />
              <select
                aria-label="Select live plan or draft scenario"
                value={activeScenarioId ?? 'published'}
                onChange={(e) => {
                  const val = e.target.value
                  setActiveScenarioId(val === 'published' ? null : val)
                  if (val !== 'published') setSideTab('scenario')
                }}
                className={cn(
                  'h-8 rounded-md border px-2 text-xs font-medium',
                  activeScenario ? 'border-violet-400 bg-violet-50 text-violet-950' : 'bg-card'
                )}
              >
                <option value="published">Published Live Plan</option>
                {draftScenarios.map((s) => (
                  <option key={s.id} value={s.id}>Draft: {s.name}</option>
                ))}
              </select>
              <Button size="sm" variant="outline" className="h-8 gap-1 text-xs" onClick={() => setNewScenarioOpen(true)}>
                <Sparkles className="h-3.5 w-3.5 text-violet-600" /> New Scenario
              </Button>
            </div>
          )}

          {canEditCapacity && (
            <Button size="sm" className="h-8 gap-1 text-xs" onClick={() => handleOpenAddBooking()}>
              <Plus className="h-3.5 w-3.5" /> Add Booking
            </Button>
          )}
        </div>
      </div>

      {/* Visual Capacity Health Strip */}
      {(() => {
        let totalAvail = 0
        let totalBooked = 0
        let totalOver = 0
        let conflictPeople = 0
        for (const p of deliveryMembers) {
          let pOver = false
          for (const wk of weeks.slice(0, 4)) {
            const s = computePersonWeekSummary(p, wk, displayedAllocations, data.holidays, data.time_off, data.organization.settings.working_days)
            totalAvail += s.availableHours
            totalBooked += s.totalBookedHours
            totalOver += s.overallocatedHours
            if (s.overallocatedHours > 0) pOver = true
          }
          if (pOver) conflictPeople++
        }
        const utilPct = totalAvail > 0 ? Math.round((totalBooked / totalAvail) * 100) : 0
        return (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="flex items-center gap-3 p-3">
                <RadialGauge value={Math.min(100, utilPct)} size={50} color={totalOver > 0 ? '#dc2626' : '#2563eb'} centerLabel={`${utilPct}%`} />
                <div>
                  <div className="text-[11px] text-muted-foreground">4-Week Team Load</div>
                  <div className="font-mono text-sm font-bold">{totalBooked}h / {totalAvail}h</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-3">
                <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${totalOver > 0 ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'}`}>
                  {totalOver > 0 ? <AlertOctagon className="h-5 w-5" /> : <CheckCircle2 className="h-5 w-5" />}
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">Overallocated</div>
                  <div className="font-mono text-sm font-bold">{totalOver > 0 ? `+${totalOver}h (${conflictPeople} ppl)` : '0 conflicts'}</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-100 text-amber-800">
                  <UserPlus className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">Unstaffed Queue</div>
                  <div className="font-mono text-sm font-bold">{unstaffedQueue.length} open item(s)</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-100 text-violet-700">
                  <GitBranch className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-[11px] text-muted-foreground">Draft Scenarios</div>
                  <div className="font-mono text-sm font-bold">{draftScenarios.length} draft · {publishedScenarios.length} live</div>
                </div>
              </CardContent>
            </Card>
          </div>
        )
      })()}

      {/* Active Draft Scenario Comparison Banner */}
      {activeScenario && comparison && (
        <div
          role="region"
          aria-label="Active Draft Scenario Comparison"
          className="rounded-lg border-2 border-violet-300 bg-violet-50/80 p-3.5 text-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-violet-700 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                Draft Scenario
              </span>
              <span className="text-sm font-bold text-violet-950">{activeScenario.name}</span>
              <span className="hidden text-[11px] text-violet-800/80 sm:inline">· Isolated until published</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" className="h-8 bg-white text-xs" onClick={() => setSideTab('scenario')}>
                Inspect Full Diff ({comparison.changedAllocationsCount} edits)
              </Button>
              {canPublishScenario ? (
                <Button size="sm" className="h-8 gap-1.5 bg-violet-700 text-xs text-white hover:bg-violet-800" onClick={handlePublishScenario}>
                  <Send className="h-3.5 w-3.5" /> Publish Scenario to Live Plan
                </Button>
              ) : (
                <span className="rounded border border-violet-300 bg-white px-2 py-1 text-[11px] text-violet-800">
                  Requires Delivery Lead / Admin to publish
                </span>
              )}
              <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setActiveScenarioId(null)}>
                Exit Draft
              </Button>
            </div>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-md border border-violet-200 bg-white p-2.5">
              <div className="text-[11px] text-muted-foreground">Overallocated Hours (Window)</div>
              <div className="mt-0.5 flex items-baseline gap-2 font-mono">
                <span className="text-base font-bold">{comparison.scenarioOverallocatedHours}h</span>
                <span className={cn('text-xs font-semibold', comparison.overallocatedHoursDelta <= 0 ? 'text-emerald-700' : 'text-red-700')}>
                  {comparison.overallocatedHoursDelta <= 0 ? '' : '+'}
                  {comparison.overallocatedHoursDelta}h vs {comparison.publishedOverallocatedHours}h live
                </span>
              </div>
            </div>
            <div className="rounded-md border border-violet-200 bg-white p-2.5">
              <div className="text-[11px] text-muted-foreground">Unstaffed Placeholder Hours</div>
              <div className="mt-0.5 flex items-baseline gap-2 font-mono">
                <span className="text-base font-bold">{comparison.scenarioUnstaffedHours}h</span>
                <span className="text-xs text-muted-foreground">vs {comparison.publishedUnstaffedHours}h live</span>
              </div>
            </div>
            <div className="rounded-md border border-violet-200 bg-white p-2.5">
              <div className="text-[11px] text-muted-foreground">Forecast Delivery Cost Impact</div>
              <div className="mt-0.5 flex items-baseline gap-2 font-mono">
                <span className="text-base font-bold">{canFinance ? formatCurrency(comparison.scenarioTotalCost) : 'Restricted'}</span>
                {canFinance && (
                  <span className={cn('text-xs font-semibold', comparison.totalCostDelta <= 0 ? 'text-emerald-700' : 'text-amber-700')}>
                    {comparison.totalCostDelta >= 0 ? '+' : ''}{formatCurrency(comparison.totalCostDelta)}
                  </span>
                )}
              </div>
            </div>
            <div className="rounded-md border border-violet-200 bg-white p-2.5">
              <div className="text-[11px] text-muted-foreground">Projected Schedule Shifts</div>
              <div className="mt-0.5 font-mono text-sm font-bold">
                {comparison.projectImpacts.filter((p) => p.dateDeltaDays !== 0).length} project(s) shifted
              </div>
              <div className="text-[11px] text-muted-foreground truncate">
                {comparison.projectImpacts.find((p) => p.dateDeltaDays < 0)
                  ? `Faster: ${comparison.projectImpacts.find((p) => p.dateDeltaDays < 0)?.projectName} (${comparison.projectImpacts.find((p) => p.dateDeltaDays < 0)?.dateDeltaDays}d)`
                  : 'See Scenario Diff tab for dates'}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Toolbar: View Switcher + Date Navigation + Filters + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-md border bg-muted/40 p-0.5" role="group" aria-label="Grid hierarchy mode">
            <button
              type="button"
              onClick={() => setViewMode('people')}
              className={cn('flex items-center gap-1 rounded px-2.5 py-1 font-medium', viewMode === 'people' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
            >
              <Users className="h-3.5 w-3.5" /> People
            </button>
            <button
              type="button"
              onClick={() => setViewMode('projects')}
              className={cn('flex items-center gap-1 rounded px-2.5 py-1 font-medium', viewMode === 'projects' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground')}
            >
              <FolderKanban className="h-3.5 w-3.5" /> Projects
            </button>
          </div>

          <select
            aria-label="Filter by team"
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            className="h-8 rounded-md border bg-background px-2 text-xs"
          >
            <option value="all">All Teams</option>
            {data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>

          <div className="flex items-center gap-1">
            <Button size="sm" variant="outline" className="h-8 px-2" aria-label="Previous 2 weeks" onClick={() => setWindowStart(addDaysIso(windowStart, -14))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="outline" className="h-8 px-2.5 text-xs" onClick={() => setWindowStart(getMondayOfWeek(new Date()))}>
              Today
            </Button>
            <Button size="sm" variant="outline" className="h-8 px-2" aria-label="Next 2 weeks" onClick={() => setWindowStart(addDaysIso(windowStart, 14))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          <select aria-label="Timeline window weeks" value={weekCount} onChange={(e) => setWeekCount(Number(e.target.value))} className="h-8 rounded-md border bg-background px-2 text-xs">
            <option value={6}>6 weeks</option>
            <option value={8}>8 weeks</option>
            <option value={12}>12 weeks</option>
          </select>

          <button
            type="button"
            onClick={() => setDensity(density === 'comfortable' ? 'compact' : 'comfortable')}
            className="flex h-8 items-center gap-1 rounded-md border px-2 text-xs text-muted-foreground hover:bg-muted"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" /> {density === 'compact' ? 'Compact' : 'Standard'}
          </button>
        </div>

        {/* Color-independent pattern legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border border-red-400 wp-pattern-overallocated" /> Overallocated (&gt;100%)</span>
          <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border border-slate-400 wp-pattern-pto" /> Time Off / Holiday</span>
          <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded border border-amber-400 wp-pattern-placeholder" /> Unstaffed Placeholder</span>
          <span className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rotate-45 bg-slate-900" /> Milestone</span>
        </div>
      </div>

      {/* Dependency Conflict Alert if any */}
      {depConflicts.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              <strong>{depConflicts.length} dependency conflict(s):</strong> {depConflicts[0].message}
            </span>
          </div>
          <Link to={`/projects/${depConflicts[0].projectId}`} className="font-semibold underline">
            Resolve in Project Schedule →
          </Link>
        </div>
      )}

      {/* Main Split Workspace: Left Scheduling Grid + Right Contextual Inspector / Queue / Diff */}
      <div className="grid gap-4 xl:grid-cols-12">
        {/* SCHEDULING GRID */}
        <div className="xl:col-span-8 overflow-x-auto rounded-lg border bg-card shadow-sm">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b bg-slate-50 text-muted-foreground">
                <th className="sticky left-0 z-10 min-w-[215px] border-r bg-slate-50 px-3 py-2.5 font-semibold text-foreground">
                  {viewMode === 'people' ? 'Team / Person (Capacity)' : 'Project / Allocation'}
                </th>
                {weeks.map((wk) => {
                  const holiday = data.holidays.find((h) => h.date >= wk && h.date <= addDaysIso(wk, 4))
                  const isCurrent = wk === getMondayOfWeek(new Date())
                  return (
                    <th
                      key={wk}
                      className={cn(
                        'min-w-[116px] border-r px-2 py-2 text-center font-medium last:border-r-0',
                        isCurrent && 'bg-blue-50/70 text-blue-900'
                      )}
                    >
                      <div className="font-mono text-[11px] font-semibold">
                        {format(parseIsoDate(wk), 'MMM d')}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {isCurrent ? 'Current wk' : format(parseIsoDate(wk), 'yyyy')}
                      </div>
                      {holiday && (
                        <div className="mt-0.5 truncate rounded bg-slate-200 px-1 text-[9px] text-slate-800" title={holiday.name}>
                          Hol: {holiday.name}
                        </div>
                      )}
                    </th>
                  )
                })}
              </tr>
            </thead>

            <tbody className="divide-y">
              {viewMode === 'people' ? (
                teamGroups.map(({ team, members }) => (
                  <Fragment key={`team-group-${team.id}`}>
                    <tr key={`team-${team.id}`} className="bg-muted/50">
                      <td colSpan={weeks.length + 1} className="sticky left-0 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                        {team.name} ({members.length})
                      </td>
                    </tr>
                    {members.map((person) => {
                      const summaries = weeks.map((wk) =>
                        computePersonWeekSummary(person, wk, displayedAllocations, data.holidays, data.time_off, data.organization.settings.working_days)
                      )
                      const hasConflict = summaries.some((s) => s.overallocatedHours > 0)
                      return (
                        <tr key={person.id} className="hover:bg-slate-50/60">
                          <td className="sticky left-0 z-10 border-r bg-card px-3 py-2 align-top">
                            <div className="flex items-center justify-between gap-1.5">
                              <AvatarChip
                                name={person.full_name}
                                subtitle={`${person.job_title} · ${person.weekly_capacity_hours}h`}
                                size="sm"
                                alert={hasConflict}
                              />
                              {hasConflict && (
                                <span title="Overallocated" className="shrink-0 inline-flex items-center rounded-full bg-red-100 p-1 text-red-700">
                                  <AlertOctagon className="h-3.5 w-3.5" />
                                </span>
                              )}
                            </div>
                          </td>

                          {summaries.map((sum) => {
                            const isSelectedCell = selectedCell?.userId === person.id && selectedCell?.weekStart === sum.weekStart
                            return (
                              <td
                                key={sum.weekStart}
                                className={cn(
                                  'border-r p-1.5 align-top last:border-r-0',
                                  sum.status === 'overallocated' && 'wp-pattern-overallocated border-red-200',
                                  sum.timeOffHours > 0 && sum.status !== 'overallocated' && 'wp-pattern-pto',
                                  isSelectedCell && 'ring-2 ring-inset ring-blue-500'
                                )}
                              >
                                <div className="mb-1.5 space-y-1">
                                  <div className="flex items-center justify-between text-[10px] font-mono">
                                    <span
                                      className={cn(
                                        'font-semibold',
                                        sum.status === 'overallocated'
                                          ? 'text-red-800'
                                          : sum.status === 'full'
                                            ? 'text-blue-800'
                                            : 'text-slate-700'
                                      )}
                                    >
                                      {sum.totalBookedHours}/{sum.availableHours}h
                                    </span>
                                    <span
                                      className={cn(
                                        'rounded px-1 text-[9px] font-semibold',
                                        sum.status === 'overallocated'
                                          ? 'bg-red-700 text-white'
                                          : sum.status === 'balanced'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : sum.status === 'full'
                                              ? 'bg-blue-100 text-blue-800'
                                              : 'bg-slate-100 text-slate-600'
                                      )}
                                    >
                                      {sum.utilizationPct}%
                                    </span>
                                  </div>
                                  <HorizontalMeter
                                    value={sum.totalBookedHours}
                                    max={Math.max(1, sum.availableHours)}
                                    tone={sum.status === 'overallocated' ? 'red' : sum.status === 'balanced' ? 'emerald' : 'blue'}
                                    height="h-1.5"
                                  />
                                </div>

                                {sum.timeOffHours > 0 && (
                                  <div className="mb-1 rounded bg-slate-200/80 px-1 py-0.5 text-[9px] font-medium text-slate-700">
                                    PTO −{sum.timeOffHours}h
                                  </div>
                                )}

                                <div className="space-y-1">
                                  {sum.allocations.map((a) => {
                                    const proj = data.projects.find((p) => p.id === a.project_id)
                                    const selected = selectedAllocationId === a.id
                                    return (
                                      <button
                                        key={a.id}
                                        type="button"
                                        onClick={() => {
                                          setSelectedAllocationId(a.id)
                                          setSelectedCell({ userId: person.id, weekStart: sum.weekStart })
                                          setSideTab('inspector')
                                        }}
                                        className={cn(
                                          'flex w-full items-center justify-between rounded border px-1.5 py-0.5 text-left text-[10px] font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600',
                                          a.allocation_type === 'soft' ? 'wp-pattern-soft border-dashed border-blue-400 text-blue-950' : 'border-blue-300 bg-blue-600 text-white',
                                          selected && 'ring-2 ring-slate-900 ring-offset-1'
                                        )}
                                      >
                                        <span className="truncate">{proj?.code ?? 'PRJ'}</span>
                                        <span className="ml-1 font-mono">{a.hours}h</span>
                                      </button>
                                    )
                                  })}

                                  {canEditCapacity && (
                                    <button
                                      type="button"
                                      onClick={() => handleOpenAddBooking({ userId: person.id, weekStart: sum.weekStart })}
                                      className="w-full rounded border border-dashed border-transparent py-0.5 text-[10px] text-muted-foreground hover:border-slate-300 hover:bg-white hover:text-foreground focus-visible:border-blue-500"
                                      aria-label={`Add booking for ${person.full_name} week of ${sum.weekStart}`}
                                    >
                                      + Book
                                    </button>
                                  )}
                                </div>
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </Fragment>
                ))
              ) : (
                /* PROJECT VIEW */
                activeProjects.map((proj) => {
                  const client = data.clients.find((c) => c.id === proj.client_id)
                  const projAllocs = displayedAllocations.filter((a) => a.project_id === proj.id)
                  const projMilestones = data.milestones.filter((m) => m.project_id === proj.id)
                  return (
                    <tr key={proj.id} className="hover:bg-slate-50/60">
                      <td className="sticky left-0 z-10 border-r bg-card px-3 py-2.5 align-top">
                        <Link to={`/projects/${proj.id}`} className="font-semibold text-blue-700 hover:underline">
                          {proj.code} · {proj.name}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                          <span>{client?.name}</span>
                          <HealthBadge health={proj.health} />
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-muted-foreground">
                          End: {activeScenario?.project_date_overrides[proj.id]?.end_date ?? proj.end_date}
                        </div>
                      </td>

                      {weeks.map((wk) => {
                        const wkEnd = addDaysIso(wk, 6)
                        const wkAllocs = projAllocs.filter((a) => a.week_start === wk)
                        const wkMilestones = projMilestones.filter((m) => m.due_date >= wk && m.due_date <= wkEnd)
                        const wkTotal = wkAllocs.reduce((s, a) => s + a.hours, 0)
                        return (
                          <td key={wk} className="border-r p-1.5 align-top last:border-r-0">
                            {wkMilestones.map((ms) => (
                              <div
                                key={ms.id}
                                title={`Milestone: ${ms.title} (${ms.due_date})`}
                                className="mb-1 flex items-center gap-1 rounded bg-slate-900 px-1.5 py-0.5 text-[9px] font-medium text-white"
                              >
                                <span className="h-1.5 w-1.5 rotate-45 bg-amber-400 shrink-0" />
                                <span className="truncate">{ms.title}</span>
                              </div>
                            ))}

                            {wkTotal > 0 && (
                              <div className="mb-1 font-mono text-[10px] font-semibold text-slate-600">{wkTotal}h total</div>
                            )}

                            <div className="space-y-1">
                              {wkAllocs.map((a) => {
                                const person = a.user_id ? data.members.find((m) => m.id === a.user_id) : null
                                const isPlaceholder = !person
                                return (
                                  <button
                                    key={a.id}
                                    type="button"
                                    onClick={() => {
                                      setSelectedAllocationId(a.id)
                                      setSideTab('inspector')
                                    }}
                                    className={cn(
                                      'flex w-full items-center justify-between rounded border px-1.5 py-0.5 text-left text-[10px] font-medium',
                                      isPlaceholder
                                        ? 'wp-pattern-placeholder border-amber-400 text-amber-950'
                                        : 'border-indigo-200 bg-indigo-50 text-indigo-950',
                                      selectedAllocationId === a.id && 'ring-2 ring-slate-900'
                                    )}
                                  >
                                    <span className="truncate">{person ? person.full_name.split(' ')[0] : `TBD: ${a.placeholder_role}`}</span>
                                    <span className="ml-1 font-mono">{a.hours}h</span>
                                  </button>
                                )
                              })}
                              {canEditCapacity && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenAddBooking({ projectId: proj.id, weekStart: wk })}
                                  className="w-full rounded py-0.5 text-[10px] text-muted-foreground hover:bg-muted"
                                >
                                  + Staff
                                </button>
                              )}
                            </div>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* RIGHT PANEL: INSPECTOR / UNSTAFFED QUEUE / SCENARIO DIFF */}
        <Card className="xl:col-span-4 flex flex-col">
          <CardHeader className="border-b p-2.5">
            <div className="grid grid-cols-3 gap-1" role="tablist">
              <button
                type="button"
                role="tab"
                aria-selected={sideTab === 'inspector'}
                onClick={() => setSideTab('inspector')}
                className={cn('rounded px-2 py-1.5 text-xs font-medium', sideTab === 'inspector' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
              >
                Inspector
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sideTab === 'unstaffed'}
                onClick={() => setSideTab('unstaffed')}
                className={cn('rounded px-2 py-1.5 text-xs font-medium', sideTab === 'unstaffed' ? 'bg-primary text-primary-foreground' : 'hover:bg-muted')}
              >
                Unstaffed ({unstaffedQueue.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={sideTab === 'scenario'}
                onClick={() => setSideTab('scenario')}
                className={cn('rounded px-2 py-1.5 text-xs font-medium', sideTab === 'scenario' ? 'bg-violet-700 text-white' : 'hover:bg-muted')}
              >
                Scenarios ({data.scenarios.length})
              </button>
            </div>
          </CardHeader>

          <CardContent className="flex-1 p-3.5 text-xs space-y-3 overflow-y-auto max-h-[650px]">
            {/* TAB 1: DETAIL INSPECTOR */}
            {sideTab === 'inspector' && (
              !selectedAllocation ? (
                <div className="rounded-md border border-dashed p-6 text-center text-muted-foreground space-y-2">
                  <Calendar className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="font-medium text-foreground">Select any booking on the grid</p>
                  <p>Click or Tab + Enter on a booking pill to reassign staff, adjust partial hours, convert soft/hard bookings, or shift weeks.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-[11px] uppercase tracking-wider text-muted-foreground">
                        {activeScenario ? `Draft Scenario Allocation` : `Published Allocation (v${selectedAllocation.version})`}
                      </div>
                      <h3 className="text-sm font-bold">
                        {data.projects.find((p) => p.id === selectedAllocation.project_id)?.name}
                      </h3>
                    </div>
                    {canEditCapacity && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 px-2 text-red-600 hover:bg-red-50 hover:text-red-700"
                        aria-label="Remove booking"
                        onClick={() => {
                          workpulseEngine.deleteAllocation(member, selectedAllocation.id, activeScenario?.id ?? null)
                          setSelectedAllocationId(null)
                          toast.success('Booking removed.')
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <div className="space-y-1">
                      <Label htmlFor="insp-person">Assigned Person (Reassign via keyboard)</Label>
                      <select
                        id="insp-person"
                        disabled={!canEditCapacity}
                        value={selectedAllocation.user_id ?? ''}
                        onChange={(e) =>
                          handleUpdateSelectedAllocation({
                            user_id: e.target.value || null,
                            placeholder_role: e.target.value ? null : selectedAllocation.placeholder_role || 'Open Role',
                          })
                        }
                        className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                      >
                        <option value="">Unstaffed Placeholder</option>
                        {data.members
                          .filter((m) => m.active && m.role !== 'client_guest')
                          .map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.full_name} ({m.job_title} · {m.weekly_capacity_hours}h/wk)
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="space-y-1">
                        <Label htmlFor="insp-hrs">Booked Hours</Label>
                        <Input
                          id="insp-hrs"
                          type="number"
                          min={0}
                          max={80}
                          step={2}
                          disabled={!canEditCapacity}
                          value={selectedAllocation.hours}
                          onChange={(e) => handleUpdateSelectedAllocation({ hours: Number(e.target.value) })}
                          className="h-9 text-xs font-mono"
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="insp-type">Booking Type</Label>
                        <select
                          id="insp-type"
                          disabled={!canEditCapacity}
                          value={selectedAllocation.allocation_type}
                          onChange={(e) => handleUpdateSelectedAllocation({ allocation_type: e.target.value as 'hard' | 'soft' })}
                          className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                        >
                          <option value="hard">Hard (Committed)</option>
                          <option value="soft">Soft (Tentative)</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <Label htmlFor="insp-week">Week Starting</Label>
                      <select
                        id="insp-week"
                        disabled={!canEditCapacity}
                        value={selectedAllocation.week_start}
                        onChange={(e) => handleUpdateSelectedAllocation({ week_start: e.target.value })}
                        className="h-9 w-full rounded-md border bg-background px-2 font-mono text-xs"
                      >
                        {weeks.map((wk) => <option key={wk} value={wk}>{wk}</option>)}
                      </select>
                    </div>

                    <div className="space-y-1">
                      <Label>Quick Partial Adjustments</Label>
                      <div className="flex flex-wrap gap-1.5">
                        {[8, 16, 20, 24, 32, 40].map((hrs) => (
                          <Button
                            key={hrs}
                            type="button"
                            size="sm"
                            disabled={!canEditCapacity}
                            variant={selectedAllocation.hours === hrs ? 'default' : 'outline'}
                            className="h-7 px-2 font-mono text-[11px]"
                            onClick={() => handleUpdateSelectedAllocation({ hours: hrs })}
                          >
                            {hrs}h
                          </Button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )
            )}

            {/* TAB 2: UNSTAFFED WORK QUEUE */}
            {sideTab === 'unstaffed' && (
              <div className="space-y-2.5">
                <p className="text-muted-foreground">
                  Open role placeholders and unassigned project work items. Staff directly into the {activeScenario ? 'active draft scenario' : 'live plan'}.
                </p>
                {unstaffedQueue.length === 0 ? (
                  <div className="rounded-md border border-dashed p-5 text-center text-emerald-700">
                    <CheckCircle2 className="mx-auto mb-1 h-6 w-6" />
                    All active project demand is staffed!
                  </div>
                ) : (
                  unstaffedQueue.map((item) => (
                    <div key={item.id} className="rounded-md border bg-amber-50/40 p-2.5 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-foreground">{item.label}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {item.projectName} · {item.hours}h {item.weekStart ? `· Wk ${item.weekStart}` : ''}
                          </div>
                        </div>
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                          {item.kind === 'placeholder_allocation' ? 'Placeholder' : 'Task'}
                        </span>
                      </div>
                      {canEditCapacity && (
                        <div className="flex items-center gap-1.5">
                          <UserPlus className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                          <select
                            aria-label={`Assign staff to ${item.label}`}
                            defaultValue=""
                            onChange={(e) => {
                              const uid = e.target.value
                              if (!uid) return
                              try {
                                if (item.allocationId) {
                                  const orig = displayedAllocations.find((a) => a.id === item.allocationId)!
                                  workpulseEngine.upsertAllocation(member, {
                                    ...orig,
                                    user_id: uid,
                                    placeholder_role: null,
                                    expectedVersion: orig.version,
                                    scenarioId: activeScenario?.id ?? null,
                                  })
                                } else if (item.workItemId) {
                                  workpulseEngine.updateWorkItem(member, item.workItemId, { assignee_id: uid })
                                }
                                toast.success('Assigned staff to unstaffed demand item.')
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Staffing failed')
                              }
                            }}
                            className="h-7 flex-1 rounded border bg-white px-2 text-[11px]"
                          >
                            <option value="">Assign named staff…</option>
                            {data.members
                              .filter((m) => m.active && m.role !== 'client_guest')
                              .map((m) => <option key={m.id} value={m.id}>{m.full_name} ({m.job_title})</option>)}
                          </select>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {/* TAB 3: SCENARIO COMPARISON & PUBLISH HISTORY */}
            {sideTab === 'scenario' && (
              <div className="space-y-4">
                {activeScenario && comparison ? (
                  <>
                    <div>
                      <h3 className="text-sm font-bold text-violet-950">Draft vs Published Impact</h3>
                      <p className="text-[11px] text-muted-foreground">{activeScenario.description}</p>
                    </div>

                    <div className="space-y-2">
                      {comparison.projectImpacts.filter((p) => p.publishedHours > 0 || p.scenarioHours > 0).map((imp) => (
                        <div key={imp.projectId} className="rounded border p-2.5 space-y-1">
                          <div className="flex items-center justify-between font-semibold">
                            <span className="truncate">{imp.projectName}</span>
                            <span className={cn('font-mono text-[11px]', imp.dateDeltaDays < 0 ? 'text-emerald-700' : imp.dateDeltaDays > 0 ? 'text-red-700' : 'text-muted-foreground')}>
                              {imp.dateDeltaDays === 0 ? 'No date shift' : `${imp.dateDeltaDays > 0 ? '+' : ''}${imp.dateDeltaDays}d (${imp.scenarioEndDate})`}
                            </span>
                          </div>
                          <div className="flex justify-between text-[11px] text-muted-foreground">
                            <span>Hours: {imp.publishedHours}h → <strong className="text-foreground">{imp.scenarioHours}h</strong></span>
                            {canFinance && (
                              <span>
                                Cost Δ:{' '}
                                <strong className={imp.costDelta <= 0 ? 'text-emerald-700' : 'text-amber-700'}>
                                  {imp.costDelta >= 0 ? '+' : ''}{formatCurrency(imp.costDelta)}
                                </strong>
                                {' '}· Margin Δ: {imp.marginDeltaPct >= 0 ? '+' : ''}{imp.marginDeltaPct}%
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="rounded bg-muted/50 p-2.5 space-y-1">
                      <div className="font-semibold flex items-center gap-1"><Layers className="h-3.5 w-3.5" /> Explicit Model Assumptions</div>
                      <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-muted-foreground">
                        {comparison.assumptionsSummary.map((line, i) => <li key={i}>{line}</li>)}
                      </ul>
                    </div>

                    {canPublishScenario && (
                      <div className="space-y-2 border-t pt-3">
                        <Label htmlFor="pub-note">Publish Release Note (recorded in history &amp; audit log)</Label>
                        <Input
                          id="pub-note"
                          value={publishSummary}
                          onChange={(e) => setPublishSummary(e.target.value)}
                          placeholder="e.g., Approved in Tuesday capacity review"
                          className="h-8 text-xs"
                        />
                        <Button size="sm" className="w-full gap-1.5 bg-violet-700 text-white hover:bg-violet-800" onClick={handlePublishScenario}>
                          <Send className="h-3.5 w-3.5" /> Commit &amp; Publish Scenario
                        </Button>
                      </div>
                    )}
                  </>
                ) : (
                  <div className="space-y-3">
                    <p className="text-muted-foreground">Select a draft scenario to model staffing shifts without affecting the live schedule, or create a new draft.</p>
                    {draftScenarios.map((s) => (
                      <div key={s.id} className="rounded border p-2.5 flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold">{s.name}</div>
                          <div className="text-[11px] text-muted-foreground line-clamp-1">{s.description}</div>
                        </div>
                        <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setActiveScenarioId(s.id)}>Open Draft</Button>
                      </div>
                    ))}
                  </div>
                )}

                {publishedScenarios.length > 0 && (
                  <div className="border-t pt-3 space-y-2">
                    <div className="font-semibold flex items-center gap-1.5"><History className="h-3.5 w-3.5" /> Published Scenario History</div>
                    {publishedScenarios.map((s) => (
                      <div key={s.id} className="rounded border bg-emerald-50/40 p-2 text-[11px]">
                        <div className="font-semibold text-emerald-950">{s.name}</div>
                        {s.publish_history.map((h, idx) => (
                          <div key={idx} className="text-muted-foreground">
                            Published by {h.published_by_name} · Hours Δ {h.hours_delta}h · Cost Δ {formatCurrency(h.cost_delta)} — {h.summary}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Add Booking Modal */}
      <Dialog open={newBookingOpen} onOpenChange={setNewBookingOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{activeScenario ? `Add Draft Booking (${activeScenario.name})` : 'Add Capacity Booking'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateBooking} className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label htmlFor="bk-proj">Project</Label>
              <select id="bk-proj" value={bkProjectId} onChange={(e) => setBkProjectId(e.target.value)} className="h-9 w-full rounded border bg-background px-2 text-xs">
                {activeProjects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="bk-user">Person (leave blank for Role Placeholder)</Label>
              <select id="bk-user" value={bkUserId} onChange={(e) => setBkUserId(e.target.value)} className="h-9 w-full rounded border bg-background px-2 text-xs">
                <option value="">Unstaffed Role Placeholder</option>
                {data.members.filter((m) => m.active && m.role !== 'client_guest').map((m) => (
                  <option key={m.id} value={m.id}>{m.full_name} ({m.job_title})</option>
                ))}
              </select>
            </div>
            {!bkUserId && (
              <div className="space-y-1">
                <Label htmlFor="bk-ph">Placeholder Role Title</Label>
                <Input id="bk-ph" value={bkPlaceholder} onChange={(e) => setBkPlaceholder(e.target.value)} placeholder="e.g., Senior Backend Engineer" required />
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <div className="space-y-1">
                <Label htmlFor="bk-wk">Week Of</Label>
                <Input id="bk-wk" type="date" value={bkWeekStart} onChange={(e) => setBkWeekStart(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="bk-hrs">Hours</Label>
                <Input id="bk-hrs" type="number" min={1} max={80} value={bkHours} onChange={(e) => setBkHours(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label htmlFor="bk-type">Type</Label>
                <select id="bk-type" value={bkType} onChange={(e) => setBkType(e.target.value as 'hard' | 'soft')} className="h-9 w-full rounded border bg-background px-2 text-xs">
                  <option value="hard">Hard</option>
                  <option value="soft">Soft</option>
                </select>
              </div>
            </div>
            <div className="space-y-1"><Label htmlFor="bk-notes">Notes</Label><Input id="bk-notes" value={bkNotes} onChange={(e) => setBkNotes(e.target.value)} /></div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setNewBookingOpen(false)}>Cancel</Button><Button type="submit">Save Booking</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Scenario Modal */}
      <Dialog open={newScenarioOpen} onOpenChange={setNewScenarioOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Create Isolated Draft Capacity Scenario</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateScenario} className="space-y-3 text-xs">
            <p className="text-muted-foreground">Clones the current published allocations into an isolated sandbox so you can test reassignments, dates, and cost deltas before committing.</p>
            <div className="space-y-1"><Label htmlFor="scn-name">Scenario Name</Label><Input id="scn-name" required value={scnName} onChange={(e) => setScnName(e.target.value)} placeholder="e.g., Resolve Product Eng Contention" /></div>
            <div className="space-y-1"><Label htmlFor="scn-desc">Hypothesis / Notes</Label><Input id="scn-desc" value={scnDesc} onChange={(e) => setScnDesc(e.target.value)} placeholder="What staffing trade-off are you modeling?" /></div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setNewScenarioOpen(false)}>Cancel</Button><Button type="submit">Create Draft Scenario</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
