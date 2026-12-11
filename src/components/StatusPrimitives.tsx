import type { ReactNode } from 'react'
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock,
  Lock,
  PauseCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react'
import type { BillingModel, Priority, ProjectHealth, TaskStatus, TimesheetStatus } from '@/types'
import { cn } from '@/lib/utils'

export function formatCurrency(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(amount)
}

export function downloadCsv(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export function HealthBadge({ health }: { health: ProjectHealth }) {
  const map: Record<ProjectHealth, { label: string; cls: string; icon: ReactNode }> = {
    on_track: { label: 'On track', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
    at_risk: { label: 'At risk', cls: 'bg-amber-50 text-amber-900 border-amber-300', icon: <AlertTriangle className="h-3.5 w-3.5" /> },
    off_track: { label: 'Off track', cls: 'bg-red-50 text-red-800 border-red-300', icon: <AlertOctagon className="h-3.5 w-3.5" /> },
    completed: { label: 'Completed', cls: 'bg-slate-100 text-slate-800 border-slate-300', icon: <CheckCircle2 className="h-3.5 w-3.5" /> },
    paused: { label: 'Paused', cls: 'bg-slate-100 text-slate-700 border-slate-300', icon: <PauseCircle className="h-3.5 w-3.5" /> },
  }
  const c = map[health]
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap', c.cls)}>
      {c.icon}
      {c.label}
    </span>
  )
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const map: Record<TaskStatus, { label: string; cls: string; icon: ReactNode }> = {
    todo: { label: 'To do', cls: 'bg-slate-100 text-slate-700 border-slate-300', icon: <Circle className="h-3 w-3" /> },
    in_progress: { label: 'In progress', cls: 'bg-blue-50 text-blue-800 border-blue-200', icon: <Clock className="h-3 w-3" /> },
    blocked: { label: 'Blocked', cls: 'bg-red-50 text-red-800 border-red-300', icon: <AlertOctagon className="h-3 w-3" /> },
    in_review: { label: 'In review', cls: 'bg-violet-50 text-violet-800 border-violet-200', icon: <Sparkles className="h-3 w-3" /> },
    completed: { label: 'Completed', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: <CheckCircle2 className="h-3 w-3" /> },
  }
  const c = map[status]
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap', c.cls)}>
      {c.icon}
      {c.label}
    </span>
  )
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  const map: Record<Priority, { label: string; cls: string }> = {
    low: { label: 'P3 Low', cls: 'bg-slate-50 text-slate-600 border-slate-200' },
    medium: { label: 'P2 Med', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
    high: { label: 'P1 High', cls: 'bg-amber-50 text-amber-900 border-amber-300' },
    critical: { label: 'P0 Crit', cls: 'bg-red-50 text-red-800 border-red-300 font-semibold' },
  }
  const c = map[priority]
  return <span className={cn('inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap', c.cls)}>{c.label}</span>
}

export function TimesheetBadge({ status }: { status: TimesheetStatus }) {
  const map: Record<TimesheetStatus, { label: string; cls: string; icon: ReactNode }> = {
    draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 border-slate-300', icon: <Circle className="h-3 w-3" /> },
    submitted: { label: 'Submitted', cls: 'bg-blue-50 text-blue-800 border-blue-200', icon: <Send className="h-3 w-3" /> },
    returned: { label: 'Returned', cls: 'bg-amber-50 text-amber-900 border-amber-300', icon: <RotateCcw className="h-3 w-3" /> },
    approved: { label: 'Approved (Locked)', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200', icon: <Lock className="h-3 w-3" /> },
    reopened: { label: 'Reopened', cls: 'bg-violet-50 text-violet-800 border-violet-200', icon: <RotateCcw className="h-3 w-3" /> },
  }
  const c = map[status]
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap', c.cls)}>
      {c.icon}
      {c.label}
    </span>
  )
}

export function BillingModelBadge({ model }: { model: BillingModel }) {
  const label = model === 'fixed_fee' ? 'Fixed Fee' : model === 'time_and_materials' ? 'T&M' : 'Non-Billable'
  const cls =
    model === 'fixed_fee'
      ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
      : model === 'time_and_materials'
        ? 'bg-teal-50 text-teal-800 border-teal-200'
        : 'bg-slate-100 text-slate-600 border-slate-200'
  return <span className={cn('inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap', cls)}>{label}</span>
}

export function PermissionDeniedState({ title = 'Access restricted', description }: { title?: string; description: string }) {
  return (
    <div role="alert" className="mx-auto my-8 max-w-lg rounded-lg border border-amber-300 bg-amber-50/70 p-6 text-center">
      <ShieldAlert className="mx-auto mb-3 h-10 w-10 text-amber-700" />
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-700">{description}</p>
    </div>
  )
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed bg-card p-8 text-center">
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <p className="mt-1 text-xs text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
