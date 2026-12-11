import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Circle, Rocket, X } from 'lucide-react'
import type { MemberProfile } from '@/types'
import type { workpulseEngine } from '@/lib/backend/workpulseStore'
import { MiniBar } from '@/components/command/primitives'

type Data = ReturnType<typeof workpulseEngine.getWorkspaceData>
const KEY = (orgId: string) => `workpulse_onboarding_dismissed_${orgId}`

/** First-run guide for owners and admins, driven by real data: each step completes when the thing exists. */
export function OnboardingChecklist({ data, member }: { data: Data; member: MemberProfile }) {
  const [dismissed, setDismissed] = useState(() => localStorage.getItem(KEY(member.org_id)) === '1')
  if (dismissed || !['org_owner', 'admin'].includes(member.role)) return null
  const steps = [
    { label: 'Set working days, currency and time zone', done: data.organization.version > 1, to: '/settings' },
    { label: 'Invite your team', done: data.members.filter((m) => m.role !== 'client_guest').length > 1 || data.invitations.length > 0, to: '/admin' },
    { label: 'Add a client', done: data.clients.length > 0, to: '/portfolio' },
    { label: 'Capture or convert a request into a project', done: data.projects.length > 0, to: '/intake' },
    { label: 'Book capacity for the team', done: data.allocations.length > 0, to: '/capacity' },
    { label: 'Log the first hour of time', done: data.time_entries.length > 0, to: '/my-work' },
    { label: 'Connect a calendar or accounting tool', done: data.integrations.length > 0, to: '/integrations' },
  ]
  const done = steps.filter((s) => s.done).length
  if (done === steps.length) return null
  return (
    <section className="glass rounded-2xl p-4" aria-label="Getting started">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white"><Rocket className="h-4 w-4" /></span>
          <div>
            <h2 className="text-sm font-semibold">Set up {data.organization.name}</h2>
            <p className="text-xs text-muted-foreground">{done} of {steps.length} steps complete</p>
          </div>
        </div>
        <button type="button" className="rounded p-1 text-muted-foreground hover:text-foreground" aria-label="Dismiss getting started" onClick={() => { localStorage.setItem(KEY(member.org_id), '1'); setDismissed(true) }}><X className="h-4 w-4" /></button>
      </div>
      <div className="my-3"><MiniBar value={(done / steps.length) * 100} /></div>
      <ul className="grid gap-1 sm:grid-cols-2 xl:grid-cols-4">
        {steps.map((s) => (
          <li key={s.label}>
            <Link to={s.to} className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-muted">
              {s.done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" /> : <Circle className="h-4 w-4 shrink-0 text-muted-foreground" />}
              <span className={s.done ? 'text-muted-foreground line-through' : ''}>{s.label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
