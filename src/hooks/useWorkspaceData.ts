import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/context/AuthContext'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { useActiveWorkspace } from './useActiveWorkspace'

export function useWorkspaceData() {
  const { member } = useAuth()
  const qc = useQueryClient()

  useEffect(() => {
    const unsub = workpulseEngine.subscribe(() => {
      qc.invalidateQueries({ queryKey: ['workspace-data'] })
    })

    // Supabase changes (including other devices and users) arrive through cloudSync, which reloads the engine.
    return () => {
      unsub()
    }
  }, [member, qc])

  const workspaceId = useActiveWorkspace()

  return useQuery({
    queryKey: ['workspace-data', member?.id, member?.org_id, member?.role, workspaceId],
    enabled: Boolean(member),
    queryFn: () => scopeToWorkspace(workpulseEngine.getWorkspaceData(member!), workspaceId),
    staleTime: 0,
  })
}

type WorkspaceData = ReturnType<typeof workpulseEngine.getWorkspaceData>

/** Narrow planning data to one workspace; time, people and finance records stay organization-wide. */
function scopeToWorkspace(data: WorkspaceData, workspaceId: string): WorkspaceData {
  if (workspaceId === 'all' || !data.workspaces.some((w) => w.id === workspaceId)) return data
  const projects = data.projects.filter((p) => p.workspace_id === workspaceId)
  const ids = new Set(projects.map((p) => p.id))
  return {
    ...data,
    projects,
    milestones: data.milestones.filter((m) => ids.has(m.project_id)),
    work_items: data.work_items.filter((w) => ids.has(w.project_id)),
    phases: data.phases.filter((p) => ids.has(p.project_id)),
    risks_issues: data.risks_issues.filter((r) => ids.has(r.project_id)),
    allocations: data.allocations.filter((a) => ids.has(a.project_id)),
    intake_requests: data.intake_requests.filter((r) => !('workspace_id' in r) || (r as { workspace_id?: string }).workspace_id === workspaceId),
  }
}
