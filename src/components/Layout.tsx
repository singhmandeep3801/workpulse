import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Blocks,
  Briefcase,
  Building2,
  CalendarRange,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Clock,
  CreditCard,
  DollarSign,
  FolderKanban,
  Globe,
  Inbox as InboxIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Pause,
  Play,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Sun,
  Timer,
  UserCircle,
  Workflow,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useTheme, type ThemePreference } from '@/context/ThemeContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { setActiveWorkspace, useActiveWorkspace } from '@/hooks/useActiveWorkspace'
import { hasPermission, ROLE_LABELS, type Permission } from '@/lib/domain/permissions'
import { computeActiveTimerSeconds } from '@/lib/domain/timesheets'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { PageGuideBanner, PageGuideButton, PageGuideModal } from '@/components/PageGuide'
import { WorkPulseLogo } from '@/components/BrandIcons'
import { CommandPalette, type PaletteCommand } from '@/components/CommandPalette'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { cn, formatDuration } from '@/lib/utils'
import { isDemoMode } from '@/lib/demoMode'

interface NavItem {
  to: string
  label: string
  icon: typeof LayoutDashboard
  perm: Permission
  group: 'Command' | 'Deliver' | 'Execute' | 'Insights' | 'Organization'
  end?: boolean
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, perm: 'nav.overview', group: 'Command', end: true },
  { to: '/intake', label: 'Intake', icon: InboxIcon, perm: 'nav.portfolio', group: 'Deliver' },
  { to: '/portfolio', label: 'Portfolio', icon: Briefcase, perm: 'nav.portfolio', group: 'Deliver' },
  { to: '/projects', label: 'Projects', icon: FolderKanban, perm: 'nav.projects', group: 'Deliver' },
  { to: '/capacity', label: 'Capacity', icon: CalendarRange, perm: 'nav.capacity', group: 'Deliver' },
  { to: '/my-work', label: 'My Work', icon: CheckSquare, perm: 'nav.my_work', group: 'Execute' },
  { to: '/timesheets', label: 'Timesheets', icon: Clock, perm: 'nav.timesheets', group: 'Execute' },
  { to: '/finance', label: 'Finance', icon: DollarSign, perm: 'nav.finance', group: 'Insights' },
  { to: '/reports', label: 'Reports', icon: BarChart3, perm: 'nav.reports', group: 'Insights' },
  { to: '/client-portal', label: 'Client Portal', icon: Globe, perm: 'nav.client_portal', group: 'Insights' },
  { to: '/admin', label: 'Administration', icon: Settings, perm: 'nav.admin', group: 'Organization' },
  { to: '/integrations', label: 'Integrations', icon: Blocks, perm: 'nav.admin', group: 'Organization' },
  { to: '/automation', label: 'Automation', icon: Workflow, perm: 'nav.admin', group: 'Organization' },
  { to: '/billing', label: 'Subscription', icon: CreditCard, perm: 'nav.admin', group: 'Organization' },
  { to: '/settings', label: 'Org Settings', icon: SlidersHorizontal, perm: 'nav.admin', group: 'Organization' },
]

const EXTRA_CRUMBS: Record<string, string> = { inbox: 'Notifications', profile: 'Profile', privacy: 'Privacy & Ethics' }
const COLLAPSE_KEY = 'workpulse_sidebar_collapsed'

function usePopover() {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])
  return { open, setOpen, ref }
}

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'system', label: 'System', icon: Monitor },
]

