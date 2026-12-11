import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Check, CreditCard, FlaskConical, Info, Sparkles } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { activeBackendMode, getSupabaseClient } from '@/lib/supabase'
import { FEATURE_LABELS, PLANS, type Feature } from '@/lib/domain/plans'
import { MiniBar, PageHeader, Panel, StatusDot } from '@/components/command/primitives'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import type { PlanId } from '@/types'

const ORDER: PlanId[] = ['starter', 'growth', 'scale', 'enterprise']
const ALL_FEATURES = Object.keys(FEATURE_LABELS) as Feature[]

export default function Billing() {
  const { member, role } = useAuth()
  const { data } = useWorkspaceData()
  const location = useLocation()
  const [interval, setBillingInterval] = useState<'month' | 'year'>('year')
  const [seats, setSeats] = useState<number>(0)
  const [busy, setBusy] = useState(false)
  const cloud = activeBackendMode === 'supabase'

  useEffect(() => {
    const q = new URLSearchParams(location.search).get('checkout')
    if (q === 'success') toast.success('Checkout complete. Your plan updates as soon as the payment provider confirms it.')
    if (q === 'cancelled') toast.info('Checkout cancelled. Nothing was charged.')
  }, [location.search])

  if (!data || !member) return null
  const sub = data.subscription
  const ent = data.entitlements
  const isOwner = role === 'org_owner'
  const usedSeats = data.members.filter((m) => m.active && m.role !== 'client_guest').length
  const pendingSeats = data.invitations.filter((i) => i.status === 'pending' && i.role !== 'client_guest').length
  const activeProjects = data.projects.filter((p) => p.status === 'active' || p.status === 'planning').length
  const storageBytes = data.documents.reduce((s, d) => s + d.size_bytes, 0)
  const seatTarget = seats || Math.max(sub?.seats ?? usedSeats, usedSeats)

  const choose = async (plan: PlanId) => {
    if (!isOwner) return toast.error('Only an organization owner can change the subscription.')
    if (plan === 'enterprise') return toast.info('Enterprise plans are arranged with sales; no automatic checkout.')
    setBusy(true)
    try {
      if (cloud) {
        const { data: res, error } = await getSupabaseClient()!.functions.invoke('billing-checkout', { body: { plan, interval, seats: seatTarget } })
        if (error || !res?.url) throw new Error(error?.message ?? 'Billing is not configured for this deployment (billing-checkout Edge Function and Stripe test keys).')
        window.location.assign(res.url as string)
        return
      }
      workpulseEngine.changePlanDemo(member, plan, interval, seatTarget)
      toast.success(`Switched to ${PLANS[plan].name} (demo billing, no payment taken).`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not change plan')
    } finally {
      setBusy(false)
    }
  }

  const meters = [
    { label: 'Seats', used: usedSeats + pendingSeats, limit: ent.seats, hint: pendingSeats ? `${usedSeats} active + ${pendingSeats} invited` : `${usedSeats} active` },
    { label: 'Active projects', used: activeProjects, limit: ent.plan.maxActiveProjects, hint: 'Active and planning' },
    { label: 'Automation rules', used: data.automation_rules.length, limit: ent.plan.maxAutomationRules, hint: 'Across the organization' },
    { label: 'Document storage', used: Math.round((storageBytes / 1073741824) * 100) / 100, limit: ent.plan.storageGb, hint: `${(storageBytes / 1048576).toFixed(1)} MB used`, unit: 'GB' },
  ]

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Organization" title="Subscription" description="Plan, usage and billing. Limits are enforced by the application and the database." />

      <div className={cn('flex items-start gap-3 rounded-2xl border p-3 text-xs', cloud ? 'border-blue-400/30 bg-blue-500/10' : 'border-amber-400/30 bg-amber-500/10')}>
        {cloud ? <FlaskConical className="mt-0.5 h-4 w-4 shrink-0 text-blue-400" /> : <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />}
        <p>
          {cloud
            ? 'Plan changes open Stripe Checkout. This deployment refuses live Stripe keys unless live billing has been explicitly enabled, so use Stripe test cards.'
            : 'Local demo billing: plan changes apply immediately and no payment is taken. Connect Supabase and the billing Edge Functions for real checkout.'}
        </p>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title="Current plan" className="xl:col-span-1">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-white"><Sparkles className="h-5 w-5" /></span>
            <div>
              <div className="text-lg font-semibold">{ent.plan.name}</div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <StatusDot tone={ent.active ? (ent.status === 'past_due' ? 'warn' : 'ok') : 'crit'} />
                {ent.status === 'none' ? 'No subscription record (Growth defaults)' : ent.status}
                {ent.trialDaysLeft !== null && ` · ${ent.trialDaysLeft} trial day(s) left`}
              </div>
            </div>
          </div>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-xs">
            <div><dt className="kpi-label">Billing</dt><dd>{sub ? (sub.billing_interval === 'year' ? 'Yearly' : 'Monthly') : '—'}</dd></div>
            <div><dt className="kpi-label">Seats</dt><dd>{ent.seats ?? 'Unlimited'}</dd></div>
            <div><dt className="kpi-label">Renews</dt><dd>{sub?.current_period_end ?? '—'}</dd></div>
            <div><dt className="kpi-label">Provider</dt><dd>{sub?.provider === 'stripe' ? `Stripe (${sub.provider_mode})` : 'None'}</dd></div>
          </dl>
          {!ent.active && <p className="mt-3 rounded-lg bg-red-500/10 p-2 text-xs text-red-400">The subscription has lapsed; Starter limits apply. No data has been removed.</p>}
        </Panel>
        <Panel title="Usage" className="xl:col-span-2">
          <div className="grid gap-4 sm:grid-cols-2">
            {meters.map((m) => {
              const pct = m.limit ? (m.used / m.limit) * 100 : 0
              return (
                <div key={m.label}>
                  <div className="mb-1 flex items-baseline justify-between text-xs">
                    <span className="font-medium">{m.label}</span>
                    <span className="tabular-nums text-muted-foreground">{m.used}{m.unit ? ` ${m.unit}` : ''} / {m.limit === null ? '∞' : `${m.limit}${m.unit ? ` ${m.unit}` : ''}`}</span>
                  </div>
                  <MiniBar value={m.limit === null ? 5 : pct} tone={pct >= 100 ? 'crit' : pct >= 80 ? 'warn' : 'info'} />
                  <div className="mt-1 text-[11px] text-muted-foreground">{m.hint}</div>
                </div>
              )
            })}
          </div>
        </Panel>
      </div>

      <Panel
        title="Plans"
        subtitle="Per seat. Yearly billing saves two months."
        action={
          <div className="flex items-center gap-2">
            <div className="flex rounded-lg bg-muted/60 p-0.5 text-xs" role="radiogroup" aria-label="Billing interval">
              {(['month', 'year'] as const).map((i) => (
                <button key={i} type="button" role="radio" aria-checked={interval === i} onClick={() => setBillingInterval(i)} className={cn('rounded-md px-2.5 py-1', interval === i ? 'bg-card shadow-sm' : 'text-muted-foreground')}>
                  {i === 'month' ? 'Monthly' : 'Yearly'}
                </button>
              ))}
            </div>
            <label className="flex items-center gap-1 text-xs text-muted-foreground">Seats <Input type="number" min={usedSeats} value={seatTarget} onChange={(e) => setSeats(Number(e.target.value))} className="h-7 w-16 text-xs" /></label>
          </div>
        }
      >
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {ORDER.map((id) => {
            const p = PLANS[id]
            const current = sub?.plan === id && ent.active
            const price = p.monthlyPricePerSeat === null ? null : interval === 'year' ? Math.round(p.monthlyPricePerSeat * 10) : p.monthlyPricePerSeat
            return (
              <div key={id} className={cn('flex flex-col rounded-2xl border p-4', current ? 'border-primary/60 bg-primary/10 glow-primary' : 'border-[hsl(var(--glass-border))] bg-muted/20')}>
                <div className="flex items-center justify-between"><span className="text-sm font-semibold">{p.name}</span>{current && <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-semibold text-primary-foreground">Current</span>}</div>
                <p className="mt-1 text-[11px] text-muted-foreground">{p.tagline}</p>
                <div className="mt-3 text-2xl font-semibold">{price === null ? 'Custom' : `$${price}`}<span className="text-xs font-normal text-muted-foreground">{price === null ? '' : ` / seat / ${interval === 'year' ? 'year' : 'month'}`}</span></div>
                <ul className="mt-3 flex-1 space-y-1 text-[11px]">
                  <li>{p.maxSeats === null ? 'Unlimited seats' : `Up to ${p.maxSeats} seats`}</li>
                  <li>{p.maxActiveProjects === null ? 'Unlimited active projects' : `${p.maxActiveProjects} active projects`}</li>
                  <li>{p.storageGb} GB documents</li>
                  {ALL_FEATURES.map((f) => (
                    <li key={f} className={cn('flex items-center gap-1.5', !p.features.includes(f) && 'text-muted-foreground/50 line-through')}><Check className={cn('h-3 w-3', p.features.includes(f) ? 'text-emerald-400' : 'opacity-0')} /> {FEATURE_LABELS[f]}</li>
                  ))}
                </ul>
                <Button size="sm" className="mt-3 gap-1.5" variant={current ? 'outline' : 'default'} disabled={busy || !isOwner || (current && seatTarget === sub?.seats && interval === sub?.billing_interval)} onClick={() => choose(id)}>
                  <CreditCard className="h-3.5 w-3.5" /> {id === 'enterprise' ? 'Contact sales' : current ? 'Update seats / interval' : `Choose ${p.name}`}
                </Button>
              </div>
            )
          })}
        </div>
        {!isOwner && <p className="mt-3 text-xs text-muted-foreground">Only an organization owner can change the plan.</p>}
      </Panel>
    </div>
  )
}
