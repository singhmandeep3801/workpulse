import { useState, type FormEvent } from 'react'
import { CalendarOff, LogOut } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { ROLE_LABELS } from '@/lib/domain/permissions'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { getAvatarColor, getInitials, RadialGauge } from '@/components/VisualPrimitives'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function Profile() {
  const { member, organization, signOut, refreshSession } = useAuth()
  const { data } = useWorkspaceData()
  const [name, setName] = useState(member?.full_name ?? '')
  const [jobTitle, setJobTitle] = useState(member?.job_title ?? '')
  const [timezone, setTimezone] = useState(member?.timezone ?? 'America/New_York')

  const [ptoStart, setPtoStart] = useState('')
  const [ptoEnd, setPtoEnd] = useState('')
  const [ptoNotes, setPtoNotes] = useState('')

  if (!member || !organization || !data) return null

  const team = data.teams.find((t) => t.id === member.team_id)
  const myTimeOff = data.time_off.filter((t) => t.user_id === member.id)

  const handleSave = (e: FormEvent) => {
    e.preventDefault()
    try {
      workpulseEngine.updateOwnProfile(member, { full_name: name, job_title: jobTitle, timezone })
      refreshSession()
      toast.success('Profile updated.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Update failed')
    }
  }

  const handleAddPto = (e: FormEvent) => {
    e.preventDefault()
    try {
      workpulseEngine.addTimeOff(member, {
        user_id: member.id,
        type: 'pto',
        start_date: ptoStart,
        end_date: ptoEnd || ptoStart,
        hours_per_day: 8,
        notes: ptoNotes,
      })
      toast.success('Time off added to Capacity Planner.')
      setPtoStart('')
      setPtoEnd('')
      setPtoNotes('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to record time off')
    }
  }

  return (
    <div className="max-w-4xl space-y-4">
      {/* Visual Profile Hero */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
          <div className="flex items-center gap-4">
            <div className={`flex h-14 w-14 items-center justify-center rounded-2xl text-lg font-bold shadow-sm ${getAvatarColor(member.full_name)}`}>
              {getInitials(member.full_name)}
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight">{member.full_name}</h1>
              <div className="text-xs text-muted-foreground">{member.job_title} · {member.email}</div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800 border border-blue-200">{ROLE_LABELS[member.role]}</span>
                <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium">{organization.name}</span>
                {team && <span className="rounded-full bg-muted px-2.5 py-0.5 text-[11px] font-medium">{team.name}</span>}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4">
            {member.role !== 'client_guest' && (
              <RadialGauge value={member.weekly_capacity_hours} max={40} size={62} color="#2563eb" centerLabel={`${member.weekly_capacity_hours}h`} subLabel="/wk" />
            )}
            <Button variant="outline" size="sm" className="gap-1.5 text-xs" onClick={() => signOut()}>
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm">Edit Details</CardTitle></CardHeader>
          <CardContent className="text-xs">
            <form onSubmit={handleSave} className="space-y-3">
              <div className="space-y-1"><Label htmlFor="prof-name">Full Name</Label><Input id="prof-name" value={name} onChange={(e) => setName(e.target.value)} required /></div>
              <div className="space-y-1"><Label htmlFor="prof-title">Job Title</Label><Input id="prof-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor="prof-tz">Time Zone</Label><Input id="prof-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} /></div>
              <Button type="submit" size="sm">Save</Button>
            </form>
          </CardContent>
        </Card>

        {member.role !== 'client_guest' && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-1.5 text-sm"><CalendarOff className="h-4 w-4 text-amber-600" /> Planned Time Off</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <form onSubmit={handleAddPto} className="space-y-2 rounded-lg border bg-muted/30 p-3">
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1"><Label htmlFor="pto-s">Start</Label><Input id="pto-s" type="date" required value={ptoStart} onChange={(e) => setPtoStart(e.target.value)} className="h-8 text-xs" /></div>
                  <div className="space-y-1"><Label htmlFor="pto-e">End</Label><Input id="pto-e" type="date" value={ptoEnd} onChange={(e) => setPtoEnd(e.target.value)} className="h-8 text-xs" /></div>
                </div>
                <Input value={ptoNotes} onChange={(e) => setPtoNotes(e.target.value)} placeholder="Notes (optional)" className="h-8 text-xs" />
                <Button type="submit" size="sm" className="h-8 text-xs">Add Time Off</Button>
              </form>
              <div className="space-y-1.5">
                {myTimeOff.length === 0 ? (
                  <p className="text-muted-foreground">No upcoming time off.</p>
                ) : (
                  myTimeOff.map((p) => (
                    <div key={p.id} className="flex items-center justify-between rounded-lg border bg-amber-50/40 px-3 py-2">
                      <span className="font-medium">{p.notes || p.type.toUpperCase()}</span>
                      <span className="font-mono text-[11px] text-amber-900">{p.start_date} → {p.end_date}</span>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  )
}
