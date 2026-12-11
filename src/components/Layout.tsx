import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  CalendarRange,
  CheckSquare,
  Clock,
  DollarSign,
  FolderKanban,
  Globe,
  LayoutDashboard,
  LogOut,
  Menu,
  Pause,
  Play,
  Search,
  Settings,
  ShieldCheck,
  Square,
  UserCircle,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { hasPermission, ROLE_LABELS, type Permission } from '@/lib/domain/permissions'
import { computeActiveTimerSeconds } from '@/lib/domain/timesheets'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { Button } from '@/components/ui/button'
import { PageGuideBanner, PageGuideButton, PageGuideModal } from '@/components/PageGuide'
import { WorkPulseLogo } from '@/components/BrandIcons'
import { cn, formatDuration } from '@/lib/utils'
import { isDemoMode } from '@/lib/demoMode'

interface NavItem {
  to: string
  label: string
  icon: typeof LayoutDashboard
  perm: Permission
  group: 'Plan' | 'Execute' | 'Insights' | 'Access'
  end?: boolean
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, perm: 'nav.overview', group: 'Plan', end: true },
  { to: '/portfolio', label: 'Portfolio', icon: Briefcase, perm: 'nav.portfolio', group: 'Plan' },
  { to: '/projects', label: 'Projects', icon: FolderKanban, perm: 'nav.projects', group: 'Plan' },
  { to: '/capacity', label: 'Capacity', icon: CalendarRange, perm: 'nav.capacity', group: 'Plan' },
  { to: '/my-work', label: 'My Work', icon: CheckSquare, perm: 'nav.my_work', group: 'Execute' },
  { to: '/timesheets', label: 'Timesheets', icon: Clock, perm: 'nav.timesheets', group: 'Execute' },
  { to: '/finance', label: 'Finance', icon: DollarSign, perm: 'nav.finance', group: 'Insights' },
  { to: '/reports', label: 'Reports', icon: BarChart3, perm: 'nav.reports', group: 'Insights' },
  { to: '/client-portal', label: 'Client Portal', icon: Globe, perm: 'nav.client_portal', group: 'Access' },
  { to: '/admin', label: 'Admin', icon: Settings, perm: 'nav.admin', group: 'Access' },
]

