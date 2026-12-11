import { cn } from '@/lib/utils'

export function WorkPulseMark({ className = 'h-8 w-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={cn('shrink-0', className)} aria-hidden="true">
      <defs>
        <linearGradient id="wp-mark-grad" x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1D4ED8" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill="url(#wp-mark-grad)" />
      <circle cx="16" cy="18" r="2.2" fill="#93C5FD" fillOpacity="0.75" />
      <circle cx="48" cy="18" r="2.2" fill="#93C5FD" fillOpacity="0.75" />
      <circle cx="16" cy="46" r="2.2" fill="#93C5FD" fillOpacity="0.75" />
      <path
        d="M11 35H19.5L24.5 20L31.5 44L38 25.5L43 35H53"
        stroke="#FFFFFF"
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="51" cy="35" r="3.8" fill="#34D399" stroke="#FFFFFF" strokeWidth="1.8" />
    </svg>
  )
}

export function WorkPulseLogo({
  subtitle,
  dark = false,
  size = 'md',
}: {
  subtitle?: string
  dark?: boolean
  size?: 'sm' | 'md' | 'lg'
}) {
  const markSize = size === 'lg' ? 'h-10 w-10' : size === 'sm' ? 'h-7 w-7' : 'h-8 w-8'
  const titleSize = size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-sm' : 'text-base'

  return (
    <div className="inline-flex items-center gap-2.5 min-w-0">
      <WorkPulseMark className={markSize} />
      <div className="min-w-0 leading-tight">
        <div className={cn('font-extrabold tracking-tight', titleSize, dark ? 'text-white' : 'text-slate-900')}>
          Work<span className={dark ? 'text-sky-400' : 'text-blue-600'}>Pulse</span>
        </div>
        {subtitle && (
          <div className={cn('truncate text-[11px] font-medium', dark ? 'text-slate-400' : 'text-muted-foreground')}>
            {subtitle}
          </div>
        )}
      </div>
    </div>
  )
}

/* Custom Bespoke Multi-Tone Workflow Stage Icons */
export function IntakeStageIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M3 5.5C3 4.67 3.67 4 4.5 4H19.5C20.33 4 21 4.67 21 5.5C21 5.93 20.81 6.34 20.49 6.62L14.5 11.8V18.2C14.5 18.73 14.2 19.22 13.72 19.45L10.72 20.9C10.06 21.22 9.5 20.74 9.5 20V11.8L3.51 6.62C3.19 6.34 3 5.93 3 5.5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="12" cy="8" r="1.5" fill="currentColor" />
    </svg>
  )
}

export function ProjectsStageIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="4" width="7" height="7" rx="2" stroke="currentColor" strokeWidth="2" />
      <rect x="14" y="4" width="7" height="5" rx="1.8" stroke="currentColor" strokeWidth="2" />
      <rect x="3" y="14" width="7" height="6" rx="1.8" stroke="currentColor" strokeWidth="2" />
      <rect x="14" y="12" width="7" height="8" rx="2" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="2" />
    </svg>
  )
}

export function CapacityStageIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="4" width="18" height="16" rx="3" stroke="currentColor" strokeWidth="2" />
      <path d="M3 9H21" stroke="currentColor" strokeWidth="1.8" />
      <rect x="6" y="12" width="6" height="2.6" rx="1.3" fill="currentColor" />
      <rect x="10" y="15.8" width="8" height="2.6" rx="1.3" fill="currentColor" fillOpacity="0.6" />
    </svg>
  )
}

export function PulseTimerStageIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="12" cy="13" r="8" stroke="currentColor" strokeWidth="2" />
      <path d="M9.5 2.5H14.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <path d="M7.5 13H10L11.5 10L13.5 16L15 13H16.5" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function FinanceStageIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4 19H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
      <rect x="5" y="12" width="3.5" height="7" rx="1" fill="currentColor" fillOpacity="0.55" />
      <rect x="10.25" y="9" width="3.5" height="10" rx="1" fill="currentColor" fillOpacity="0.8" />
      <rect x="15.5" y="5" width="3.5" height="14" rx="1" fill="currentColor" />
      <path d="M5.5 9L11 5.5L17 3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function ClientPortalStageIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 3L19 6V11.5C19 16 16 19.6 12 21C8 19.6 5 16 5 11.5V6L12 3Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M9 12.2L11.1 14.3L15.4 10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
