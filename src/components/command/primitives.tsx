import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'
import { useTheme } from '@/context/ThemeContext'
import { cn } from '@/lib/utils'

/** Shared chart palette (validated for contrast on both the dark and light canvases). */
export const PALETTE = {
  blue: '#3b82f6',
  cyan: '#22d3ee',
  violet: '#a78bfa',
  emerald: '#34d399',
  amber: '#fbbf24',
  red: '#f87171',
  slate: '#64748b',
}

export function useChartTheme() {
  const { resolved } = useTheme()
  const dark = resolved === 'dark'
  return {
    dark,
    axis: dark ? '#64748b' : '#94a3b8',
    grid: dark ? 'rgba(148,163,184,0.10)' : 'rgba(100,116,139,0.15)',
    text: dark ? '#cbd5e1' : '#334155',
    tooltip: {
      contentStyle: {
        background: dark ? 'rgba(10,15,30,0.92)' : 'rgba(255,255,255,0.96)',
        border: `1px solid ${dark ? 'rgba(148,163,184,0.18)' : 'rgba(148,163,184,0.4)'}`,
        borderRadius: 10,
        fontSize: 12,
        color: dark ? '#e2e8f0' : '#0f172a',
        backdropFilter: 'blur(8px)',
      },
      itemStyle: { color: dark ? '#e2e8f0' : '#0f172a' },
      labelStyle: { color: dark ? '#94a3b8' : '#475569', fontWeight: 600 },
      cursor: { fill: dark ? 'rgba(59,130,246,0.08)' : 'rgba(59,130,246,0.06)' },
    },
  }
}

export function PageHeader({ eyebrow, title, description, actions }: { eyebrow?: string; title: string; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow && <div className="kpi-label mb-1 text-primary">{eyebrow}</div>}
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

/** Translucent panel with a title row; the basic building block of every command-centre page. */
export function Panel({
  title,
  subtitle,
  action,
  to,
  children,
  className,
  bodyClassName,
}: {
  title?: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  to?: string
  children: ReactNode
  className?: string
  bodyClassName?: string
}) {
  return (
    <section className={cn('glass flex min-w-0 flex-col rounded-2xl', className)}>
      {(title || action || to) && (
        <header className="flex items-start justify-between gap-3 px-4 pb-2 pt-3.5">
          <div className="min-w-0">
            {title && <h2 className="truncate text-sm font-semibold">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {action}
          {to && !action && (
            <Link to={to} className="flex shrink-0 items-center gap-0.5 text-xs text-muted-foreground hover:text-primary" aria-label={`Open ${typeof title === 'string' ? title : 'details'}`}>
              Open <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </header>
      )}
      <div className={cn('min-w-0 flex-1 px-4 pb-4', !(title || action || to) && 'pt-4', bodyClassName)}>{children}</div>
    </section>
  )
}

export function Gauge({
  value,
  label,
  caption,
  color = PALETTE.blue,
  display,
  size = 96,
}: {
  value: number
  label: string
  caption?: ReactNode
  color?: string
  display?: string
  size?: number
}) {
  const pct = Math.max(0, Math.min(100, value))
  const r = size / 2 - 8
  const c = 2 * Math.PI * r
  const arc = c * 0.75
  return (
    <div className="flex items-center gap-3.5">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`${label}: ${display ?? `${Math.round(pct)}%`}`} className="shrink-0">
        <defs>
          <linearGradient id={`g-${label.replace(/\W/g, '')}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.55" />
            <stop offset="100%" stopColor={color} />
          </linearGradient>
        </defs>
        <g transform={`rotate(135 ${size / 2} ${size / 2})`}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" className="text-muted" strokeWidth={8} strokeDasharray={`${arc} ${c}`} strokeLinecap="round" />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={`url(#g-${label.replace(/\W/g, '')})`}
            strokeWidth={8}
            strokeDasharray={`${(arc * pct) / 100} ${c}`}
            strokeLinecap="round"
            style={{ filter: `drop-shadow(0 0 6px ${color}66)`, transition: 'stroke-dasharray .6s ease' }}
          />
        </g>
        <text x="50%" y="52%" textAnchor="middle" dominantBaseline="middle" className="fill-foreground text-[17px] font-semibold tabular-nums">
          {display ?? `${Math.round(pct)}%`}
        </text>
      </svg>
      <div className="min-w-0">
        <div className="kpi-label">{label}</div>
        {caption && <div className="mt-1 text-xs text-muted-foreground">{caption}</div>}
      </div>
    </div>
  )
}

export function StatusDot({ tone }: { tone: 'ok' | 'warn' | 'crit' | 'info' | 'idle' }) {
  const cls = { ok: 'bg-emerald-400', warn: 'bg-amber-400', crit: 'bg-red-400', info: 'bg-blue-400', idle: 'bg-slate-500' }[tone]
  return <span className={cn('inline-block h-2 w-2 shrink-0 rounded-full', cls, tone !== 'idle' && 'shadow-[0_0_8px_currentColor]')} />
}

export function MiniBar({ value, tone = 'info' }: { value: number; tone?: 'ok' | 'warn' | 'crit' | 'info' }) {
  const color = { ok: 'from-emerald-500 to-emerald-300', warn: 'from-amber-500 to-amber-300', crit: 'from-red-500 to-red-300', info: 'from-blue-600 to-cyan-400' }[tone]
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
      <div className={cn('h-full rounded-full bg-gradient-to-r transition-[width] duration-500', color)} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  )
}

export function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-xs text-muted-foreground">{children}</p>
}
