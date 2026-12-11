import { useEffect } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/context/AuthContext'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { activeBackendMode, getSupabaseClient } from '@/lib/supabase'

export function useWorkspaceData() {
  const { member } = useAuth()
  const qc = useQueryClient()

  useEffect(() => {
    const unsub = workpulseEngine.subscribe(() => {
      qc.invalidateQueries({ queryKey: ['workspace-data'] })
    })

    let channelCleanup: (() => void) | undefined
    if (activeBackendMode === 'supabase' && member) {
      const sb = getSupabaseClient()
      if (sb) {
        const channel = sb
          .channel(`org-${member.org_id}-live`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks' }, () => qc.invalidateQueries({ queryKey: ['workspace-data'] }))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'time_entries' }, () => qc.invalidateQueries({ queryKey: ['workspace-data'] }))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'timesheets' }, () => qc.invalidateQueries({ queryKey: ['workspace-data'] }))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'capacity_allocations' }, () => qc.invalidateQueries({ queryKey: ['workspace-data'] }))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'projects' }, () => qc.invalidateQueries({ queryKey: ['workspace-data'] }))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => qc.invalidateQueries({ queryKey: ['workspace-data'] }))
          .subscribe()
        channelCleanup = () => {
          sb.removeChannel(channel)
        }
      }
    }

    return () => {
      unsub()
      channelCleanup?.()
    }
  }, [member, qc])

  return useQuery({
    queryKey: ['workspace-data', member?.id, member?.org_id, member?.role],
    enabled: Boolean(member),
    queryFn: () => workpulseEngine.getWorkspaceData(member!),
    staleTime: 0,
  })
}