export default function Layout() {
  const { member, organization, role, signOut, switchPersona, backendMode } = useAuth()
  const { preference, setPreference, resolved, toggle } = useTheme()
  const { data } = useWorkspaceData()
  const navigate = useNavigate()
  const location = useLocation()
  const workspaceId = useActiveWorkspace()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1')
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [guideOpen, setGuideOpen] = useState(false)
  const [tick, setTick] = useState(0)
  const notif = usePopover()
  const quick = usePopover()
  const user = usePopover()
  const ws = usePopover()

  useEffect(() => localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0'), [collapsed])
  useEffect(() => setMobileOpen(false), [location.pathname])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPaletteOpen((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const activeTimer = data?.active_timer ?? null
  useEffect(() => {
    if (!activeTimer || activeTimer.status !== 'running') return
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [activeTimer])
  const elapsedSeconds = useMemo(() => {
    void tick
    return computeActiveTimerSeconds(activeTimer)
  }, [activeTimer, tick])

  const visibleNav = NAV_ITEMS.filter((item) => hasPermission(role, item.perm))
  const groups = (['Command', 'Deliver', 'Execute', 'Insights', 'Organization'] as const)
    .map((group) => ({ group, items: visibleNav.filter((i) => i.group === group) }))
    .filter((g) => g.items.length > 0)

  const notifications = useMemo(
    () => [...(data?.notifications ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [data?.notifications]
  )
  const unreadCount = notifications.filter((n) => !n.read).length
  const demoPersonas = useMemo(() => (isDemoMode ? workpulseEngine.listDemoPersonas() : []), [data])
  const workspaces = data?.workspaces ?? []
  const activeWorkspace = workspaces.find((w) => w.id === workspaceId)
  const isGuest = role === 'client_guest'

  const breadcrumbs = useMemo(() => {
    const parts = location.pathname.split('/').filter(Boolean)
    if (parts.length === 0) return [{ label: 'Overview', to: '/' }]
    const crumbs: { label: string; to: string }[] = []
    const first = NAV_ITEMS.find((n) => n.to === `/${parts[0]}`)
    crumbs.push({ label: first?.label ?? EXTRA_CRUMBS[parts[0]] ?? parts[0], to: `/${parts[0]}` })
    if (parts[0] === 'projects' && parts[1]) {
      const p = data?.projects.find((x) => x.id === parts[1])
      crumbs.push({ label: p ? `${p.code} · ${p.name}` : 'Project', to: location.pathname })
    }
    return crumbs
  }, [location.pathname, data?.projects])

  const stopTimer = () => {
    if (!member) return
    try {
      workpulseEngine.stopTimerAndSave(member)
      toast.success('Time saved to your timesheet.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to stop timer')
    }
  }
  const toggleTimer = () => {
    if (!member || !activeTimer) return
    try {
      if (activeTimer.status === 'running') workpulseEngine.pauseTimer(member)
      else workpulseEngine.resumeTimer(member)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Timer update failed')
    }
  }
  const activeTimerProject = activeTimer ? data?.projects.find((p) => p.id === activeTimer.project_id) : null

  const quickActions = useMemo(() => {
    const list: { label: string; icon: typeof Plus; to: string; show: boolean }[] = [
      { label: 'Start or log time', icon: Timer, to: '/my-work', show: hasPermission(role, 'nav.my_work') },
      { label: 'New intake request', icon: InboxIcon, to: '/intake?new=1', show: hasPermission(role, 'nav.portfolio') },
      { label: 'Plan capacity', icon: CalendarRange, to: '/capacity', show: hasPermission(role, 'nav.capacity') },
      { label: 'Review timesheets', icon: Clock, to: '/timesheets', show: hasPermission(role, 'nav.timesheets') },
      { label: 'Open finance', icon: DollarSign, to: '/finance', show: hasPermission(role, 'nav.finance') },
    ]
    return list.filter((a) => a.show)
  }, [role])

  const commands: PaletteCommand[] = useMemo(
    () => [
      ...visibleNav.map((n) => ({ id: `nav-${n.to}`, label: `Go to ${n.label}`, group: 'Navigate' as const, icon: n.icon, run: () => navigate(n.to) })),
      ...(isGuest ? [] : [{ id: 'nav-inbox', label: 'Open notifications', group: 'Navigate' as const, icon: Bell, run: () => navigate('/inbox') }]),
      ...quickActions.map((a) => ({ id: `qa-${a.to}`, label: a.label, group: 'Actions' as const, icon: a.icon, run: () => navigate(a.to) })),
      ...THEME_OPTIONS.map((t) => ({ id: `theme-${t.value}`, label: `Theme: ${t.label}`, group: 'Preferences' as const, icon: t.icon, run: () => setPreference(t.value) })),
    ],
    [visibleNav, quickActions, navigate, setPreference, isGuest]
  )

  const homePath = isGuest ? '/client-portal' : role === 'worker' ? '/my-work' : '/'

  const navLink = (item: NavItem) => {
    const Icon = item.icon
    return (
      <NavLink
        key={item.to}
        to={item.to}
        end={item.end}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) =>
          cn(
            'group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring',
            collapsed && 'lg:justify-center lg:px-0',
            isActive
              ? 'bg-primary/15 text-foreground shadow-[inset_0_0_0_1px_hsl(var(--primary)/0.35)]'
              : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground'
          )
        }
      >
        {({ isActive }) => (
          <>
            {isActive && <span className="absolute -left-2.5 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r bg-primary glow-primary" />}
            <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-primary' : '')} />
            <span className={cn('truncate', collapsed && 'lg:hidden')}>{item.label}</span>
          </>
        )}
      </NavLink>
    )
  }

  return (
    <div className="min-h-screen text-foreground lg:flex">
      {mobileOpen && <div className="fixed inset-0 z-30 bg-black/50 backdrop-blur-sm lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      {/* Spatial sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          'glass-strong fixed inset-y-0 left-0 z-40 flex w-64 flex-col !rounded-none !border-y-0 !border-l-0 transition-[transform,width] duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0',
          collapsed ? 'lg:w-[68px]' : 'lg:w-60',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className={cn('flex h-14 items-center justify-between px-3.5', collapsed && 'lg:justify-center lg:px-0')}>
          <Link to={homePath} className={cn('min-w-0', collapsed && 'lg:hidden')}>
            <WorkPulseLogo dark={resolved === 'dark'} size="sm" subtitle="Command Centre" />
          </Link>
          {collapsed && (
            <Link to={homePath} className="hidden h-9 w-9 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 text-sm font-bold text-white lg:grid" aria-label="WorkPulse home">
              W
            </Link>
          )}
          <button type="button" onClick={() => setMobileOpen(false)} className="rounded p-1 text-muted-foreground hover:text-foreground lg:hidden" aria-label="Close navigation">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Organization & workspace selector */}
        {!isGuest && (
          <div ref={ws.ref} className={cn('relative px-3 pb-2', collapsed && 'lg:hidden')}>
            <button
              type="button"
              onClick={() => ws.setOpen(!ws.open)}
              aria-haspopup="listbox"
              aria-expanded={ws.open}
              className="flex w-full items-center gap-2.5 rounded-xl border border-[hsl(var(--glass-border))] bg-muted/40 px-2.5 py-2 text-left hover:bg-muted/70"
            >
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
                <Building2 className="h-3.5 w-3.5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-semibold">{organization?.name}</span>
                <span className="block truncate text-[11px] text-muted-foreground">{activeWorkspace?.name ?? 'All workspaces'}</span>
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
            </button>
            {ws.open && (
              <div role="listbox" className="glass-strong absolute left-3 right-3 top-full z-50 mt-1 rounded-xl p-1.5">
                {[{ id: 'all', name: 'All workspaces' }, ...workspaces].map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    role="option"
                    aria-selected={workspaceId === w.id}
                    onClick={() => {
                      setActiveWorkspace(w.id)
                      ws.setOpen(false)
                    }}
                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs hover:bg-muted"
                  >
                    <span className="truncate">{w.name}</span>
                    {workspaceId === w.id && <Check className="h-3.5 w-3.5 text-primary" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-2">
          {groups.map(({ group, items }) => (
            <div key={group} className="space-y-0.5">
              <div className={cn('kpi-label px-2.5 pb-1', collapsed && 'lg:hidden')}>{group}</div>
              {items.map(navLink)}
            </div>
          ))}
        </nav>

        <div className="space-y-1 border-t border-[hsl(var(--glass-border))] p-2.5">
          <div className={cn('flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[11px] text-muted-foreground', collapsed && 'lg:justify-center')}>
            <span className={cn('h-2 w-2 shrink-0 rounded-full', backendMode === 'supabase' ? 'bg-emerald-400' : 'bg-amber-400')} />
            <span className={cn(collapsed && 'lg:hidden')}>{backendMode === 'supabase' ? 'Cloud sync · Supabase' : 'Local demo engine'}</span>
          </div>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            className="hidden w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted/70 hover:text-foreground lg:flex"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <ChevronsRight className="mx-auto h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Command bar */}
        <header className="glass-strong sticky top-0 z-20 flex h-14 items-center gap-2 !rounded-none !border-x-0 !border-t-0 px-3 sm:px-5">
          <button type="button" className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted lg:hidden" aria-label="Open navigation menu" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}>
            <Menu className="h-5 w-5" />
          </button>

          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1 text-xs md:flex">
            <span className="text-muted-foreground">{organization?.name}</span>
            {breadcrumbs.map((c, i) => (
              <span key={c.to} className="flex min-w-0 items-center gap-1">
                <ChevronRight className="h-3 w-3 shrink-0 text-muted-foreground/60" />
                {i === breadcrumbs.length - 1 ? (
                  <span className="truncate font-semibold text-foreground" aria-current="page">{c.label}</span>
                ) : (
                  <Link to={c.to} className="truncate text-muted-foreground hover:text-foreground">{c.label}</Link>
                )}
              </span>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            {!isGuest && (
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="flex h-8 items-center gap-2 rounded-lg border border-[hsl(var(--glass-border))] bg-muted/40 px-2.5 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Search and commands"
              >
                <Search className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Search or jump to…</span>
                <kbd className="hidden rounded border px-1 font-mono text-[10px] lg:inline">Ctrl K</kbd>
              </button>
            )}

            {activeTimer && (
              <div className="flex items-center gap-1.5 rounded-lg border border-primary/30 bg-primary/10 px-2 py-1 text-xs" aria-label="Active timer">
                <span className={cn('h-2 w-2 rounded-full', activeTimer.status === 'running' ? 'animate-pulse bg-primary' : 'bg-amber-400')} />
                <span className="hidden max-w-[90px] truncate font-medium md:inline">{activeTimerProject?.code ?? 'Timer'}</span>
                <span className="font-mono font-semibold tabular-nums" data-testid="global-timer-clock">{formatDuration(elapsedSeconds)}</span>
                <button type="button" onClick={toggleTimer} className="rounded p-0.5 hover:bg-primary/20" aria-label={activeTimer.status === 'running' ? 'Pause active timer' : 'Resume active timer'}>
                  {activeTimer.status === 'running' ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button type="button" onClick={stopTimer} className="rounded p-0.5 text-red-400 hover:bg-red-500/20" aria-label="Stop and save active timer">
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              </div>
            )}

            {quickActions.length > 0 && (
              <div ref={quick.ref} className="relative">
                <button type="button" onClick={() => quick.setOpen(!quick.open)} className="grid h-8 w-8 place-items-center rounded-lg bg-primary text-primary-foreground glow-primary hover:bg-primary/90" aria-label="Quick actions" aria-expanded={quick.open}>
                  <Plus className="h-4 w-4" />
                </button>
                {quick.open && (
                  <div className="glass-strong absolute right-0 top-10 z-50 w-56 rounded-xl p-1.5">
                    <div className="kpi-label px-2 py-1">Quick actions</div>
                    {quickActions.map((a) => (
                      <button key={a.to} type="button" onClick={() => { quick.setOpen(false); navigate(a.to) }} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-xs hover:bg-muted">
                        <a.icon className="h-3.5 w-3.5 text-primary" /> {a.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="hidden md:block"><PageGuideButton onClick={() => setGuideOpen(true)} /></div>

            <button type="button" onClick={toggle} className="hidden h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground sm:grid" aria-label={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} mode`}>
              {resolved === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {!isGuest && (
              <div ref={notif.ref} className="relative">
                <button type="button" onClick={() => notif.setOpen(!notif.open)} className="relative grid h-8 w-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ''}`} aria-expanded={notif.open}>
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && <span className="absolute right-1 top-1 grid h-3.5 min-w-3.5 place-items-center rounded-full bg-rose-500 px-0.5 text-[9px] font-bold text-white">{unreadCount > 9 ? '9+' : unreadCount}</span>}
                </button>
                {notif.open && (
                  <div className="glass-strong absolute right-0 top-10 z-50 w-[min(92vw,360px)] rounded-xl">
                    <div className="flex items-center justify-between border-b border-[hsl(var(--glass-border))] px-3 py-2">
                      <span className="text-sm font-semibold">Notifications</span>
                      {unreadCount > 0 && member && (
                        <button type="button" className="text-xs text-primary hover:underline" onClick={() => workpulseEngine.markAllNotificationsRead(member)}>Mark all read</button>
                      )}
                    </div>
                    <div className="max-h-80 overflow-y-auto p-1.5">
                      {notifications.length === 0 && <p className="p-4 text-center text-xs text-muted-foreground">You're all caught up.</p>}
                      {notifications.slice(0, 8).map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            if (member && !n.read) workpulseEngine.markNotificationRead(member, n.id)
                            notif.setOpen(false)
                            navigate(n.link_to || '/inbox')
                          }}
                          className="flex w-full gap-2.5 rounded-lg px-2 py-2 text-left hover:bg-muted"
                        >
                          <span className={cn('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-primary')} />
                          <span className="min-w-0">
                            <span className="block truncate text-xs font-semibold">{n.title}</span>
                            <span className="line-clamp-2 text-[11px] text-muted-foreground">{n.body}</span>
                          </span>
                        </button>
                      ))}
                    </div>
                    <Link to="/inbox" onClick={() => notif.setOpen(false)} className="block border-t border-[hsl(var(--glass-border))] px-3 py-2 text-center text-xs font-medium text-primary hover:bg-muted/50">
                      Open notification centre
                    </Link>
                  </div>
                )}
              </div>
            )}

            <div ref={user.ref} className="relative">
              <button type="button" onClick={() => user.setOpen(!user.open)} className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-1.5 hover:bg-muted" aria-label="Account menu" aria-expanded={user.open}>
                <span className="grid h-7 w-7 place-items-center rounded-full bg-gradient-to-br from-blue-600 to-cyan-500 text-[11px] font-bold text-white">
                  {(member?.full_name ?? '?').split(' ').map((s) => s[0]).slice(0, 2).join('')}
                </span>
                <span className="hidden text-left xl:block">
                  <span className="block max-w-[120px] truncate text-xs font-semibold leading-tight">{member?.full_name}</span>
                  <span className="block text-[10px] leading-tight text-muted-foreground">{role ? ROLE_LABELS[role] : ''}</span>
                </span>
              </button>
              {user.open && (
                <div className="glass-strong absolute right-0 top-11 z-50 w-64 rounded-xl p-1.5">
                  <div className="px-2.5 py-2">
                    <div className="truncate text-sm font-semibold">{member?.full_name}</div>
                    <div className="truncate text-xs text-muted-foreground">{member?.email}</div>
                  </div>
                  <div className="kpi-label px-2.5 pb-1 pt-1">Appearance</div>
                  <div className="mx-1.5 mb-1.5 grid grid-cols-3 gap-1 rounded-lg bg-muted/50 p-1" role="radiogroup" aria-label="Theme">
                    {THEME_OPTIONS.map((t) => (
                      <button
                        key={t.value}
                        type="button"
                        role="radio"
                        aria-checked={preference === t.value}
                        onClick={() => setPreference(t.value)}
                        className={cn('flex items-center justify-center gap-1 rounded-md py-1 text-[11px] font-medium', preference === t.value ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground')}
                      >
                        <t.icon className="h-3 w-3" /> {t.label}
                      </button>
                    ))}
                  </div>
                  {isDemoMode && member && (
                    <label className="block px-2.5 pb-2">
                      <span className="kpi-label">Demo persona</span>
                      <select
                        aria-label="Switch demo persona"
                        value={member.id}
                        onChange={(e) => {
                          const nextId = e.target.value
                          switchPersona(nextId)
                          const chosen = demoPersonas.find((p) => p.member.id === nextId)?.member
                          user.setOpen(false)
                          if (chosen) {
                            toast.info(`${chosen.full_name} (${ROLE_LABELS[chosen.role]})`)
                            navigate(chosen.role === 'client_guest' ? '/client-portal' : chosen.role === 'worker' ? '/my-work' : '/')
                          }
                        }}
                        className="mt-1 h-8 w-full rounded-lg border bg-background px-2 text-xs"
                      >
                        {demoPersonas.map(({ member: m, orgName }) => (
                          <option key={m.id} value={m.id}>{m.full_name} · {ROLE_LABELS[m.role]} ({orgName})</option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className="border-t border-[hsl(var(--glass-border))] pt-1">
                    <Link to="/profile" onClick={() => user.setOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-muted"><UserCircle className="h-3.5 w-3.5" /> Profile & security</Link>
                    <Link to="/privacy" onClick={() => user.setOpen(false)} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs hover:bg-muted"><ShieldCheck className="h-3.5 w-3.5" /> Privacy & ethics</Link>
                    <button
                      type="button"
                      onClick={async () => {
                        user.setOpen(false)
                        await signOut()
                        navigate('/login')
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-red-400 hover:bg-red-500/10"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign out
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5 lg:p-6">
          <PageGuideBanner onOpenGuide={() => setGuideOpen(true)} />
          <ErrorBoundary resetKey={location.pathname}>
            <Outlet />
          </ErrorBoundary>
        </main>
        <PageGuideModal open={guideOpen} onOpenChange={setGuideOpen} />
        <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} commands={commands} data={data} />
      </div>
    </div>
  )
}
