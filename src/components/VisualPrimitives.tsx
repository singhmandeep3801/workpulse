import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  Check,
} from 'lucide-react'
import {
  CapacityStageIcon,
  ClientPortalStageIcon,
  FinanceStageIcon,
  IntakeStageIcon,
  ProjectsStageIcon,
  PulseTimerStageIcon,
} from '@/components/BrandIcons'
import { cn } from '@/lib/utils'

const AVATAR_PALETTES = [
  'bg-blue-600 text-white',
  'bg-indigo-600 text-white',
  'bg-emerald-600 text-white',
  'bg-violet-600 text-white',
  'bg-amber-600 text-white',
  'bg-teal-600 text-white',
  'bg-rose-600 text-white',
  'bg-cyan-700 text-white',
]

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

export function getAvatarColor(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return AVATAR_PALETTES[h % AVATAR_PALETTES.length]
}

export function AvatarChip({
  name,
  subtitle,
  size = 'sm',
  alert = false,
}: {
  name: string
  subtitle?: string
  size?: 'xs' | 'sm' | 'md'
  alert?: boolean
}) {
  const sz =
    size === 'xs'
      ? 'h-5 w-5 text-[9px]'
      : size === 'md'
        ? 'h-8 w-8 text-xs'
        : 'h-6 w-6 text-[10px]'
  return (
    <div className="inline-flex items-center gap-2 min-w-0">
      <div className="relative shrink-0">
        <span
          className={cn(
            'inline-flex items-center justify-center rounded-full font-bold tracking-tight shadow-sm',
            sz,
            getAvatarColor(name)
          )}
        >
          {getInitials(name)}
        </span>
        {alert && (
          <span
            className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-600"
            title="Attention needed"
          />
        )}
      </div>
      <div className="min-w-0 leading-tight">
        <div className="truncate text-xs font-semibold text-foreground">{name}</div>
        {subtitle && <div className="truncate text-[10px] text-muted-foreground">{subtitle}</div>}
      </div>
    </div>
  )
}

export function RadialGauge({
  value,
  max = 100,
  size = 64,
  strokeWidth = 7,
  color = '#2563eb',
  centerLabel,
  subLabel,
}: {
  value: number
  max?: number
  size?: number
  strokeWidth?: number
  color?: string
  centerLabel: string
  subLabel?: string
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  const r = (size - strokeWidth) / 2
  const c = 2 * Math.PI * r
  const offset = c - (pct / 100) * c

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="currentColor"
          strokeWidth={strokeWidth}
          className="text-slate-200"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 0.4s ease' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="font-mono text-xs font-bold text-foreground">{centerLabel}</span>
        {subLabel && <span className="mt-0.5 text-[9px] text-muted-foreground">{subLabel}</span>}
      </div>
    </div>
  )
}

