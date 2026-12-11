import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from '@/context/AuthContext'
import { hasPermission, type Permission, ROLE_LABELS } from '@/lib/domain/permissions'
import { PermissionDeniedState } from './StatusPrimitives'

export default function ProtectedRoute({ requiredPermission }: { requiredPermission?: Permission }) {
  const { member, role, loading } = useAuth()
  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-background">
        <div className="text-sm text-muted-foreground">Loading WorkPulse session…</div>
      </div>
    )
  }
  if (!member) return <Navigate to="/login" replace />
  if (requiredPermission && !hasPermission(role, requiredPermission)) {
    return (
      <PermissionDeniedState
        title="Permission denied"
        description={`Your current role (${role ? ROLE_LABELS[role] : 'Unknown'}) does not have access to this workspace area. Contact an organization administrator if you need elevated permissions.`}
      />
    )
  }
  return <Outlet />
}