export default function Layout() {
  const { member, organization, role, signOut, switchPersona, backendMode } = useAuth()
  const { data } = useWorkspaceData()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [guideOpen, setGuideOpen] = useState(false)
  const [tick, setTick] = useState(0)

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
  const groups = (['Plan', 'Execute', 'Insights', 'Access'] as const)
    .map((group) => ({ group, items: visibleNav.filter((i) => i.group === group) }))
    .filter((g) => g.items.length > 0)

  const unreadCount = (data?.notifications ?? []).filter((n) => !n.read).length
  const demoPersonas = useMemo(() => (isDemoMode ? workpulseEngine.listDemoPersonas() : []), [data])

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q || !data) return []
    const hits: { type: string; title: string; to: string }[] = []
    for (const p of data.projects) {
      if (p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)) {
        hits.push({ type: 'Project', title: `${p.code} · ${p.name}`, to: `/projects/${p.id}` })
      }
    }
    for (const w of data.work_items) {
      if (w.title.toLowerCase().includes(q)) {
        hits.push({ type: 'Task', title: w.title, to: `/projects/${w.project_id}` })
      }
    }
    for (const m of data.members) {
      if (m.full_name.toLowerCase().includes(q) || m.job_title.toLowerCase().includes(q)) {
        hits.push({ type: 'Person', title: m.full_name, to: '/capacity' })
      }
    }
    return hits.slice(0, 8)
  }, [searchQuery, data])

  const handleGlobalStopTimer = () => {
    if (!member) return
    try {
      workpulseEngine.stopTimerAndSave(member)
      toast.success('Timer saved.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to stop timer')
    }
  }

  const handleGlobalToggleTimer = () => {
    if (!member || !activeTimer) return
    try {
      if (activeTimer.status === 'running') {
        workpulseEngine.pauseTimer(member)
        toast.info('Timer paused.')
      } else {
        workpulseEngine.resumeTimer(member)
        toast.info('Timer resumed.')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Timer update failed')
    }
  }

  const activeTimerProject = activeTimer ? data?.projects.find((p) => p.id === activeTimer.project_id) : null

  return (
    <div className="min-h-screen bg-background text-foreground lg:flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Clean Grouped Sidebar */}
      <aside
        aria-label="Primary Navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-56 flex-col border-r bg-slate-950 text-slate-100 transition-transform lg:static lg:translate-x-0',
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-800 px-3.5">
          <Link to={role === 'client_guest' ? '/client-portal' : role === 'worker' ? '/my-work' : '/'} className="min-w-0">
            <WorkPulseLogo dark size="sm" subtitle={organization?.name} />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white lg:hidden"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-3 overflow-y-auto px-2.5 py-3">
          {groups.map(({ group, items }) => (
            <div key={group} className="space-y-0.5">
              <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                {group}
              </div>
              {items.map((item) => {
                const Icon = item.icon
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setSidebarOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-400',
                        isActive
                          ? 'bg-blue-600 text-white shadow-sm'
                          : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </NavLink>
                )
              })}
            </div>
          ))}

          {role !== 'client_guest' && (
            <div className="pt-1 border-t border-slate-800/80">
              <NavLink
                to="/inbox"
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors',
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                  )
                }
              >
                <span className="flex items-center gap-2.5">
                  <Bell className="h-4 w-4 shrink-0" />
                  <span>Inbox</span>
                </span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            </div>
          )}
        </nav>

        <div className="border-t border-slate-800 p-2.5 space-y-1.5 text-xs">
          <div className="flex items-center justify-between rounded bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-300">
            <span className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-blue-400" />
              {backendMode === 'supabase' ? 'Supabase' : 'Local Engine'}
            </span>
            <span className="h-2 w-2 rounded-full bg-emerald-400" title="Live sync active" />
          </div>
          <div className="flex items-center gap-1">
            <NavLink
              to="/profile"
              onClick={() => setSidebarOpen(false)}
              className="flex flex-1 items-center gap-1.5 rounded px-2 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <UserCircle className="h-3.5 w-3.5" />
              Profile
            </NavLink>
            <NavLink
              to="/privacy"
              onClick={() => setSidebarOpen(false)}
              className="flex flex-1 items-center gap-1.5 rounded px-2 py-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              Ethics
            </NavLink>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <header className="sticky top-0 z-20 flex h-14 flex-wrap items-center justify-between gap-2 border-b bg-card/95 px-3 backdrop-blur sm:px-5">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label={sidebarOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={sidebarOpen}
              onClick={() => setSidebarOpen(!sidebarOpen)}
            >
              <Menu className="h-5 w-5" />
            </Button>

            {role !== 'client_guest' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setSearchOpen(!searchOpen)}
                  className="flex h-8 items-center gap-2 rounded-full border bg-muted/50 px-3 text-xs text-muted-foreground hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <Search className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Search…</span>
                </button>
                {searchOpen && (
                  <div className="absolute left-0 top-10 z-50 w-72 sm:w-80 rounded-lg border bg-card p-2 shadow-lg">
                    <div className="flex items-center gap-2 border-b pb-2">
                      <Search className="h-4 w-4 text-muted-foreground" />
                      <input
                        autoFocus
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Project, task, or person…"
                        className="w-full bg-transparent text-sm outline-none"
                      />
                      <button type="button" onClick={() => { setSearchOpen(false); setSearchQuery('') }} aria-label="Close search">
                        <X className="h-4 w-4 text-muted-foreground" />
                      </button>
                    </div>
                    <div className="mt-1 max-h-60 overflow-y-auto">
                      {searchQuery.trim() === '' ? (
                        <p className="p-2 text-xs text-muted-foreground">Jump anywhere in {organization?.name}.</p>
                      ) : searchResults.length === 0 ? (
                        <p className="p-2 text-xs text-muted-foreground">No matches.</p>
                      ) : (
                        searchResults.map((hit, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => {
                              navigate(hit.to)
                              setSearchOpen(false)
                              setSearchQuery('')
                            }}
                            className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-xs hover:bg-muted"
                          >
                            <span className="font-medium truncate">{hit.title}</span>
                            <span className="ml-2 shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">{hit.type}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <PageGuideButton onClick={() => setGuideOpen(true)} />

            {activeTimer && (
              <div
                className="flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs text-blue-900"
                aria-label="Active persistent timer"
              >
                <span className={cn('h-2 w-2 rounded-full', activeTimer.status === 'running' ? 'animate-pulse bg-blue-600' : 'bg-amber-500')} />
                <span className="hidden max-w-[90px] truncate font-medium md:inline">
                  {activeTimerProject?.code ?? 'Timer'}
                </span>
                <span className="font-mono font-semibold" data-testid="global-timer-clock">
                  {formatDuration(elapsedSeconds)}
                </span>
                <button
                  type="button"
                  onClick={handleGlobalToggleTimer}
                  className="rounded p-0.5 hover:bg-blue-200/60"
                  aria-label={activeTimer.status === 'running' ? 'Pause active timer' : 'Resume active timer'}
                >
                  {activeTimer.status === 'running' ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={handleGlobalStopTimer}
                  className="rounded p-0.5 text-red-700 hover:bg-red-100"
                  aria-label="Stop and save active timer"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                </button>
              </div>
            )}

            {isDemoMode && member && (
              <label className="hidden items-center gap-1.5 text-xs md:flex">
                <select
                  aria-label="Switch demo persona"
                  value={member.id}
                  onChange={(e) => {
                    const nextId = e.target.value
                    switchPersona(nextId)
                    const chosen = demoPersonas.find((p) => p.member.id === nextId)?.member
                    if (chosen) {
                      toast.info(`${chosen.full_name} (${ROLE_LABELS[chosen.role]})`)
                      if (chosen.role === 'client_guest') navigate('/client-portal')
                      else if (chosen.role === 'worker') navigate('/my-work')
                      else navigate('/')
                    }
                  }}
                  className="h-8 max-w-[215px] rounded-full border bg-background px-3 text-xs font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {demoPersonas.map(({ member: m, orgName }) => (
                    <option key={m.id} value={m.id}>
                      {m.full_name} · {ROLE_LABELS[m.role]} ({orgName})
                    </option>
                  ))}
                </select>
              </label>
            )}

            <Button
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 rounded-full text-xs"
              onClick={async () => {
                await signOut()
                navigate('/login')
              }}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Sign out</span>
            </Button>
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-5">
          <PageGuideBanner onOpenGuide={() => setGuideOpen(true)} />
          <Outlet />
        </main>
        <PageGuideModal open={guideOpen} onOpenChange={setGuideOpen} />
      </div>
    </div>
  )
}