export function HorizontalMeter({
  value,
  max,
  tone = 'blue',
  height = 'h-2',
}: {
  value: number
  max: number
  tone?: 'blue' | 'emerald' | 'amber' | 'red' | 'violet'
  height?: string
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  const over = max > 0 && value > max
  const barColor = {
    blue: 'bg-blue-600',
    emerald: 'bg-emerald-600',
    amber: 'bg-amber-500',
    red: 'bg-red-600',
    violet: 'bg-violet-600',
  }[over ? 'red' : tone]

  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-slate-200/80', height)}>
      <div
        className={cn('h-full rounded-full transition-all duration-300', barColor)}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export interface PipelineStage {
  key: string
  label: string
  metric: string
  to?: string
  alertCount?: number
  accent: string
  icon: ReactNode
}

export function WorkflowPipelineDiagram({
  intakeCount,
  activeProjects,
  overallocatedCount,
  pendingTimesheets,
  marginPct,
  publishedProjects,
  canFinance,
  interactive = true,
}: {
  intakeCount: number
  activeProjects: number
  overallocatedCount: number
  pendingTimesheets: number
  marginPct: number | null
  publishedProjects: number
  canFinance: boolean
  interactive?: boolean
}) {
  const stages: PipelineStage[] = [
    {
      key: 'intake',
      label: '1. Intake',
      metric: `${intakeCount} open`,
      to: '/portfolio',
      accent: 'from-sky-500 to-blue-600',
      icon: <IntakeStageIcon className="h-5 w-5 text-white" />,
    },
    {
      key: 'projects',
      label: '2. Projects',
      metric: `${activeProjects} active`,
      to: '/projects',
      accent: 'from-blue-600 to-indigo-600',
      icon: <ProjectsStageIcon className="h-5 w-5 text-white" />,
    },
    {
      key: 'capacity',
      label: '3. Capacity',
      metric: overallocatedCount > 0 ? `${overallocatedCount} over` : 'Balanced',
      to: '/capacity',
      alertCount: overallocatedCount,
      accent: overallocatedCount > 0 ? 'from-rose-500 to-red-600' : 'from-violet-500 to-purple-600',
      icon: <CapacityStageIcon className="h-5 w-5 text-white" />,
    },
    {
      key: 'time',
      label: '4. Time',
      metric: pendingTimesheets > 0 ? `${pendingTimesheets} review` : 'Clear',
      to: '/timesheets',
      alertCount: pendingTimesheets,
      accent: 'from-amber-500 to-orange-600',
      icon: <PulseTimerStageIcon className="h-5 w-5 text-white" />,
    },
    {
      key: 'finance',
      label: '5. Finance',
      metric: canFinance && marginPct !== null ? `${marginPct}% margin` : 'Scoped',
      to: canFinance ? '/finance' : '/reports',
      accent: 'from-emerald-500 to-teal-600',
      icon: <FinanceStageIcon className="h-5 w-5 text-white" />,
    },
    {
      key: 'client',
      label: '6. Client',
      metric: `${publishedProjects} live`,
      to: '/client-portal',
      accent: 'from-slate-700 to-slate-900',
      icon: <ClientPortalStageIcon className="h-5 w-5 text-white" />,
    },
  ]

  return (
    <div className="rounded-xl border bg-card p-3 shadow-sm">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
          WorkPulse Flow
        </span>
        <span className="text-[11px] text-muted-foreground">
          {interactive ? 'Click any stage to jump in' : 'End-to-end work operations'}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {stages.map((st, idx) => {
          const card = (
            <div className="group relative flex items-center gap-2.5 rounded-lg border bg-background p-2.5 transition hover:border-blue-400 hover:bg-blue-50/30 hover:shadow-sm">
              <div
                className={cn(
                  'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br shadow-sm',
                  st.accent
                )}
              >
                {st.icon}
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-foreground">{st.label}</div>
                <div className={cn('truncate font-mono text-xs font-bold', st.alertCount ? 'text-red-700' : 'text-muted-foreground')}>
                  {st.metric}
                </div>
              </div>
              {st.alertCount ? (
                <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white shadow">
                  {st.alertCount}
                </span>
              ) : null}
              {idx < stages.length - 1 && (
                <ArrowRight className="pointer-events-none absolute -right-2.5 top-1/2 z-10 hidden h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-card text-slate-400 lg:block" />
              )}
            </div>
          )

          return interactive && st.to ? (
            <Link key={st.key} to={st.to} className="block focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring rounded-lg">
              {card}
            </Link>
          ) : (
            <div key={st.key}>{card}</div>
          )
        })}
      </div>
    </div>
  )
}

export function HoursFunnelVisual({
  estimated,
  logged,
  approved,
  billable,
}: {
  estimated: number
  logged: number
  approved: number
  billable: number
}) {
  const max = Math.max(estimated, logged, approved, billable, 1)
  const bars = [
    { label: 'Estimated', val: estimated, color: 'bg-slate-400' },
    { label: 'Logged', val: logged, color: 'bg-blue-500' },
    { label: 'Approved', val: approved, color: 'bg-emerald-600' },
    { label: 'Billable', val: billable, color: 'bg-indigo-600' },
  ]
  return (
    <div className="space-y-2">
      {bars.map((b) => (
        <div key={b.label} className="grid grid-cols-12 items-center gap-2 text-xs">
          <span className="col-span-3 font-medium text-muted-foreground">{b.label}</span>
          <div className="col-span-7 h-3 overflow-hidden rounded-full bg-slate-100">
            <div className={cn('h-full rounded-full', b.color)} style={{ width: `${Math.max(3, (b.val / max) * 100)}%` }} />
          </div>
          <span className="col-span-2 text-right font-mono font-semibold">{b.val.toFixed(1)}h</span>
        </div>
      ))}
    </div>
  )
}

export function MilestoneStepper({
  milestones,
}: {
  milestones: { id: string; title: string; due_date: string; status: 'upcoming' | 'at_risk' | 'completed' | 'missed'; deliverable_summary?: string }[]
}) {
  if (milestones.length === 0) {
    return <p className="text-xs text-muted-foreground">No milestones published yet.</p>
  }
  return (
    <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-2">
      {milestones.map((m, idx) => {
        const done = m.status === 'completed'
        const risk = m.status === 'at_risk' || m.status === 'missed'
        return (
          <div key={m.id} className="relative flex flex-1 items-start gap-2.5 sm:flex-col sm:items-center sm:text-center">
            {/* Connector line on desktop */}
            {idx < milestones.length - 1 && (
              <div
                aria-hidden="true"
                className={cn(
                  'hidden sm:block absolute left-1/2 top-4 h-0.5 w-full',
                  done ? 'bg-emerald-500' : 'bg-slate-200'
                )}
              />
            )}
            <div
              className={cn(
                'relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 font-bold shadow-sm',
                done
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : risk
                    ? 'border-amber-500 bg-amber-50 text-amber-700'
                    : 'border-slate-300 bg-white text-slate-600'
              )}
            >
              {done ? <Check className="h-4 w-4" /> : risk ? <AlertTriangle className="h-4 w-4" /> : <span className="text-xs">{idx + 1}</span>}
            </div>
            <div className="min-w-0 sm:mt-1.5">
              <div className="text-xs font-semibold text-foreground">{m.title}</div>
              <div className="font-mono text-[10px] text-muted-foreground whitespace-nowrap">{m.due_date}</div>
            </div>
          </div>
        )
      })}
    </div>
  )
}
