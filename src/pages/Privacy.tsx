import { CameraOff, EyeOff, KeyboardOff, Lock, ShieldCheck, UserCheck } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const NO_SURVEILLANCE = [
  { icon: CameraOff, title: 'No Screenshots', detail: 'Zero screen capture' },
  { icon: KeyboardOff, title: 'No Keystrokes', detail: 'Zero input logging' },
  { icon: EyeOff, title: 'No Webcam / Gaze', detail: 'Zero camera tracking' },
  { icon: UserCheck, title: 'No Spy Scores', detail: 'Hours ≠ productivity score' },
]

const VISIBILITY_CARDS = [
  { area: 'Timers & Time', who: 'You · Reviewer · Approved billable only to Client' },
  { area: 'Tasks & Milestones', who: 'Your Org · Published deliverables only to Client' },
  { area: 'Capacity Grid', who: 'Internal Org only (never Clients)' },
  { area: 'Cost & Bill Rates', who: 'Owner · Admin · Delivery Lead · Finance only' },
]

export default function Privacy() {
  return (
    <div className="max-w-4xl space-y-5">
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-6 w-6 text-emerald-700" />
        <h1 className="text-xl font-bold tracking-tight">Privacy &amp; Ethical Operations</h1>
      </div>

      {/* Visual 4-Icon Zero-Surveillance Guarantee */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {NO_SURVEILLANCE.map((item) => {
          const Icon = item.icon
          return (
            <div key={item.title} className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
                <Icon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-emerald-950">{item.title}</div>
                <div className="text-[11px] text-emerald-800">{item.detail}</div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Visual Role Access Matrix */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-1.5 text-sm">
            <Lock className="h-4 w-4 text-blue-600" /> Who Sees What (Tenant &amp; RLS Enforced)
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2.5 sm:grid-cols-2">
          {VISIBILITY_CARDS.map((v) => (
            <div key={v.area} className="rounded-lg border bg-background p-3">
              <div className="text-xs font-bold text-foreground">{v.area}</div>
              <div className="mt-0.5 text-xs text-muted-foreground">{v.who}</div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
