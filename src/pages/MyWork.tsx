import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertOctagon, Calendar, CheckCircle2, Clock, Pause, Play, Plus, Send, Square } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { computeActiveTimerSeconds } from '@/lib/domain/timesheets'
import { getMondayOfWeek } from '@/lib/domain/capacity'
import { PriorityBadge, TaskStatusBadge, TimesheetBadge } from '@/components/StatusPrimitives'
import { HorizontalMeter, RadialGauge } from '@/components/VisualPrimitives'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { formatDuration } from '@/lib/utils'
import type { TaskStatus } from '@/types'

export default function MyWork() {
  const { member } = useAuth()
  const { data } = useWorkspaceData()
  const [selectedProjectId, setSelectedProjectId] = useState('')
  const [selectedTaskId, setSelectedTaskId] = useState('')
  const [billableCodeId, setBillableCodeId] = useState('')
  const [timerNotes, setTimerNotes] = useState('')
  const [blockerOpenId, setBlockerOpenId] = useState<string | null>(null)
  const [blockerInput, setBlockerInput] = useState<Record<string, string>>({})
  const [tick, setTick] = useState(0)

  const activeTimer = data?.active_timer ?? null
  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') return
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [activeTimer])

  const elapsed = useMemo(() => {
    void tick
    return computeActiveTimerSeconds(activeTimer)
  }, [activeTimer, tick])

  if (!data || !member) return null

  const thisMonday = getMondayOfWeek(new Date())
  const myTasks = data.work_items.filter((w) => w.assignee_id === member.id)
  const myOpenTasks = myTasks.filter((w) => w.status !== 'completed')
  const myBlockedTasks = myTasks.filter((w) => w.status === 'blocked')
  const myBookings = data.allocations.filter((a) => a.user_id === member.id && a.week_start >= thisMonday)
  const currentTs = data.timesheets.find((ts) => ts.user_id === member.id && ts.week_start === thisMonday)
  const weekEntries = data.time_entries.filter((e) => e.user_id === member.id && getMondayOfWeek(e.entry_date) === thisMonday)
  const weekHours = weekEntries.reduce((s, e) => s + e.duration_seconds / 3600, 0)

  const effectiveProjectId = selectedProjectId || data.projects[0]?.id || ''
  const tasksForSelectedProject = data.work_items.filter((w) => w.project_id === effectiveProjectId && w.status !== 'completed')

  const handleStartTimer = (overrideProjId?: string, overrideTaskId?: string | null) => {
    try {
      const pid = overrideProjId ?? effectiveProjectId
      if (!pid) return toast.error('Select a project first.')
      workpulseEngine.startTimer(member, {
        project_id: pid,
        task_id: overrideTaskId !== undefined ? overrideTaskId : selectedTaskId || null,
        billable_code_id: billableCodeId || data.billable_codes[0]?.id || null,
        notes: timerNotes,
      })
      toast.success('Timer started (persists automatically across page reload and navigation).')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not start timer')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold tracking-tight">My Work</h1>
        <Button asChild size="sm" variant="outline" className="h-8 gap-1.5 text-xs">
          <Link to="/timesheets">
            <Plus className="h-3.5 w-3.5" /> Log Missed Time
          </Link>
        </Button>
      </div>

      {/* Top Row: Persistent Active Timer + Weekly Timesheet Status */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7 border-blue-200/80">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
              <Clock className="h-4 w-4 text-blue-600" /> Persistent Self-Initiated Timer
            </CardTitle>
            <span className="text-[11px] text-muted-foreground">
              {activeTimer ? `Active (${activeTimer.status}) · survives reload` : 'Idle'}
            </span>
          </CardHeader>
          <CardContent className="space-y-3">
            {activeTimer ? (
              <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <RadialGauge
                      value={(elapsed % 3600) / 36}
                      size={74}
                      strokeWidth={6}
                      color={activeTimer.status === 'running' ? '#2563eb' : '#f59e0b'}
                      centerLabel={activeTimer.status === 'running' ? 'LIVE' : 'HOLD'}
                      subLabel="persisted"
                    />
                    <div>
                      <div className="text-sm font-bold text-blue-950">
                        {data.projects.find((p) => p.id === activeTimer.project_id)?.name ?? 'Project'}
                      </div>
                      <div className="text-xs text-blue-800">
                        {data.work_items.find((w) => w.id === activeTimer.task_id)?.title ?? 'Project level'}
                      </div>
                    </div>
                  </div>
                  <div className="font-mono text-3xl font-bold tracking-tight text-blue-950" role="timer" data-testid="mywork-timer-display">
                    {formatDuration(elapsed)}
                  </div>
                </div>
                <Input
                  value={activeTimer.notes}
                  onChange={(e) => workpulseEngine.updateActiveTimerNotes(member, e.target.value)}
                  placeholder="Work notes (auto-saved)…"
                  className="h-8 bg-white text-xs"
                />
                <div className="flex flex-wrap gap-2">
                  {activeTimer.status === 'running' ? (
                    <Button size="sm" variant="outline" className="h-8 gap-1.5 bg-white text-xs" onClick={() => workpulseEngine.pauseTimer(member)}>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </Button>
                  ) : (
                    <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={() => workpulseEngine.resumeTimer(member)}>
                      <Play className="h-3.5 w-3.5" /> Resume
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="destructive"
                    className="h-8 gap-1.5 text-xs"
                    onClick={() => {
                      try {
                        workpulseEngine.stopTimerAndSave(member)
                        toast.success('Timer stopped and saved to your weekly timesheet.')
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Save failed')
                      }
                    }}
                  >
                    <Square className="h-3.5 w-3.5 fill-current" /> Stop &amp; Save Entry
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs">
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="mw-proj">Project</Label>
                    <select
                      id="mw-proj"
                      value={effectiveProjectId}
                      onChange={(e) => { setSelectedProjectId(e.target.value); setSelectedTaskId('') }}
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                    >
                      {data.projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="mw-task">Work Item</Label>
                    <select
                      id="mw-task"
                      value={selectedTaskId}
                      onChange={(e) => setSelectedTaskId(e.target.value)}
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                    >
                      <option value="">General project time…</option>
                      {tasksForSelectedProject.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
                    </select>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="mw-bc">Billable Code</Label>
                    <select
                      id="mw-bc"
                      value={billableCodeId || data.billable_codes[0]?.id || ''}
                      onChange={(e) => setBillableCodeId(e.target.value)}
                      className="h-9 w-full rounded-md border bg-background px-2 text-xs"
                    >
                      {data.billable_codes.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.label}</option>)}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="mw-notes">Notes (optional)</Label>
                    <Input id="mw-notes" value={timerNotes} onChange={(e) => setTimerNotes(e.target.value)} placeholder="What are you working on?" className="h-9 text-xs" />
                  </div>
                </div>
                <Button size="sm" className="h-9 gap-1.5" onClick={() => handleStartTimer()}>
                  <Play className="h-3.5 w-3.5" /> Start Persistent Timer
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-semibold">This Week’s Timesheet</CardTitle>
            <TimesheetBadge status={currentTs?.status ?? 'draft'} />
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <RadialGauge
                  value={weekHours}
                  max={Math.max(1, member.weekly_capacity_hours)}
                  size={64}
                  color="#2563eb"
                  centerLabel={`${weekHours.toFixed(1)}h`}
                  subLabel={`/${member.weekly_capacity_hours}h`}
                />
                <div>
                  <div className="text-sm font-bold">Week of {thisMonday}</div>
                  <div className="text-muted-foreground">{myOpenTasks.length} open · <span className="text-red-700 font-medium">{myBlockedTasks.length} blocked</span></div>
                </div>
              </div>
            </div>
            <HorizontalMeter value={weekHours} max={Math.max(1, member.weekly_capacity_hours)} tone="blue" />

            {currentTs?.status === 'returned' && currentTs.review_comment && (
              <div role="alert" className="rounded border border-amber-300 bg-amber-50 p-2.5 text-amber-950">
                <strong>Returned by reviewer:</strong> {currentTs.review_comment}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {(!currentTs || currentTs.status === 'draft' || currentTs.status === 'returned' || currentTs.status === 'reopened') && (
                <Button
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={() => {
                    try {
                      workpulseEngine.submitTimesheet(member, thisMonday)
                      toast.success('Weekly timesheet submitted for reviewer approval.')
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Submission failed')
                    }
                  }}
                >
                  <Send className="h-3.5 w-3.5" /> Submit Weekly Timesheet
                </Button>
              )}
              <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                <Link to="/timesheets">Review &amp; Edit Entries</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Bottom Row: Assigned Tasks + Upcoming Booked Allocations */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-8">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold">Assigned Work Items ({myTasks.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {myTasks.length === 0 ? (
              <p className="py-6 text-center text-muted-foreground">No work items currently assigned to you.</p>
            ) : (
              myTasks.map((w) => {
                const proj = data.projects.find((p) => p.id === w.project_id)
                return (
                  <div key={w.id} className="rounded-lg border p-3 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <PriorityBadge priority={w.priority} />
                          <TaskStatusBadge status={w.status} />
                          <Link to={`/projects/${w.project_id}`} className="font-semibold text-blue-700 hover:underline">
                            {w.title}
                          </Link>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          {proj?.code} · {proj?.name} · Est. {w.estimated_hours}h · Due {w.due_date ?? 'Unscheduled'}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <select
                          aria-label={`Update status for ${w.title}`}
                          value={w.status}
                          onChange={(e) => {
                            try {
                              workpulseEngine.updateWorkItem(member, w.id, { status: e.target.value as TaskStatus }, w.version)
                              toast.success(`Updated "${w.title}" to ${e.target.value}.`)
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : 'Update failed')
                            }
                          }}
                          className="h-7 rounded border bg-background px-1.5 text-xs"
                        >
                          <option value="todo">To do</option>
                          <option value="in_progress">In progress</option>
                          <option value="blocked">Blocked</option>
                          <option value="in_review">In review</option>
                          <option value="completed">Completed</option>
                        </select>
                        {!activeTimer && w.status !== 'completed' && (
                          <Button size="sm" variant="outline" className="h-7 px-2 text-[11px] gap-1" onClick={() => handleStartTimer(w.project_id, w.id)}>
                            <Play className="h-3 w-3" /> Track
                          </Button>
                        )}
                        {w.status !== 'completed' && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px] text-amber-800 hover:bg-amber-50"
                            onClick={() => setBlockerOpenId(blockerOpenId === w.id ? null : w.id)}
                            title="Flag blocker"
                          >
                            <AlertOctagon className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </div>

                    {w.blocker_reason && (
                      <div className="flex items-center gap-1.5 rounded bg-red-50 px-2 py-1 text-[11px] text-red-800">
                        <AlertOctagon className="h-3.5 w-3.5 shrink-0" /> {w.blocker_reason}
                      </div>
                    )}

                    {w.status !== 'completed' && blockerOpenId === w.id && (
                      <div className="flex gap-1.5 pt-1">
                        <Input
                          autoFocus
                          value={blockerInput[w.id] ?? ''}
                          onChange={(e) => setBlockerInput({ ...blockerInput, [w.id]: e.target.value })}
                          placeholder="Describe blocker (notifies PM)…"
                          className="h-7 text-[11px]"
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          className="h-7 px-2 text-[11px]"
                          onClick={() => {
                            const reason = blockerInput[w.id]?.trim()
                            if (!reason) return
                            workpulseEngine.updateWorkItem(member, w.id, { status: 'blocked', blocker_reason: reason }, w.version)
                            setBlockerInput({ ...blockerInput, [w.id]: '' })
                            setBlockerOpenId(null)
                            toast.info('Blocker flagged.')
                          }}
                        >
                          Flag
                        </Button>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-4">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-indigo-600" /> My Published Schedule
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <p className="text-muted-foreground">Live allocations published from Capacity Planning:</p>
            {myBookings.length === 0 ? (
              <div className="rounded border border-dashed p-4 text-center text-muted-foreground">
                <CheckCircle2 className="mx-auto mb-1 h-5 w-5 text-slate-400" />
                No upcoming project allocations booked.
              </div>
            ) : (
              myBookings.slice(0, 8).map((a) => {
                const proj = data.projects.find((p) => p.id === a.project_id)
                return (
                  <div key={a.id} className="rounded-lg border bg-background p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate font-semibold">{proj?.code} · {proj?.name}</div>
                        <div className="font-mono text-[10px] text-muted-foreground">Wk {a.week_start} · {a.allocation_type}</div>
                      </div>
                      <span className="shrink-0 rounded-full bg-blue-100 px-2 py-0.5 font-mono font-bold text-blue-900">
                        {a.hours}h
                      </span>
                    </div>
                    <HorizontalMeter value={a.hours} max={Math.max(1, member.weekly_capacity_hours)} tone="blue" height="h-1.5" />
                  </div>
                )
              })
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
