import { useState, type FormEvent } from 'react'
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit3,
  History,
  Lock,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { hasPermission } from '@/lib/domain/permissions'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { addDaysIso, getMondayOfWeek } from '@/lib/domain/capacity'
import { TimesheetBadge } from '@/components/StatusPrimitives'
import { AvatarChip, HorizontalMeter, RadialGauge } from '@/components/VisualPrimitives'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatDuration } from '@/lib/utils'
import type { TimeEntry } from '@/types'

export default function Timesheets() {
  const { member, role } = useAuth()
  const { data } = useWorkspaceData()
  const [tab, setTab] = useState<'my' | 'review'>('my')
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()))

  // Manual Entry Modal
  const [manualOpen, setManualOpen] = useState(false)
  const [mProjectId, setMProjectId] = useState('')
  const [mTaskId, setMTaskId] = useState('')
  const [mCodeId, setMCodeId] = useState('')
  const [mDate, setMDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [mMinutes, setMMinutes] = useState('90')
  const [mNotes, setMNotes] = useState('')

  // Correction Modal
  const [editingEntry, setEditingEntry] = useState<TimeEntry | null>(null)
  const [editMinutes, setEditMinutes] = useState('')
  const [editNotes, setEditNotes] = useState('')
  const [editReason, setEditReason] = useState('')

  // Revision history modal
  const [historyEntry, setHistoryEntry] = useState<TimeEntry | null>(null)

  // Review comment per timesheet
  const [reviewComments, setReviewComments] = useState<Record<string, string>>({})

  if (!data || !member) return null

  const canReview = hasPermission(role, 'timesheet.review')
  const canReopen = hasPermission(role, 'timesheet.reopen')

  const myTimesheet = data.timesheets.find((t) => t.user_id === member.id && t.week_start === weekStart)
  const myWeekEntries = data.time_entries.filter(
    (e) => e.user_id === member.id && getMondayOfWeek(e.entry_date) === weekStart
  )
  const totalWeekHours = myWeekEntries.reduce((s, e) => s + e.duration_seconds / 3600, 0)
  const billableWeekHours = myWeekEntries.filter((e) => e.billable).reduce((s, e) => s + e.duration_seconds / 3600, 0)
  const isLocked = myTimesheet?.status === 'approved' || myTimesheet?.status === 'submitted'

  const submittedQueue = data.timesheets.filter((t) => t.status === 'submitted')
  const otherTimesheets = data.timesheets.filter((t) => t.status !== 'submitted')

  const handleAddManual = (e: FormEvent) => {
    e.preventDefault()
    try {
      const pid = mProjectId || data.projects[0]?.id
      if (!pid) return toast.error('Select a project.')
      workpulseEngine.addManualTimeEntry(member, {
        project_id: pid,
        task_id: mTaskId || null,
        billable_code_id: mCodeId || data.billable_codes[0]?.id || null,
        entry_date: mDate,
        duration_minutes: Number(mMinutes),
        notes: mNotes || null,
        idempotency_key: `manual-${member.id}-${mDate}-${pid}-${mMinutes}-${Date.now()}`,
      })
      toast.success('Manual time entry recorded.')
      setManualOpen(false)
      setMNotes('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to log time')
    }
  }

  const handleSaveCorrection = (e: FormEvent) => {
    e.preventDefault()
    if (!editingEntry) return
    try {
      workpulseEngine.correctTimeEntry(member, editingEntry.id, {
        duration_minutes: Number(editMinutes),
        notes: editNotes || null,
        reason: editReason,
      })
      toast.success('Time entry corrected and recorded in revision history.')
      setEditingEntry(null)
      setEditReason('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Correction blocked')
    }
  }

  const handleReviewAction = (tsId: string, action: 'approve' | 'return' | 'reopen') => {
    try {
      const comment = reviewComments[tsId] ?? ''
      workpulseEngine.reviewTimesheet(member, tsId, action, comment)
      toast.success(`Timesheet ${action === 'approve' ? 'approved and locked' : action === 'return' ? 'returned for correction' : 'reopened for edits'}.`)
      setReviewComments({ ...reviewComments, [tsId]: '' })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Review action failed')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">Timesheets &amp; Approvals</h1>
        {hasPermission(role, 'time.log_own') && (
          <Button
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={() => {
              setMProjectId(data.projects[0]?.id ?? '')
              setMDate(weekStart)
              setManualOpen(true)
            }}
          >
            <Plus className="h-3.5 w-3.5" /> Add Missed Time Manually
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b pb-2" role="tablist">
        {hasPermission(role, 'time.log_own') && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'my'}
            onClick={() => setTab('my')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === 'my' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
          >
            My Weekly Timesheet
          </button>
        )}
        {canReview && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'review'}
            onClick={() => setTab('review')}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${tab === 'review' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
          >
            Reviewer Queue ({submittedQueue.length} pending)
          </button>
        )}
      </div>

      {/* TAB 1: MY WEEKLY TIMESHEET */}
      {tab === 'my' && hasPermission(role, 'time.log_own') && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
            <div className="flex items-center gap-2">
              <Button size="sm" variant="outline" className="h-8 px-2" aria-label="Previous week" onClick={() => setWeekStart(addDaysIso(weekStart, -7))}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="font-mono text-xs font-semibold">
                Week: {weekStart} → {addDaysIso(weekStart, 6)}
              </span>
              <Button size="sm" variant="outline" className="h-8 px-2" aria-label="Next week" onClick={() => setWeekStart(addDaysIso(weekStart, 7))}>
                <ChevronRight className="h-4 w-4" />
              </Button>
              <TimesheetBadge status={myTimesheet?.status ?? 'draft'} />
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span>Total: <strong className="font-mono">{totalWeekHours.toFixed(2)}h</strong></span>
              <span>Billable: <strong className="font-mono text-emerald-700">{billableWeekHours.toFixed(2)}h</strong></span>
              {!isLocked && (
                <Button
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  onClick={() => {
                    try {
                      workpulseEngine.submitTimesheet(member, weekStart)
                      toast.success(`Submitted week of ${weekStart} for approval.`)
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Submission failed')
                    }
                  }}
                >
                  <Send className="h-3.5 w-3.5" /> Submit Week
                </Button>
              )}
            </div>
          </div>

          {myTimesheet?.status === 'returned' && (
            <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              <strong>Returned for correction:</strong> {myTimesheet.review_comment} — Correct the affected entries below and resubmit.
            </div>
          )}

          {myTimesheet?.status === 'approved' && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
              <Lock className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                <strong>Approved &amp; Locked:</strong> These entries feed project P&amp;L and client billing and cannot be silently edited. Ask a Delivery Lead or Finance Reviewer to reopen the timesheet if an adjustment is required.
              </span>
            </div>
          )}

          {/* Visual Weekly Gauges + Mon-Sun Daily Hours Bar Strip */}
          <div className="grid gap-3 lg:grid-cols-12">
            <Card className="lg:col-span-5">
              <CardContent className="flex items-center justify-around gap-3 p-3.5">
                <div className="flex items-center gap-2.5">
                  <RadialGauge value={totalWeekHours} max={Math.max(1, member.weekly_capacity_hours)} size={56} color="#2563eb" centerLabel={`${totalWeekHours.toFixed(1)}h`} />
                  <div className="text-xs">
                    <div className="font-semibold">Logged</div>
                    <div className="text-[11px] text-muted-foreground">of {member.weekly_capacity_hours}h cap</div>
                  </div>
                </div>
                <div className="flex items-center gap-2.5">
                  <RadialGauge
                    value={totalWeekHours > 0 ? Math.round((billableWeekHours / totalWeekHours) * 100) : 0}
                    size={56}
                    color="#10b981"
                    centerLabel={`${totalWeekHours > 0 ? Math.round((billableWeekHours / totalWeekHours) * 100) : 0}%`}
                  />
                  <div className="text-xs">
                    <div className="font-semibold">Billable</div>
                    <div className="font-mono text-[11px] text-emerald-700">{billableWeekHours.toFixed(1)}h</div>
                  </div>
                </div>
              </CardContent>
            </Card>

            <div className="lg:col-span-7 grid grid-cols-7 gap-2 rounded-lg border bg-card p-3">
              {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((dayLabel, idx) => {
                const iso = addDaysIso(weekStart, idx)
                const hrs = myWeekEntries
                  .filter((e) => e.entry_date === iso)
                  .reduce((s, e) => s + e.duration_seconds / 3600, 0)
                const barPct = Math.min(100, Math.round((hrs / 8) * 100))
                return (
                  <div key={iso} className="flex flex-col items-center gap-1">
                    <div className="font-mono text-[10px] font-semibold text-foreground">{hrs > 0 ? `${hrs.toFixed(1)}h` : '—'}</div>
                    <div className="flex h-14 w-full max-w-[36px] items-end overflow-hidden rounded-md bg-slate-100 p-0.5">
                      <div
                        className={`w-full rounded-sm transition-all ${hrs > 8 ? 'bg-amber-500' : hrs > 0 ? 'bg-blue-600' : 'bg-transparent'}`}
                        style={{ height: `${Math.max(hrs > 0 ? 12 : 0, barPct)}%` }}
                      />
                    </div>
                    <div className="text-[10px] font-medium text-muted-foreground">{dayLabel}</div>
                  </div>
                )
              })}
            </div>
          </div>

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Date</th>
                    <th className="px-3 py-2.5 font-medium">Project &amp; Task</th>
                    <th className="px-3 py-2.5 font-medium">Code</th>
                    <th className="px-3 py-2.5 font-medium">Source</th>
                    <th className="px-3 py-2.5 font-medium">Duration</th>
                    <th className="px-3 py-2.5 font-medium">Notes</th>
                    <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {myWeekEntries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                        No time entries logged for the week of {weekStart}. Start a timer in My Work or add a manual entry above.
                      </td>
                    </tr>
                  ) : (
                    myWeekEntries.map((e) => {
                      const proj = data.projects.find((p) => p.id === e.project_id)
                      const task = data.work_items.find((w) => w.id === e.task_id)
                      const code = data.billable_codes.find((b) => b.id === e.billable_code_id)
                      const locked = e.approval_status === 'approved' || e.approval_status === 'submitted'
                      return (
                        <tr key={e.id}>
                          <td className="px-4 py-2.5 font-mono whitespace-nowrap">{e.entry_date}</td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium">{proj?.code} · {proj?.name}</div>
                            <div className="text-[11px] text-muted-foreground">{task?.title ?? 'General project'}</div>
                          </td>
                          <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                            {code?.code ?? 'STD'} {e.billable ? '' : '(NB)'}
                          </td>
                          <td className="px-3 py-2.5 capitalize text-muted-foreground">{e.source}</td>
                          <td className="px-3 py-2.5 font-mono font-semibold">{formatDuration(e.duration_seconds)}</td>
                          <td className="px-3 py-2.5 text-muted-foreground">{e.notes ?? '—'}</td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                            {e.revisions.length > 0 && (
                              <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setHistoryEntry(e)}>
                                <History className="h-3.5 w-3.5 mr-1" /> ({e.revisions.length})
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={locked}
                              className="h-7 px-2 text-xs gap-1"
                              onClick={() => {
                                setEditingEntry(e)
                                setEditMinutes(String(Math.round(e.duration_seconds / 60)))
                                setEditNotes(e.notes ?? '')
                                setEditReason('')
                              }}
                            >
                              {locked ? <Lock className="h-3 w-3" /> : <Edit3 className="h-3 w-3" />} Correct
                            </Button>
                            {!locked && (
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-red-600 hover:bg-red-50"
                                aria-label="Delete time entry"
                                onClick={() => {
                                  try {
                                    workpulseEngine.deleteTimeEntry(member, e.id)
                                    toast.success('Entry removed.')
                                  } catch (err) {
                                    toast.error(err instanceof Error ? err.message : 'Delete failed')
                                  }
                                }}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 2: REVIEWER QUEUE */}
      {(tab === 'review' || !hasPermission(role, 'time.log_own')) && canReview && (
        <div className="space-y-4">
          <div className="space-y-3">
            <h2 className="text-sm font-semibold">Pending Review ({submittedQueue.length})</h2>
            {submittedQueue.length === 0 ? (
              <Card><CardContent className="p-6 text-center text-xs text-muted-foreground">All submitted timesheets have been reviewed.</CardContent></Card>
            ) : (
              submittedQueue.map((ts) => {
                const owner = data.members.find((m) => m.id === ts.user_id)
                const entries = data.time_entries.filter((e) => e.timesheet_id === ts.id || (e.user_id === ts.user_id && getMondayOfWeek(e.entry_date) === ts.week_start))
                const hrs = entries.reduce((s, e) => s + e.duration_seconds / 3600, 0)
                return (
                  <Card key={ts.id} className="border-blue-200">
                    <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-2">
                      <div className="flex items-center gap-3">
                        <AvatarChip name={owner?.full_name ?? 'Member'} subtitle={`Week of ${ts.week_start} · ${entries.length} entries`} size="md" />
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-mono text-xs font-bold text-blue-900 border border-blue-200">
                          {hrs.toFixed(2)}h
                        </span>
                        <TimesheetBadge status={ts.status} />
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs">
                      <HorizontalMeter value={hrs} max={40} tone="blue" height="h-1.5" />
                      <div className="rounded border divide-y">
                        {entries.map((e) => {
                          const p = data.projects.find((pr) => pr.id === e.project_id)
                          return (
                            <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                              <div>
                                <span className="font-mono text-muted-foreground mr-2">{e.entry_date}</span>
                                <span className="font-semibold">{p?.code}</span>
                                <span className="ml-2 text-muted-foreground">{e.notes || 'No notes'}</span>
                              </div>
                              <span className="font-mono font-semibold">{(e.duration_seconds / 3600).toFixed(2)}h</span>
                            </div>
                          )
                        })}
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          value={reviewComments[ts.id] ?? ''}
                          onChange={(e) => setReviewComments({ ...reviewComments, [ts.id]: e.target.value })}
                          placeholder="Review note (required to return for correction)…"
                          className="h-8 flex-1 min-w-[200px] text-xs"
                        />
                        <Button size="sm" variant="outline" className="h-8 gap-1 text-xs text-amber-800 border-amber-300" onClick={() => handleReviewAction(ts.id, 'return')}>
                          <RotateCcw className="h-3.5 w-3.5" /> Return for Correction
                        </Button>
                        <Button size="sm" className="h-8 gap-1 text-xs bg-emerald-700 hover:bg-emerald-800 text-white" onClick={() => handleReviewAction(ts.id, 'approve')}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Lock
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                )
              })
            )}
          </div>

          <div className="space-y-2 pt-2">
            <h2 className="text-sm font-semibold">Recent Approved / Returned / Draft Timesheets</h2>
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-muted/50 text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Person</th>
                      <th className="px-3 py-2 font-medium">Week</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 text-right font-medium">Hours</th>
                      <th className="px-3 py-2 font-medium">Review Note</th>
                      <th className="px-4 py-2 text-right font-medium">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {otherTimesheets.map((ts) => {
                      const owner = data.members.find((m) => m.id === ts.user_id)
                      const hrs = data.time_entries
                        .filter((e) => e.timesheet_id === ts.id || (e.user_id === ts.user_id && getMondayOfWeek(e.entry_date) === ts.week_start))
                        .reduce((s, e) => s + e.duration_seconds / 3600, 0)
                      return (
                        <tr key={ts.id}>
                          <td className="px-4 py-2 font-medium">{owner?.full_name ?? '—'}</td>
                          <td className="px-3 py-2 font-mono">{ts.week_start}</td>
                          <td className="px-3 py-2"><TimesheetBadge status={ts.status} /></td>
                          <td className="px-3 py-2 text-right font-mono">{hrs.toFixed(1)}h</td>
                          <td className="px-3 py-2 text-muted-foreground">{ts.review_comment ?? '—'}</td>
                          <td className="px-4 py-2 text-right">
                            {ts.status === 'approved' && canReopen && (
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px]"
                                onClick={() => {
                                  const reason = window.prompt('Audit reason for reopening this approved timesheet:')
                                  if (!reason) return
                                  try {
                                    workpulseEngine.reviewTimesheet(member, ts.id, 'reopen', reason)
                                    toast.success('Timesheet reopened with audit trail.')
                                  } catch (err) {
                                    toast.error(err instanceof Error ? err.message : 'Reopen failed')
                                  }
                                }}
                              >
                                Reopen
                              </Button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Manual Time Entry Modal */}
      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add Missed Time Entry Manually</DialogTitle></DialogHeader>
          <form onSubmit={handleAddManual} className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label htmlFor="man-proj">Project</Label>
              <select id="man-proj" value={mProjectId || data.projects[0]?.id || ''} onChange={(e) => setMProjectId(e.target.value)} className="h-9 w-full rounded border bg-background px-2 text-xs">
                {data.projects.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="man-task">Work Item (optional)</Label>
              <select id="man-task" value={mTaskId} onChange={(e) => setMTaskId(e.target.value)} className="h-9 w-full rounded border bg-background px-2 text-xs">
                <option value="">General project time</option>
                {data.work_items.filter((w) => w.project_id === (mProjectId || data.projects[0]?.id)).map((w) => (
                  <option key={w.id} value={w.id}>{w.title}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="man-date">Date</Label>
                <Input id="man-date" type="date" required value={mDate} onChange={(e) => setMDate(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="man-mins">Duration (minutes)</Label>
                <Input id="man-mins" type="number" min={1} max={1440} required value={mMinutes} onChange={(e) => setMMinutes(e.target.value)} />
              </div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="man-code">Billable Code</Label>
              <select id="man-code" value={mCodeId || data.billable_codes[0]?.id || ''} onChange={(e) => setMCodeId(e.target.value)} className="h-9 w-full rounded border bg-background px-2 text-xs">
                {data.billable_codes.map((b) => <option key={b.id} value={b.id}>{b.code} — {b.label}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="man-notes">Notes</Label>
              <Input id="man-notes" value={mNotes} onChange={(e) => setMNotes(e.target.value)} placeholder="Describe the missed work session…" />
            </div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setManualOpen(false)}>Cancel</Button><Button type="submit">Save Manual Entry</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Correct Entry Modal */}
      <Dialog open={Boolean(editingEntry)} onOpenChange={(o) => !o && setEditingEntry(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Correct Time Entry (Audited)</DialogTitle></DialogHeader>
          <form onSubmit={handleSaveCorrection} className="space-y-3 text-xs">
            <div className="space-y-1">
              <Label htmlFor="cor-mins">Corrected Duration (minutes)</Label>
              <Input id="cor-mins" type="number" min={1} max={1440} required value={editMinutes} onChange={(e) => setEditMinutes(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cor-notes">Updated Notes</Label>
              <Input id="cor-notes" value={editNotes} onChange={(e) => setEditNotes(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="cor-reason">Reason for Correction (saved in revision history)</Label>
              <Input id="cor-reason" required value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="e.g., Forgot to pause timer during lunch / reviewer feedback" />
            </div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setEditingEntry(null)}>Cancel</Button><Button type="submit">Save Correction</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Revision History Modal */}
      <Dialog open={Boolean(historyEntry)} onOpenChange={(o) => !o && setHistoryEntry(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Time Entry Change History</DialogTitle></DialogHeader>
          <div className="space-y-2 text-xs">
            {historyEntry?.revisions.map((rev) => (
              <div key={rev.id} className="rounded border p-2.5 space-y-1">
                <div className="font-semibold">{rev.changed_by_name} · <span className="font-normal text-muted-foreground">{rev.changed_at.slice(0, 16).replace('T', ' ')}</span></div>
                <div>Duration: <span className="font-mono">{Math.round(rev.previous_duration_seconds / 60)}m → {Math.round(rev.new_duration_seconds / 60)}m</span></div>
                <div className="text-muted-foreground">Reason: {rev.reason}</div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
