import { Globe, Lock } from 'lucide-react'
import { ProjectDocuments } from '@/components/ProjectDocuments'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { EmptyState, HealthBadge, TaskStatusBadge } from '@/components/StatusPrimitives'
import { MilestoneStepper, RadialGauge } from '@/components/VisualPrimitives'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function ClientPortal() {
  const { member, role } = useAuth()
  const { data } = useWorkspaceData()
  if (!data || !member) return null

  const isGuest = role === 'client_guest'
  const visibleProjects = isGuest ? data.projects : data.projects.filter((p) => p.client_visible)
  const visibleProjectIds = new Set(visibleProjects.map((p) => p.id))
  const publishedMilestones = data.milestones.filter((m) => visibleProjectIds.has(m.project_id) && m.client_published)
  const publishedUpdates = data.status_updates.filter((u) => visibleProjectIds.has(u.project_id) && u.published_to_client)
  const publishedDeliverables = data.work_items.filter((w) => visibleProjectIds.has(w.project_id) && w.client_published)
  const approvedClientTime = data.time_entries.filter(
    (e) => visibleProjectIds.has(e.project_id) && e.approval_status === 'approved' && e.billable
  )

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Globe className="h-5 w-5 text-emerald-700" />
          <h1 className="text-xl font-bold tracking-tight">Client Delivery Portal</h1>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-900">
          <Lock className="h-3.5 w-3.5" /> {isGuest ? 'Published View Only' : 'Client Preview'}
        </span>
      </div>

      {visibleProjects.length === 0 ? (
        <EmptyState
          title="No published client projects yet"
          description="Published milestones and deliverables will appear here."
        />
      ) : (
        <div className="space-y-5">
          {visibleProjects.map((proj) => {
            const pMilestones = publishedMilestones.filter((m) => m.project_id === proj.id)
            const pUpdates = publishedUpdates.filter((u) => u.project_id === proj.id)
            const pDeliverables = publishedDeliverables.filter((w) => w.project_id === proj.id)
            const approvedHrs = approvedClientTime
              .filter((e) => e.project_id === proj.id)
              .reduce((s, e) => s + e.duration_seconds / 3600, 0)
            const doneMs = pMilestones.filter((m) => m.status === 'completed').length
            const msPct = pMilestones.length > 0 ? Math.round((doneMs / pMilestones.length) * 100) : 0

            return (
              <Card key={proj.id} className="overflow-hidden">
                <CardHeader className="border-b bg-slate-50/70 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <RadialGauge value={msPct} size={58} color="#10b981" centerLabel={`${msPct}%`} subLabel="miles." />
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">{proj.code}</span>
                          <CardTitle className="text-base">{proj.name}</CardTitle>
                          <HealthBadge health={proj.health} />
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                          Target: {proj.end_date} · Approved Billable: <strong className="text-foreground">{approvedHrs.toFixed(1)}h</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5 p-4 text-xs">
                  {/* Visual Milestone Roadmap Stepper */}
                  <div className="rounded-lg border bg-background p-3.5">
                    <div className="mb-3 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                      Milestone Roadmap ({pMilestones.length})
                    </div>
                    <MilestoneStepper milestones={pMilestones} />
                  </div>

                  <div className="grid gap-4 lg:grid-cols-2">
                    {/* Published Status Updates */}
                    <div className="space-y-2">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Latest Updates ({pUpdates.length})
                      </h3>
                      {pUpdates.length === 0 ? (
                        <p className="text-muted-foreground">No updates published yet.</p>
                      ) : (
                        pUpdates.map((u) => (
                          <div key={u.id} className="rounded-lg border p-3 space-y-1">
                            <div className="flex items-center justify-between">
                              <HealthBadge health={u.health} />
                              <span className="font-mono text-[10px] text-muted-foreground whitespace-nowrap">{u.created_at.slice(0, 10)}</span>
                            </div>
                            <p className="font-medium">{u.summary}</p>
                            {u.next_steps && <p className="text-muted-foreground">Next: {u.next_steps}</p>}
                          </div>
                        ))
                      )}
                    </div>

                    {/* Published Deliverables */}
                    <div className="space-y-2">
                      <h3 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        Deliverables ({pDeliverables.length})
                      </h3>
                      {pDeliverables.length === 0 ? (
                        <p className="text-muted-foreground">No deliverables published yet.</p>
                      ) : (
                        pDeliverables.map((w) => (
                          <div key={w.id} className="flex items-center justify-between gap-2 rounded-lg border p-3">
                            <div>
                              <div className="font-medium">{w.title}</div>
                              <div className="font-mono text-[10px] text-muted-foreground">Due {w.due_date ?? 'TBD'}</div>
                            </div>
                            <TaskStatusBadge status={w.status} />
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
      {data.documents.length > 0 && member && (
        <div className="grid gap-3 lg:grid-cols-2">
          {data.projects.filter((p) => data.documents.some((d) => d.project_id === p.id)).map((p) => (
            <ProjectDocuments key={p.id} project={p} member={member} documents={data.documents} canEdit={false} />
          ))}
        </div>
      )}
    </div>
  )
}
