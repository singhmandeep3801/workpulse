import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bookmark, Calendar, Columns3, LayoutGrid, List, Search, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { hasPermission } from '@/lib/domain/permissions'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { parseIsoDate } from '@/lib/domain/capacity'
import { BillingModelBadge, EmptyState, formatCurrency, HealthBadge } from '@/components/StatusPrimitives'
import { AvatarChip, HorizontalMeter, RadialGauge } from '@/components/VisualPrimitives'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import type { ProjectHealth, ProjectStatus } from '@/types'

const STATUS_COLUMNS: { status: ProjectStatus; label: string }[] = [
  { status: 'planning', label: 'Planning' },
  { status: 'active', label: 'Active' },
  { status: 'on_hold', label: 'On Hold' },
  { status: 'completed', label: 'Completed' },
]

export default function Projects() {
  const { member, role } = useAuth()
  const { data } = useWorkspaceData()
  const [view, setView] = useState<'cards' | 'board' | 'timeline' | 'list'>('cards')
  const [query, setQuery] = useState('')
  const [clientFilter, setClientFilter] = useState('all')
  const [healthFilter, setHealthFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [saveViewName, setSaveViewName] = useState('')

  const projects = data?.projects ?? []
  const canFinance = hasPermission(role, 'finance.view')
  const canEdit = hasPermission(role, 'project.edit')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return projects.filter((p) => {
      if (clientFilter !== 'all' && p.client_id !== clientFilter) return false
      if (healthFilter !== 'all' && p.health !== healthFilter) return false
      if (statusFilter !== 'all' && p.status !== statusFilter) return false
      if (q && !p.name.toLowerCase().includes(q) && !p.code.toLowerCase().includes(q)) return false
      return true
    })
  }, [projects, query, clientFilter, healthFilter, statusFilter])

  const timelineBounds = useMemo(() => {
    if (filtered.length === 0) return { minMs: Date.now(), spanMs: 1 }
    const starts = filtered.map((p) => parseIsoDate(p.start_date).getTime())
    const ends = filtered.map((p) => Math.max(parseIsoDate(p.end_date).getTime(), parseIsoDate(p.baseline_end_date).getTime()))
    const minMs = Math.min(...starts)
    const maxMs = Math.max(...ends)
    return { minMs, spanMs: Math.max(1000 * 60 * 60 * 24 * 14, maxMs - minMs) }
  }, [filtered])

  if (!data || !member) return null

  const savedViews = data.saved_views.filter((v) => v.scope === 'projects')
  const onTrack = filtered.filter((p) => p.health === 'on_track').length
  const atRisk = filtered.filter((p) => p.health === 'at_risk' || p.health === 'off_track').length
  const totalBudget = filtered.reduce((s, p) => s + p.budget_amount, 0)

  const handleSaveView = () => {
    if (!saveViewName.trim()) return
    try {
      workpulseEngine.saveView(member, {
        scope: 'projects',
        name: saveViewName,
        filters: { client: clientFilter, health: healthFilter, status: statusFilter, query },
      })
      toast.success(`Saved "${saveViewName}".`)
      setSaveViewName('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save view')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h1 className="text-xl font-bold tracking-tight">Projects</h1>
          <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs font-semibold text-muted-foreground">
            {filtered.length}
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
            {onTrack} healthy
          </span>
          {atRisk > 0 && (
            <span className="hidden sm:inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900 border border-amber-200">
              {atRisk} at risk
            </span>
          )}
          {canFinance && (
            <span className="hidden md:inline font-mono text-xs font-semibold text-muted-foreground">
              · {formatCurrency(totalBudget)}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 rounded-lg border bg-card p-1" role="group" aria-label="Project view mode">
          {([
            ['cards', 'Cards', LayoutGrid],
            ['board', 'Board', Columns3],
            ['timeline', 'Timeline', Calendar],
            ['list', 'List', List],
          ] as const).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setView(key)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
                view === key ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted-foreground hover:bg-muted'
              }`}
            >
              <Icon className="h-3.5 w-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Filters */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-2.5">
        <div className="relative min-w-[180px] flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter projects…" className="h-8 pl-8 text-xs" />
        </div>

        <select aria-label="Filter by client" value={clientFilter} onChange={(e) => setClientFilter(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-xs">
          <option value="all">All Clients</option>
          {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>

        <select aria-label="Filter by health" value={healthFilter} onChange={(e) => setHealthFilter(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-xs">
          <option value="all">All Health</option>
          <option value="on_track">On Track</option>
          <option value="at_risk">At Risk</option>
          <option value="off_track">Off Track</option>
          <option value="completed">Completed</option>
        </select>

        <select aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-8 rounded-md border bg-background px-2 text-xs">
          <option value="all">All Status</option>
          <option value="planning">Planning</option>
          <option value="active">Active</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
        </select>

        <div className="flex items-center gap-1 border-l pl-2">
          <Input value={saveViewName} onChange={(e) => setSaveViewName(e.target.value)} placeholder="Save filter…" className="h-8 w-28 text-xs" />
          <Button type="button" size="sm" variant="outline" className="h-8 px-2" onClick={handleSaveView} aria-label="Save current filter view">
            <Bookmark className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {savedViews.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {savedViews.map((sv) => (
            <span key={sv.id} className="inline-flex items-center gap-1 rounded-full border bg-card px-2.5 py-0.5">
              <button
                type="button"
                className="font-medium text-blue-700 hover:underline"
                onClick={() => {
                  setClientFilter(sv.filters.client ?? 'all')
                  setHealthFilter(sv.filters.health ?? 'all')
                  setStatusFilter(sv.filters.status ?? 'all')
                  setQuery(sv.filters.query ?? '')
                }}
              >
                {sv.name}
              </button>
              <button type="button" aria-label={`Delete saved view ${sv.name}`} onClick={() => workpulseEngine.deleteSavedView(member, sv.id)} className="text-muted-foreground hover:text-destructive">
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <EmptyState
          title="No matching projects"
          description="Clear filters or convert an intake request."
          action={<Button size="sm" variant="outline" onClick={() => { setQuery(''); setClientFilter('all'); setHealthFilter('all'); setStatusFilter('all') }}>Reset</Button>}
        />
      ) : view === 'cards' ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((p) => {
            const client = data.clients.find((c) => c.id === p.client_id)
            const pm = data.members.find((m) => m.id === p.manager_id)
            const tasks = data.work_items.filter((w) => w.project_id === p.id)
            const done = tasks.filter((w) => w.status === 'completed').length
            const pct = tasks.length > 0 ? Math.round((done / tasks.length) * 100) : 0
            const msCount = data.milestones.filter((m) => m.project_id === p.id).length
            const slipped = p.end_date > p.baseline_end_date

            return (
              <Link
                key={p.id}
                to={`/projects/${p.id}`}
                className="group min-w-0 rounded-xl border bg-card p-4 shadow-sm transition hover:border-blue-400 hover:shadow-md space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <RadialGauge
                      value={pct}
                      size={56}
                      color={p.health === 'at_risk' ? '#f59e0b' : p.health === 'off_track' ? '#dc2626' : '#2563eb'}
                      centerLabel={`${pct}%`}
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">{p.code}</span>
                        <span className="truncate text-[11px] text-muted-foreground">{client?.name ?? 'Internal'}</span>
                      </div>
                      <h2 className="mt-0.5 truncate text-sm font-bold text-foreground group-hover:text-blue-700">{p.name}</h2>
                    </div>
                  </div>
                  <HealthBadge health={p.health} />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span>{done}/{tasks.length} tasks · {msCount} milestones</span>
                    <span className={`font-mono ${slipped ? 'text-amber-700 font-semibold' : ''}`}>
                      Due {p.end_date}
                    </span>
                  </div>
                  <HorizontalMeter value={done} max={Math.max(1, tasks.length)} tone={p.health === 'at_risk' ? 'amber' : 'blue'} />
                </div>

                <div className="flex items-center justify-between border-t pt-2.5">
                  {pm ? <AvatarChip name={pm.full_name} size="xs" /> : <span className="text-[11px] text-muted-foreground">No PM</span>}
                  <div className="flex items-center gap-1.5">
                    <BillingModelBadge model={p.billing_model} />
                    {canFinance && <span className="font-mono text-xs font-bold">{formatCurrency(p.budget_amount)}</span>}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>
      ) : view === 'list' ? (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Project</th>
                  <th className="px-3 py-2.5 font-medium">Client</th>
                  <th className="px-3 py-2.5 font-medium">Health</th>
                  <th className="px-3 py-2.5 font-medium">Model</th>
                  <th className="px-3 py-2.5 font-medium">Schedule</th>
                  {canFinance && <th className="px-4 py-2.5 text-right font-medium">Budget</th>}
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((p) => {
                  const client = data.clients.find((c) => c.id === p.client_id)
                  const projTasks = data.work_items.filter((w) => w.project_id === p.id)
                  const doneTasks = projTasks.filter((w) => w.status === 'completed').length
                  return (
                    <tr key={p.id} className="hover:bg-muted/30">
                      <td className="px-4 py-2.5">
                        <Link to={`/projects/${p.id}`} className="font-semibold text-blue-700 hover:underline">
                          {p.code} · {p.name}
                        </Link>
                        <div className="mt-1 flex items-center gap-2 max-w-[200px]">
                          <HorizontalMeter value={doneTasks} max={Math.max(1, projTasks.length)} tone={p.health === 'at_risk' ? 'amber' : 'blue'} height="h-1.5" />
                          <span className="font-mono text-[10px] text-muted-foreground">{doneTasks}/{projTasks.length}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">{client?.name ?? '—'}</td>
                      <td className="px-3 py-2.5"><HealthBadge health={p.health} /></td>
                      <td className="px-3 py-2.5"><BillingModelBadge model={p.billing_model} /></td>
                      <td className="px-3 py-2.5 font-mono whitespace-nowrap">{p.start_date} → {p.end_date}</td>
                      {canFinance && <td className="px-4 py-2.5 text-right font-mono font-semibold">{formatCurrency(p.budget_amount)}</td>}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </CardContent>
        </Card>
      ) : view === 'board' ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {STATUS_COLUMNS.map((col) => {
            const colProjects = filtered.filter((p) => p.status === col.status)
            return (
              <div key={col.status} className="rounded-xl border bg-muted/40 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{col.label}</h2>
                  <span className="rounded-full bg-card px-2 py-0.5 font-mono text-[11px] font-bold">{colProjects.length}</span>
                </div>
                {colProjects.map((p) => {
                  const client = data.clients.find((c) => c.id === p.client_id)
                  const tasks = data.work_items.filter((w) => w.project_id === p.id)
                  const done = tasks.filter((w) => w.status === 'completed').length
                  return (
                    <Card key={p.id} className="shadow-sm">
                      <CardContent className="space-y-2.5 p-3 text-xs">
                        <Link to={`/projects/${p.id}`} className="block font-bold text-blue-700 hover:underline">
                          {p.code} · {p.name}
                        </Link>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] text-muted-foreground">{client?.name}</span>
                          <HealthBadge health={p.health} />
                        </div>
                        <HorizontalMeter value={done} max={Math.max(1, tasks.length)} height="h-1.5" />
                        <div className="flex items-center justify-between border-t pt-2 text-[11px]">
                          <span className="font-mono text-muted-foreground">{p.end_date}</span>
                          {canEdit && (
                            <select
                              aria-label={`Move ${p.name} status`}
                              value={p.status}
                              onChange={(e) => {
                                try {
                                  workpulseEngine.updateProject(member, p.id, { status: e.target.value as ProjectStatus }, p.version)
                                  toast.success(`Moved ${p.code}`)
                                } catch (err) {
                                  toast.error(err instanceof Error ? err.message : 'Update failed')
                                }
                              }}
                              className="h-6 rounded border bg-background px-1 text-[11px]"
                            >
                              {STATUS_COLUMNS.map((c) => <option key={c.status} value={c.status}>{c.label}</option>)}
                            </select>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )
          })}
        </div>
      ) : (
        <Card>
          <CardContent className="space-y-3 p-4 overflow-x-auto">
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded bg-blue-600" /> Current Schedule</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded border border-dashed border-slate-400 bg-slate-200/60" /> Baseline</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rotate-45 bg-slate-900" /> Milestone</span>
            </div>
            <div className="min-w-[640px] space-y-2.5">
              {filtered.map((p) => {
                const startPct = ((parseIsoDate(p.start_date).getTime() - timelineBounds.minMs) / timelineBounds.spanMs) * 100
                const endPct = ((parseIsoDate(p.end_date).getTime() - timelineBounds.minMs) / timelineBounds.spanMs) * 100
                const baseEndPct = ((parseIsoDate(p.baseline_end_date).getTime() - timelineBounds.minMs) / timelineBounds.spanMs) * 100
                const widthPct = Math.max(4, endPct - startPct)
                const baseWidthPct = Math.max(4, baseEndPct - startPct)
                const projMilestones = data.milestones.filter((m) => m.project_id === p.id)
                const barColor: Record<ProjectHealth, string> = {
                  on_track: 'bg-blue-600',
                  at_risk: 'bg-amber-500',
                  off_track: 'bg-red-600',
                  completed: 'bg-emerald-600',
                  paused: 'bg-slate-400',
                }

                return (
                  <div key={p.id} className="grid grid-cols-12 items-center gap-3 border-b pb-2.5 text-xs">
                    <div className="col-span-4 min-w-0">
                      <Link to={`/projects/${p.id}`} className="block truncate font-semibold text-blue-700 hover:underline">
                        {p.code} · {p.name}
                      </Link>
                      <div className="font-mono text-[10px] text-muted-foreground">{p.start_date} → {p.end_date}</div>
                    </div>
                    <div className="col-span-8 relative h-9 rounded-lg bg-slate-100/80">
                      <div
                        className="absolute top-1.5 h-6 rounded border border-dashed border-slate-400 bg-slate-200/50"
                        style={{ left: `${Math.max(0, startPct)}%`, width: `${Math.min(100 - startPct, baseWidthPct)}%` }}
                      />
                      <div
                        className={`absolute top-2.5 h-4 rounded-full ${barColor[p.health]} shadow-sm`}
                        style={{ left: `${Math.max(0, startPct)}%`, width: `${Math.min(100 - startPct, widthPct)}%` }}
                      />
                      {projMilestones.map((m) => {
                        const mPct = Math.min(98, Math.max(2, ((parseIsoDate(m.due_date).getTime() - timelineBounds.minMs) / timelineBounds.spanMs) * 100))
                        return (
                          <div
                            key={m.id}
                            title={`${m.title} (${m.due_date})`}
                            className={`absolute top-2.5 h-3.5 w-3.5 -translate-x-1/2 rotate-45 border-2 border-white shadow ${
                              m.status === 'completed' ? 'bg-emerald-600' : m.status === 'at_risk' ? 'bg-red-600' : 'bg-slate-900'
                            }`}
                            style={{ left: `${mPct}%` }}
                          />
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
