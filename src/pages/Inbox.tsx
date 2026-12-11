import { Link } from 'react-router-dom'
import { AlertOctagon, ArrowRight, Bell, CalendarRange, CheckCheck, CheckCircle2, ClipboardList, Mail, MessageSquare } from 'lucide-react'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { EmptyState } from '@/components/StatusPrimitives'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import type { NotificationItem } from '@/types'

const CATEGORY_STYLE: Record<NotificationItem['category'], { icon: typeof Bell; cls: string }> = {
  assignment: { icon: ClipboardList, cls: 'bg-blue-100 text-blue-700' },
  blocker: { icon: AlertOctagon, cls: 'bg-red-100 text-red-700' },
  approval: { icon: CheckCircle2, cls: 'bg-emerald-100 text-emerald-700' },
  mention: { icon: MessageSquare, cls: 'bg-sky-100 text-sky-700' },
  schedule_change: { icon: CalendarRange, cls: 'bg-violet-100 text-violet-700' },
  invite: { icon: Mail, cls: 'bg-amber-100 text-amber-800' },
}

export default function Inbox() {
  const { member } = useAuth()
  const { data } = useWorkspaceData()
  if (!data || !member) return null

  const items = data.notifications
  const unread = items.filter((n) => !n.read).length

  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Bell className="h-5 w-5 text-blue-600" />
          <h1 className="text-xl font-bold tracking-tight">Inbox</h1>
          {unread > 0 && (
            <span className="rounded-full bg-blue-600 px-2 py-0.5 font-mono text-xs font-bold text-white">{unread} new</span>
          )}
        </div>
        {unread > 0 && (
          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => workpulseEngine.markAllNotificationsRead(member)}>
            <CheckCheck className="h-3.5 w-3.5" /> Mark all read
          </Button>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState title="All caught up" description="New assignments, blockers, approvals, and schedule updates appear here." />
      ) : (
        <div className="space-y-2">
          {items.map((n) => {
            const st = CATEGORY_STYLE[n.category]
            const Icon = st.icon
            return (
              <Card key={n.id} className={n.read ? 'opacity-70' : 'border-blue-300 shadow-sm'}>
                <CardContent className="flex items-center justify-between gap-3 p-3 text-xs">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${st.cls}`}>
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-1.5">
                        {!n.read && <span className="h-2 w-2 rounded-full bg-blue-600 shrink-0" />}
                        <span className="font-bold text-foreground truncate">{n.title}</span>
                      </div>
                      <p className="text-muted-foreground line-clamp-1">{n.body}</p>
                      <div className="font-mono text-[10px] text-muted-foreground">{n.created_at.slice(0, 16).replace('T', ' ')}</div>
                    </div>
                  </div>
                  <Button asChild size="sm" variant="outline" className="h-8 shrink-0 gap-1 text-xs" onClick={() => workpulseEngine.markNotificationRead(member, n.id)}>
                    <Link to={n.link_to}>Open <ArrowRight className="h-3.5 w-3.5" /></Link>
                  </Button>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
