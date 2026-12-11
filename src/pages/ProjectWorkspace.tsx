import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowLeft,
  CheckSquare,
  Globe,
  MessageSquare,
  Plus,
  ShieldAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { hasPermission } from '@/lib/domain/permissions'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { detectDependencyConflicts } from '@/lib/domain/capacity'
import { computeProjectFinancials } from '@/lib/domain/financials'
import {
  BillingModelBadge,
  formatCurrency,
  HealthBadge,
  PermissionDeniedState,
  PriorityBadge,
  TaskStatusBadge,
} from '@/components/StatusPrimitives'
import { HoursFunnelVisual, MilestoneStepper, RadialGauge } from '@/components/VisualPrimitives'
import { AvatarChip, HorizontalMeter } from '@/components/VisualPrimitives'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ProjectDocuments } from '@/components/ProjectDocuments'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { formatDuration } from '@/lib/utils'
import type { Priority, ProjectHealth, TaskStatus, WorkItem } from '@/types'

type WorkspaceTab = 'delivery' | 'schedule' | 'team' | 'time' | 'budget' | 'activity' | 'documents'

export default function ProjectWorkspace() {
  const { projectId } = useParams()
  const { member, role } = useAuth()
  const { data } = useWorkspaceData()
  const [tab, setTab] = useState<WorkspaceTab>('delivery')
  const [deliveryMode, setDeliveryMode] = useState<'list' | 'board'>('board')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [activeWorkItem, setActiveWorkItem] = useState<WorkItem | null>(null)
  const [commentText, setCommentText] = useState('')
  const [newSubtaskTitle, setNewSubtaskTitle] = useState('')

  // New work item modal
  const [newTaskOpen, setNewTaskOpen] = useState(false)
  const [tTitle, setTTitle] = useState('')
  const [tDesc, setTDesc] = useState('')
  const [tAssignee, setTAssignee] = useState('')
  const [tPriority, setTPriority] = useState<Priority>('medium')
  const [tEst, setTEst] = useState('8')
  const [tDue, setTDue] = useState('')

  // New milestone modal
  const [newMsOpen, setNewMsOpen] = useState(false)
  const [msTitle, setMsTitle] = useState('')
  const [msDue, setMsDue] = useState('')
  const [msDep, setMsDep] = useState('')
  const [msPub, setMsPub] = useState(false)
  const [msSummary, setMsSummary] = useState('')

  // New status update form
  const [suHealth, setSuHealth] = useState<ProjectHealth>('on_track')
  const [suSummary, setSuSummary] = useState('')
  const [suAccomp, setSuAccomp] = useState('')
  const [suNext, setSuNext] = useState('')
  const [suClientPub, setSuClientPub] = useState(false)

  // New risk/issue form
  const [riskTitle, setRiskTitle] = useState('')
  const [riskType, setRiskType] = useState<'risk' | 'issue'>('risk')
  const [riskSeverity, setRiskSeverity] = useState<Priority>('high')
  const [riskMitigation, setRiskMitigation] = useState('')

  if (!data || !member) return null

  const project = data.projects.find((p) => p.id === projectId)
  if (!project) {
    return (
      <PermissionDeniedState
        title="Project unavailable"
        description="This project does not exist in your active organization, or your role does not have visibility to view it."
      />
    )
  }

  const client = data.clients.find((c) => c.id === project.client_id)
  const canEditProject = hasPermission(role, 'project.edit')
  const canEditAnyTask = hasPermission(role, 'work_item.edit_any')
  const canFinance = hasPermission(role, 'finance.view')
  const canPublishClient = hasPermission(role, 'project.publish_client')

  const projectTasks = data.work_items.filter((w) => w.project_id === project.id)
  const projectPhases = data.phases.filter((ph) => ph.project_id === project.id).sort((a, b) => a.order_index - b.order_index)
  const projectMilestones = data.milestones.filter((m) => m.project_id === project.id)
  const projectAllocations = data.allocations.filter((a) => a.project_id === project.id)
  const projectEntries = data.time_entries.filter((e) => e.project_id === project.id)
  const projectRisks = data.risks_issues.filter((r) => r.project_id === project.id)
  const projectUpdates = data.status_updates.filter((u) => u.project_id === project.id)
  const conflicts = detectDependencyConflicts(projectMilestones, projectTasks)
  const deliveryMembers = data.members.filter((m) => m.active && m.role !== 'client_guest')

  const financials = canFinance
    ? computeProjectFinancials({
        project,
        workItems: data.work_items,
        allocations: data.allocations,
        timeEntries: data.time_entries,
        members: data.members,
        rateCards: data.rate_cards,
        billableCodes: data.billable_codes,
      })
    : null

  const handleCreateTask = (e: FormEvent) => {
    e.preventDefault()
    try {
      workpulseEngine.createWorkItem(member, {
        project_id: project.id,
        title: tTitle,
        description: tDesc || null,
        assignee_id: tAssignee || null,
        priority: tPriority,
        estimated_hours: Number(tEst) || 0,
        due_date: tDue || null,
      })
      toast.success('Work item created.')
      setNewTaskOpen(false)
      setTTitle('')
      setTDesc('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create work item')
    }
  }

  const handleCreateMilestone = (e: FormEvent) => {
    e.preventDefault()
    try {
      workpulseEngine.createMilestone(member, {
        project_id: project.id,
        title: msTitle,
        due_date: msDue || project.end_date,
        depends_on_milestone_id: msDep || null,
        client_published: msPub,
        deliverable_summary: msSummary,
      })
      toast.success('Milestone added.')
      setNewMsOpen(false)
      setMsTitle('')
      setMsSummary('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add milestone')
    }
  }

  const handlePublishUpdate = (e: FormEvent) => {
    e.preventDefault()
    try {
      workpulseEngine.createStatusUpdate(member, {
        project_id: project.id,
        health: suHealth,
        summary: suSummary,
        accomplishments: suAccomp,
        next_steps: suNext,
        published_to_client: suClientPub,
      })
      toast.success(suClientPub ? 'Status update published to Client Portal.' : 'Internal status update posted.')
      setSuSummary('')
      setSuAccomp('')
      setSuNext('')
      setSuClientPub(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not post status update')
    }
  }

  const handleAddRisk = (e: FormEvent) => {
    e.preventDefault()
    if (!riskTitle.trim()) return
    try {
      workpulseEngine.createRiskIssue(member, {
        project_id: project.id,
        type: riskType,
        title: riskTitle,
        description: riskMitigation,
        severity: riskSeverity,
        status: 'open',
        owner_id: member.id,
        mitigation_plan: riskMitigation,
        due_date: project.end_date,
      })
      toast.success(`Added ${riskType} to register.`)
      setRiskTitle('')
      setRiskMitigation('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add risk')
    }
  }

  const freshActiveWorkItem = activeWorkItem ? data.work_items.find((w) => w.id === activeWorkItem.id) ?? null : null

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link to="/projects" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Projects
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-semibold text-white">{project.code}</span>
            <h1 className="text-xl font-bold tracking-tight">{project.name}</h1>
            <HealthBadge health={project.health} />
            <BillingModelBadge model={project.billing_model} />
          </div>
          <p className="text-xs text-muted-foreground">
            {client?.name ?? 'Internal'} · Schedule <span className="font-mono">{project.start_date} → {project.end_date}</span>
            {project.end_date !== project.baseline_end_date && (
              <span className="ml-2 text-amber-700">(Baseline end: {project.baseline_end_date})</span>
            )}
            <span className="ml-2 text-[11px]">· rev v{project.version}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canPublishClient && (
            <Button
              size="sm"
              variant={project.client_visible ? 'default' : 'outline'}
              className="h-8 gap-1.5 text-xs"
              onClick={() => {
                try {
                  workpulseEngine.updateProject(member, project.id, { client_visible: !project.client_visible }, project.version)
                  toast.success(project.client_visible ? 'Hidden from Client Portal.' : 'Enabled on Client Portal (published items only).')
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Failed to update visibility')
                }
              }}
            >
              <Globe className="h-3.5 w-3.5" />
              {project.client_visible ? 'Client Portal: ON' : 'Client Portal: OFF'}
            </Button>
          )}
          <Button asChild size="sm" variant="outline" className="h-8 text-xs">
            <Link to="/capacity">View in Capacity Planner</Link>
          </Button>
        </div>
      </div>

      {/* Visual Project Hero Gauges */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <RadialGauge
              value={projectTasks.filter((w) => w.status === 'completed').length}
              max={Math.max(1, projectTasks.length)}
              size={54}
              color="#2563eb"
              centerLabel={`${projectTasks.length > 0 ? Math.round((projectTasks.filter((w) => w.status === 'completed').length / projectTasks.length) * 100) : 0}%`}
            />
            <div>
              <div className="text-xs text-muted-foreground">Delivery</div>
              <div className="font-mono text-base font-bold">
                {projectTasks.filter((w) => w.status === 'completed').length}/{projectTasks.length} tasks
              </div>
              <div className="text-[11px] text-red-700">{projectTasks.filter((w) => w.status === 'blocked').length} blocked</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <RadialGauge
              value={projectMilestones.filter((m) => m.status === 'completed').length}
              max={Math.max(1, projectMilestones.length)}
              size={54}
              color="#10b981"
              centerLabel={`${projectMilestones.filter((m) => m.status === 'completed').length}/${projectMilestones.length}`}
            />
            <div>
              <div className="text-xs text-muted-foreground">Milestones</div>
              <div className="font-mono text-base font-bold">{projectMilestones.length} gates</div>
              <div className="text-[11px] text-amber-700">{conflicts.length} conflicts</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <RadialGauge
              value={projectEntries.filter((e) => e.approval_status === 'approved').reduce((s, e) => s + e.duration_seconds / 3600, 0)}
              max={Math.max(1, project.planned_hours)}
              size={54}
              color="#6366f1"
              centerLabel={`${projectEntries.reduce((s, e) => s + e.duration_seconds / 3600, 0).toFixed(0)}h`}
            />
            <div>
              <div className="text-xs text-muted-foreground">Logged Time</div>
              <div className="font-mono text-base font-bold">
                {projectEntries.reduce((s, e) => s + e.duration_seconds / 3600, 0).toFixed(1)}h
              </div>
              <div className="text-[11px] text-muted-foreground">of {project.planned_hours}h plan</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            {canFinance && financials ? (
              <>
                <RadialGauge
                  value={Math.max(0, financials.forecastMarginPct)}
                  size={54}
                  color={financials.forecastMarginPct < 20 ? '#dc2626' : '#10b981'}
                  centerLabel={`${financials.forecastMarginPct}%`}
                />
                <div>
                  <div className="text-xs text-muted-foreground">Forecast Margin</div>
                  <div className="font-mono text-base font-bold">{formatCurrency(financials.forecastMarginAmount)}</div>
                  <div className="text-[11px] text-muted-foreground">Budget {formatCurrency(project.budget_amount)}</div>
                </div>
              </>
            ) : (
              <div>
                <div className="text-xs text-muted-foreground">Project Lead</div>
                <div className="mt-1">
                  {data.members.find((m) => m.id === project.manager_id) ? (
                    <AvatarChip name={data.members.find((m) => m.id === project.manager_id)!.full_name} size="md" />
                  ) : (
                    <span className="text-xs font-semibold">Unassigned</span>
                  )}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 6 Project Workspace Tabs */}
      <div className="flex flex-wrap gap-1 border-b pb-2" role="tablist">
        {([
          ['delivery', `Delivery (${projectTasks.length})`],
          ['schedule', `Schedule & Milestones (${projectMilestones.length})`],
          ['team', `Team & Allocations (${projectAllocations.length})`],
          ['time', `Time (${projectEntries.length})`],
          ['budget', 'Budget & Margin'],
          ['activity', `Activity, Risks & Updates (${projectRisks.length + projectUpdates.length})`],
          ['documents', `Documents (${data.documents.filter((d) => d.project_id === project.id).length})`],
        ] as [WorkspaceTab, string][]).map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              tab === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB 1: DELIVERY */}
      {tab === 'delivery' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="flex rounded-md border bg-card p-0.5 text-xs">
                <button type="button" onClick={() => setDeliveryMode('list')} className={`rounded px-2.5 py-1 ${deliveryMode === 'list' ? 'bg-primary text-primary-foreground' : ''}`}>List</button>
                <button type="button" onClick={() => setDeliveryMode('board')} className={`rounded px-2.5 py-1 ${deliveryMode === 'board' ? 'bg-primary text-primary-foreground' : ''}`}>Board</button>
              </div>
              {selectedIds.length > 0 && canEditAnyTask && (
                <div className="flex items-center gap-1.5 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs">
                  <span className="font-medium text-blue-900">{selectedIds.length} selected:</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => {
                      workpulseEngine.bulkUpdateWorkItems(member, selectedIds, { status: 'completed' })
                      setSelectedIds([])
                      toast.success('Marked selected work items completed.')
                    }}
                  >
                    Mark Completed
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px]"
                    onClick={() => {
                      workpulseEngine.bulkUpdateWorkItems(member, selectedIds, { status: 'in_progress' })
                      setSelectedIds([])
                      toast.success('Moved selected work items to In Progress.')
                    }}
                  >
                    Move In Progress
                  </Button>
                </div>
              )}
            </div>

            {hasPermission(role, 'work_item.create') && (
              <Button size="sm" onClick={() => setNewTaskOpen(true)} className="h-8 gap-1 text-xs">
                <Plus className="h-3.5 w-3.5" /> Add Work Item
              </Button>
            )}
          </div>

          {deliveryMode === 'list' ? (
            <Card>
              <CardContent className="overflow-x-auto p-0">
                <table className="w-full text-left text-xs">
                  <thead className="border-b bg-muted/50 text-muted-foreground">
                    <tr>
                      {canEditAnyTask && <th className="w-8 px-3 py-2" />}
                      <th className="px-3 py-2 font-medium">Work Item</th>
                      <th className="px-3 py-2 font-medium">Assignee</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Priority</th>
                      <th className="px-3 py-2 text-right font-medium">Est.</th>
                      <th className="px-3 py-2 font-medium">Due</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {projectTasks.map((w) => {
                      const assignee = data.members.find((m) => m.id === w.assignee_id)
                      const checked = selectedIds.includes(w.id)
                      return (
                        <tr key={w.id} className="hover:bg-muted/30">
                          {canEditAnyTask && (
                            <td className="px-3 py-2">
                              <input
                                type="checkbox"
                                aria-label={`Select ${w.title}`}
                                checked={checked}
                                onChange={(e) => setSelectedIds(e.target.checked ? [...selectedIds, w.id] : selectedIds.filter((id) => id !== w.id))}
                              />
                            </td>
                          )}
                          <td className="px-3 py-2">
                            <button type="button" onClick={() => setActiveWorkItem(w)} className="text-left font-medium text-blue-700 hover:underline">
                              {w.title}
                            </button>
                            {w.blocker_reason && (
                              <div className="mt-0.5 text-[11px] text-red-700">Blocker: {w.blocker_reason}</div>
                            )}
                            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                              {w.subtasks.length > 0 && <span><CheckSquare className="inline h-3 w-3 mr-0.5" />{w.subtasks.filter((s) => s.completed).length}/{w.subtasks.length}</span>}
                              {w.comments.length > 0 && <span><MessageSquare className="inline h-3 w-3 mr-0.5" />{w.comments.length}</span>}
                              {w.client_published && <span className="text-emerald-700 font-medium">Client Deliverable</span>}
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            {assignee ? assignee.full_name : <span className="text-amber-700 font-medium">Unstaffed ({w.placeholder_role ?? 'Open'})</span>}
                          </td>
                          <td className="px-3 py-2"><TaskStatusBadge status={w.status} /></td>
                          <td className="px-3 py-2"><PriorityBadge priority={w.priority} /></td>
                          <td className="px-3 py-2 text-right font-mono">{w.estimated_hours}h</td>
                          <td className="px-3 py-2 font-mono">{w.due_date ?? '—'}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
              {(['todo', 'in_progress', 'blocked', 'in_review', 'completed'] as TaskStatus[]).map((st) => {
                const items = projectTasks.filter((w) => w.status === st)
                return (
                  <div key={st} className="rounded-lg border bg-muted/40 p-2.5 space-y-2">
                    <div className="flex items-center justify-between">
                      <TaskStatusBadge status={st} />
                      <span className="text-xs font-semibold text-muted-foreground">{items.length}</span>
                    </div>
                    {items.map((w) => {
                      const assignee = data.members.find((m) => m.id === w.assignee_id)
                      const doneSub = w.subtasks.filter((s) => s.completed).length
                      return (
                        <button
                          key={w.id}
                          type="button"
                          onClick={() => setActiveWorkItem(w)}
                          className="block w-full rounded-lg border bg-card p-2.5 text-left text-xs shadow-sm transition hover:border-blue-400 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="font-semibold text-foreground leading-snug">{w.title}</span>
                            <PriorityBadge priority={w.priority} />
                          </div>
                          {w.subtasks.length > 0 && (
                            <HorizontalMeter value={doneSub} max={w.subtasks.length} tone="emerald" height="h-1" />
                          )}
                          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                            {assignee ? <AvatarChip name={assignee.full_name} size="xs" /> : <span className="text-amber-700 font-medium">Unstaffed</span>}
                            <span className="font-mono font-semibold">{w.estimated_hours}h</span>
                          </div>
                        </button>
                      )
                    })}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SCHEDULE & MILESTONES */}
      {tab === 'schedule' && (
        <div className="space-y-4">
          {conflicts.length > 0 && (
            <div role="alert" className="rounded-lg border border-red-300 bg-red-50 p-3 text-xs text-red-900 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <AlertTriangle className="h-4 w-4 text-red-600" />
                {conflicts.length} Dependency Conflict(s) Detected
              </div>
              {conflicts.map((c) => <div key={c.id}>• {c.message}</div>)}
            </div>
          )}

          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Phases &amp; Baseline Milestones</h2>
            {canEditProject && (
              <Button size="sm" className="h-8 gap-1 text-xs" onClick={() => setNewMsOpen(true)}>
                <Plus className="h-3.5 w-3.5" /> Add Milestone
              </Button>
            )}
          </div>

          {projectMilestones.length > 0 && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Milestone Roadmap</CardTitle></CardHeader>
              <CardContent className="pt-2">
                <MilestoneStepper milestones={projectMilestones} />
              </CardContent>
            </Card>
          )}

          {projectPhases.length > 0 && (
            <div className="grid gap-2 md:grid-cols-3">
              {projectPhases.map((ph) => (
                <Card key={ph.id}>
                  <CardContent className="p-3 text-xs">
                    <div className="font-semibold">{ph.name}</div>
                    <div className="mt-1 font-mono text-muted-foreground">{ph.start_date} → {ph.end_date}</div>
                    {ph.end_date > ph.baseline_end_date && (
                      <div className="text-[11px] text-amber-700">Baseline end: {ph.baseline_end_date}</div>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Milestone</th>
                    <th className="px-3 py-2 font-medium">Target Date</th>
                    <th className="px-3 py-2 font-medium">Baseline Date</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Client Portal</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {projectMilestones.map((m) => {
                    const slipped = m.due_date > m.baseline_due_date
                    return (
                      <tr key={m.id}>
                        <td className="px-4 py-2.5">
                          <div className="font-medium">{m.title}</div>
                          {m.deliverable_summary && <div className="text-[11px] text-muted-foreground">{m.deliverable_summary}</div>}
                        </td>
                        <td className="px-3 py-2.5 font-mono">{m.due_date}</td>
                        <td className="px-3 py-2.5 font-mono">
                          {m.baseline_due_date}
                          {slipped && <span className="ml-1 text-[10px] font-sans text-amber-700">(slipped)</span>}
                        </td>
                        <td className="px-3 py-2.5">
                          {canEditProject ? (
                            <select
                              aria-label={`Milestone status for ${m.title}`}
                              value={m.status}
                              onChange={(e) => {
                                workpulseEngine.updateMilestone(member, m.id, { status: e.target.value as typeof m.status })
                                toast.success('Milestone status updated.')
                              }}
                              className="h-7 rounded border bg-background px-1.5 text-xs"
                            >
                              <option value="upcoming">Upcoming</option>
                              <option value="at_risk">At Risk</option>
                              <option value="completed">Completed</option>
                              <option value="missed">Missed</option>
                            </select>
                          ) : (
                            <span className="uppercase">{m.status}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {canPublishClient ? (
                            <label className="inline-flex items-center gap-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={m.client_published}
                                onChange={(e) => {
                                  workpulseEngine.updateMilestone(member, m.id, { client_published: e.target.checked })
                                  toast.success(e.target.checked ? 'Published milestone to Client Portal.' : 'Removed from Client Portal.')
                                }}
                              />
                              <span>{m.client_published ? 'Published' : 'Internal only'}</span>
                            </label>
                          ) : (
                            <span>{m.client_published ? 'Published' : 'Internal'}</span>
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
      )}

      {/* TAB 3: TEAM */}
      {tab === 'team' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Project Staffing &amp; Role Placeholders</h2>
            <Button asChild size="sm" variant="outline" className="h-7 text-xs">
              <Link to="/capacity">Open Capacity Planner →</Link>
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {projectAllocations.map((a) => {
              const person = a.user_id ? data.members.find((m) => m.id === a.user_id) : null
              return (
                <Card key={a.id} className={!person ? 'border-dashed border-amber-400 bg-amber-50/40' : ''}>
                  <CardContent className="space-y-2.5 p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      {person ? (
                        <AvatarChip name={person.full_name} subtitle={person.job_title} size="md" />
                      ) : (
                        <div className="font-bold text-amber-900">TBD: {a.placeholder_role}</div>
                      )}
                      <span className="rounded-full bg-blue-50 px-2 py-0.5 font-mono font-bold text-blue-800 border border-blue-200">
                        {a.hours}h
                      </span>
                    </div>
                    <HorizontalMeter value={a.hours} max={40} tone={!person ? 'amber' : 'blue'} height="h-1.5" />
                    <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                      <span className="font-mono">Wk {a.week_start}</span>
                      <span className="uppercase font-medium">{a.allocation_type}</span>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {/* TAB 4: TIME */}
      {tab === 'time' && (
        <div className="space-y-4">
          {projectEntries.length > 0 && (
            <Card>
              <CardHeader className="pb-1"><CardTitle className="text-sm">Hours by Contributor</CardTitle></CardHeader>
              <CardContent className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={Array.from(
                      projectEntries.reduce((acc, e) => {
                        const u = data.members.find((m) => m.id === e.user_id)?.full_name.split(' ')[0] ?? 'User'
                        const cur = acc.get(u) ?? { name: u, logged: 0, approved: 0 }
                        cur.logged += e.duration_seconds / 3600
                        if (e.approval_status === 'approved') cur.approved += e.duration_seconds / 3600
                        acc.set(u, cur)
                        return acc
                      }, new Map<string, { name: string; logged: number; approved: number }>()).values()
                    ).map((r) => ({ ...r, logged: Number(r.logged.toFixed(1)), approved: Number(r.approved.toFixed(1)) }))}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" fontSize={11} />
                    <YAxis fontSize={11} unit="h" />
                    <Tooltip />
                    <Bar dataKey="logged" name="Logged" fill="#94a3b8" radius={[4, 4, 0, 0]} maxBarSize={38} />
                    <Bar dataKey="approved" name="Approved" fill="#10b981" radius={[4, 4, 0, 0]} maxBarSize={38} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Date</th>
                    <th className="px-3 py-2 font-medium">Person</th>
                    <th className="px-3 py-2 font-medium">Work Item</th>
                    <th className="px-3 py-2 font-medium">Duration</th>
                    <th className="px-3 py-2 font-medium">Approval</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {projectEntries.map((e) => {
                    const u = data.members.find((m) => m.id === e.user_id)
                    const task = data.work_items.find((w) => w.id === e.task_id)
                    return (
                      <tr key={e.id}>
                        <td className="px-4 py-2 font-mono whitespace-nowrap">{e.entry_date}</td>
                        <td className="px-3 py-2">{u ? <AvatarChip name={u.full_name} size="xs" /> : '—'}</td>
                        <td className="px-3 py-2">{task?.title ?? 'Project level'}</td>
                        <td className="px-3 py-2 font-mono font-semibold">{formatDuration(e.duration_seconds)}</td>
                        <td className="px-3 py-2 uppercase font-medium">{e.approval_status}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: BUDGET & FINANCIALS */}
      {tab === 'budget' && (
        !canFinance || !financials ? (
          <PermissionDeniedState
            title="Financial data restricted"
            description="Internal cost rates, bill rates, and project margins are restricted to Org Owners, Admins, Delivery Leads, and Finance Reviewers."
          />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <RadialGauge value={financials.burnRatePct} color={financials.burnRatePct > 85 ? '#dc2626' : '#2563eb'} centerLabel={`${financials.burnRatePct}%`} subLabel="burn" />
                  <div>
                    <div className="text-xs text-muted-foreground">Budget</div>
                    <div className="font-mono text-lg font-bold">{formatCurrency(financials.budgetAmount)}</div>
                    <div className="text-[11px] text-muted-foreground">{financials.billingModel.replace(/_/g, ' ')}</div>
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="flex items-center gap-3 p-4">
                  <RadialGauge value={Math.max(0, financials.forecastMarginPct)} color={financials.forecastMarginPct < 20 ? '#dc2626' : '#10b981'} centerLabel={`${financials.forecastMarginPct}%`} subLabel="margin" />
                  <div>
                    <div className="text-xs text-muted-foreground">Forecast Margin</div>
                    <div className="font-mono text-lg font-bold">{formatCurrency(financials.forecastMarginAmount)}</div>
                    <div className="text-[11px] text-muted-foreground">Approved cost: {formatCurrency(financials.actualApprovedCost)}</div>
                  </div>
                </CardContent>
              </Card>
              <Card className="sm:col-span-2">
                <CardHeader className="pb-1.5 pt-3 px-4"><CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Hours Funnel</CardTitle></CardHeader>
                <CardContent className="px-4 pb-3">
                  <HoursFunnelVisual
                    estimated={financials.estimatedHours}
                    logged={financials.loggedHours}
                    approved={financials.approvedHours}
                    billable={financials.billableApprovedHours}
                  />
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">Calculation Breakdown</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1 text-xs">
                <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
                  <li>{financials.derivationNotes.estimatedHoursFormula}</li>
                  <li>{financials.derivationNotes.loggedVsApprovedFormula}</li>
                  <li>{financials.derivationNotes.actualCostFormula}</li>
                  <li>{financials.derivationNotes.billableRevenueFormula}</li>
                  <li>{financials.derivationNotes.forecastMarginFormula}</li>
                </ul>
              </CardContent>
            </Card>
          </div>
        )
      )}

      {/* TAB 6: ACTIVITY, RISKS & STATUS UPDATES */}
      {tab === 'documents' && (
        <ProjectDocuments project={project} member={member} documents={data.documents} canEdit={role !== 'client_guest'} />
      )}

      {tab === 'activity' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Status Updates */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">Project Status Updates</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {canPublishClient && (
                <form onSubmit={handlePublishUpdate} className="space-y-2 rounded-md border bg-muted/30 p-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">Post Status Update</span>
                    <select value={suHealth} onChange={(e) => setSuHealth(e.target.value as ProjectHealth)} className="h-7 rounded border bg-background px-2 text-xs">
                      <option value="on_track">On Track</option>
                      <option value="at_risk">At Risk</option>
                      <option value="off_track">Off Track</option>
                    </select>
                  </div>
                  <Input value={suSummary} onChange={(e) => setSuSummary(e.target.value)} placeholder="Headline summary…" className="h-8 text-xs" required />
                  <Input value={suAccomp} onChange={(e) => setSuAccomp(e.target.value)} placeholder="Key accomplishments this period…" className="h-8 text-xs" />
                  <Input value={suNext} onChange={(e) => setSuNext(e.target.value)} placeholder="Next steps / decisions needed…" className="h-8 text-xs" />
                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-1.5 cursor-pointer">
                      <input type="checkbox" checked={suClientPub} onChange={(e) => setSuClientPub(e.target.checked)} />
                      <span>Publish explicitly to Client Portal</span>
                    </label>
                    <Button type="submit" size="sm" className="h-7 text-xs">Post Update</Button>
                  </div>
                </form>
              )}

              <div className="space-y-2.5">
                {projectUpdates.map((u) => {
                  const author = data.members.find((m) => m.id === u.author_id)
                  return (
                    <div key={u.id} className="rounded-md border p-3 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <HealthBadge health={u.health} />
                          <span className="font-medium">{author?.full_name ?? 'Lead'}</span>
                        </div>
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${u.published_to_client ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-600'}`}>
                          {u.published_to_client ? 'Published to Client' : 'Internal Only'}
                        </span>
                      </div>
                      <p className="font-medium text-foreground">{u.summary}</p>
                      {u.accomplishments && <p className="text-muted-foreground"><strong>Done:</strong> {u.accomplishments}</p>}
                      {u.next_steps && <p className="text-muted-foreground"><strong>Next:</strong> {u.next_steps}</p>}
                    </div>
                  )
                })}
              </div>
            </CardContent>
          </Card>

          {/* Risks & Issues Register */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-1.5">
                <ShieldAlert className="h-4 w-4 text-amber-600" /> Risk &amp; Issue Register
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {canEditProject && (
                <form onSubmit={handleAddRisk} className="space-y-2 rounded-md border bg-muted/30 p-3 text-xs">
                  <div className="flex gap-2">
                    <select value={riskType} onChange={(e) => setRiskType(e.target.value as 'risk' | 'issue')} className="h-8 rounded border bg-background px-2 text-xs">
                      <option value="risk">Risk</option>
                      <option value="issue">Issue</option>
                    </select>
                    <select value={riskSeverity} onChange={(e) => setRiskSeverity(e.target.value as Priority)} className="h-8 rounded border bg-background px-2 text-xs">
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                      <option value="critical">Critical</option>
                    </select>
                    <Input value={riskTitle} onChange={(e) => setRiskTitle(e.target.value)} placeholder="Risk or issue title…" className="h-8 flex-1 text-xs" required />
                  </div>
                  <div className="flex gap-2">
                    <Input value={riskMitigation} onChange={(e) => setRiskMitigation(e.target.value)} placeholder="Mitigation plan…" className="h-8 flex-1 text-xs" />
                    <Button type="submit" size="sm" className="h-8 text-xs">Log</Button>
                  </div>
                </form>
              )}

              <div className="space-y-2">
                {projectRisks.map((r) => (
                  <div key={r.id} className="rounded-md border p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase">{r.type}</span>
                        <PriorityBadge priority={r.severity} />
                        <span className="font-semibold">{r.title}</span>
                      </div>
                      {canEditProject ? (
                        <select
                          value={r.status}
                          onChange={(e) => {
                            workpulseEngine.updateRiskIssueStatus(member, r.id, e.target.value as typeof r.status)
                            toast.success('Updated risk register status.')
                          }}
                          className="h-6 rounded border bg-background px-1.5 text-[11px]"
                        >
                          <option value="open">Open</option>
                          <option value="mitigating">Mitigating</option>
                          <option value="resolved">Resolved</option>
                        </select>
                      ) : (
                        <span className="uppercase text-muted-foreground">{r.status}</span>
                      )}
                    </div>
                    <p className="text-muted-foreground">{r.mitigation_plan || r.description}</p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Work Item Detail Inspector Modal */}
      <Dialog open={Boolean(freshActiveWorkItem)} onOpenChange={(o) => !o && setActiveWorkItem(null)}>
        <DialogContent className="max-w-xl max-h-[85vh] overflow-y-auto">
          {freshActiveWorkItem && (
            <div className="space-y-4 text-xs">
              <DialogHeader>
                <DialogTitle className="text-base">{freshActiveWorkItem.title}</DialogTitle>
              </DialogHeader>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Status</Label>
                  <select
                    value={freshActiveWorkItem.status}
                    onChange={(e) => {
                      try {
                        workpulseEngine.updateWorkItem(member, freshActiveWorkItem.id, { status: e.target.value as TaskStatus }, freshActiveWorkItem.version)
                        toast.success('Status updated.')
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Update denied')
                      }
                    }}
                    className="h-8 w-full rounded border bg-background px-2 text-xs"
                  >
                    <option value="todo">To do</option>
                    <option value="in_progress">In progress</option>
                    <option value="blocked">Blocked</option>
                    <option value="in_review">In review</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Assignee</Label>
                  <select
                    disabled={!canEditAnyTask}
                    value={freshActiveWorkItem.assignee_id ?? ''}
                    onChange={(e) => {
                      try {
                        workpulseEngine.updateWorkItem(member, freshActiveWorkItem.id, { assignee_id: e.target.value || null }, freshActiveWorkItem.version)
                        toast.success('Assignee updated.')
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Update failed')
                      }
                    }}
                    className="h-8 w-full rounded border bg-background px-2 text-xs"
                  >
                    <option value="">Unassigned</option>
                    {deliveryMembers.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Estimate / Due</Label>
                  <div className="flex h-8 items-center rounded border bg-muted/40 px-2 font-mono">
                    {freshActiveWorkItem.estimated_hours}h · {freshActiveWorkItem.due_date ?? 'No date'}
                  </div>
                </div>
              </div>

              {freshActiveWorkItem.description && (
                <p className="rounded bg-muted/40 p-2.5 text-muted-foreground">{freshActiveWorkItem.description}</p>
              )}

              {/* Subtasks */}
              <div className="space-y-2">
                <div className="font-semibold">Subtasks</div>
                {freshActiveWorkItem.subtasks.map((st) => (
                  <label key={st.id} className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={st.completed}
                      onChange={(e) => {
                        const next = freshActiveWorkItem.subtasks.map((s) => s.id === st.id ? { ...s, completed: e.target.checked } : s)
                        try {
                          workpulseEngine.updateWorkItem(member, freshActiveWorkItem.id, { subtasks: next }, freshActiveWorkItem.version)
                        } catch (err) {
                          toast.error(err instanceof Error ? err.message : 'Update denied')
                        }
                      }}
                    />
                    <span className={st.completed ? 'line-through text-muted-foreground' : ''}>{st.title}</span>
                  </label>
                ))}
                <div className="flex gap-2">
                  <Input value={newSubtaskTitle} onChange={(e) => setNewSubtaskTitle(e.target.value)} placeholder="Add subtask…" className="h-7 text-xs" />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    onClick={() => {
                      if (!newSubtaskTitle.trim()) return
                      try {
                        workpulseEngine.updateWorkItem(
                          member,
                          freshActiveWorkItem.id,
                          { subtasks: [...freshActiveWorkItem.subtasks, { id: `st-${Date.now()}`, title: newSubtaskTitle.trim(), completed: false }] },
                          freshActiveWorkItem.version
                        )
                        setNewSubtaskTitle('')
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Update denied')
                      }
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>

              {/* Comments */}
              <div className="space-y-2 border-t pt-3">
                <div className="font-semibold">Comments (mention colleagues with @FirstName)</div>
                {freshActiveWorkItem.comments.map((c) => (
                  <div key={c.id} className="rounded border bg-muted/20 p-2">
                    <div className="font-medium">{c.author_name}</div>
                    <p className="text-muted-foreground">{c.body}</p>
                  </div>
                ))}
                <div className="flex gap-2">
                  <Input value={commentText} onChange={(e) => setCommentText(e.target.value)} placeholder="Write a comment…" className="h-8 text-xs" />
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 text-xs"
                    onClick={() => {
                      if (!commentText.trim()) return
                      try {
                        workpulseEngine.addWorkItemComment(member, freshActiveWorkItem.id, commentText)
                        setCommentText('')
                        toast.success('Comment posted.')
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Could not post comment')
                      }
                    }}
                  >
                    Post
                  </Button>
                </div>
              </div>

              {/* Activity History */}
              {freshActiveWorkItem.activity.length > 0 && (
                <div className="space-y-1 border-t pt-3">
                  <div className="font-semibold">Activity History</div>
                  {freshActiveWorkItem.activity.slice(0, 5).map((a) => (
                    <div key={a.id} className="text-[11px] text-muted-foreground">
                      <strong>{a.actor_name}</strong> · {a.action}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* New Work Item Modal */}
      <Dialog open={newTaskOpen} onOpenChange={setNewTaskOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add Work Item to {project.code}</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateTask} className="space-y-3 text-xs">
            <div className="space-y-1"><Label htmlFor="wi-title">Title</Label><Input id="wi-title" required value={tTitle} onChange={(e) => setTTitle(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="wi-desc">Description</Label><Input id="wi-desc" value={tDesc} onChange={(e) => setTDesc(e.target.value)} /></div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="wi-ass">Assignee</Label>
                <select id="wi-ass" value={tAssignee} onChange={(e) => setTAssignee(e.target.value)} className="h-9 w-full rounded border bg-background px-2 text-xs">
                  <option value="">Unassigned (Unstaffed queue)</option>
                  {deliveryMembers.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="wi-prio">Priority</Label>
                <select id="wi-prio" value={tPriority} onChange={(e) => setTPriority(e.target.value as Priority)} className="h-9 w-full rounded border bg-background px-2 text-xs">
                  <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1"><Label htmlFor="wi-est">Estimate (hours)</Label><Input id="wi-est" type="number" min={0} value={tEst} onChange={(e) => setTEst(e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor="wi-due">Due Date</Label><Input id="wi-due" type="date" value={tDue} onChange={(e) => setTDue(e.target.value)} /></div>
            </div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setNewTaskOpen(false)}>Cancel</Button><Button type="submit">Create Work Item</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      {/* New Milestone Modal */}
      <Dialog open={newMsOpen} onOpenChange={setNewMsOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add Project Milestone</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateMilestone} className="space-y-3 text-xs">
            <div className="space-y-1"><Label htmlFor="ms-title">Milestone Title</Label><Input id="ms-title" required value={msTitle} onChange={(e) => setMsTitle(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="ms-due">Target Date</Label><Input id="ms-due" type="date" required value={msDue || project.end_date} onChange={(e) => setMsDue(e.target.value)} /></div>
            <div className="space-y-1">
              <Label htmlFor="ms-dep">Depends On Milestone (optional)</Label>
              <select id="ms-dep" value={msDep} onChange={(e) => setMsDep(e.target.value)} className="h-9 w-full rounded border bg-background px-2 text-xs">
                <option value="">None</option>
                {projectMilestones.map((m) => <option key={m.id} value={m.id}>{m.title} ({m.due_date})</option>)}
              </select>
            </div>
            <div className="space-y-1"><Label htmlFor="ms-sum">Deliverable Summary</Label><Input id="ms-sum" value={msSummary} onChange={(e) => setMsSummary(e.target.value)} /></div>
            <label className="flex items-center gap-2"><input type="checkbox" checked={msPub} onChange={(e) => setMsPub(e.target.checked)} /><span>Publish to Client Portal</span></label>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setNewMsOpen(false)}>Cancel</Button><Button type="submit">Save Milestone</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
