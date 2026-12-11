import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  Bell,
  Briefcase,
  CalendarRange,
  CheckSquare,
  Clock,
  DollarSign,
  FolderKanban,
  Globe,
  HelpCircle,
  LayoutDashboard,
  Lightbulb,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCircle,
  Users,
  X,
} from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'

interface GuideStep {
  title: string
  hint: string
  tryIt?: string
}

interface PageGuideConfig {
  title: string
  tagline: string
  quickBanner: string
  roles: string[]
  icon: typeof LayoutDashboard
  accent: string
  steps: GuideStep[]
  tips: string[]
  visualLegend?: { swatch: string; label: string }[]
  nextStep?: { label: string; to: string }
}

const GUIDE_MAP: Record<string, PageGuideConfig> = {
  '/': {
    title: 'Operations Overview',
    tagline: 'Your real-time executive & delivery command center across the whole organization.',
    quickBanner: 'Click any stage in the 6-step WorkPulse Flow to jump in, or click a red "Needs Attention" pill to resolve a bottleneck.',
    roles: ['Org Owner', 'Admin', 'Delivery Lead', 'Project Manager', 'Finance'],
    icon: LayoutDashboard,
    accent: 'bg-blue-600',
    steps: [
      {
        title: 'Follow the 6-Step Flow Map',
        hint: 'Each tile shows live counts & red alert dots for Intake, Projects, Capacity, Time, Finance, and Client Portal.',
        tryIt: 'Click "3. Capacity" to inspect who is overbooked this week.',
      },
      {
        title: 'Spot Red Overload Bars',
        hint: 'The Workload bar chart compares booked hours against the dashed 40h capacity line for every delivery member.',
        tryIt: 'Notice Wes Carter booked at 52h (red) while Elena has spare room.',
      },
      {
        title: 'Clear "Needs Attention"',
        hint: 'Every exception—overallocations, blocked tasks, schedule conflicts, pending timesheets—links straight to the fix.',
      },
    ],
    tips: [
      'Numbers refresh live across browser tabs without reloading.',
      'Financial gauges only appear for Owner, Admin, Delivery Lead, and Finance roles.',
    ],
    visualLegend: [
      { swatch: 'bg-emerald-500', label: 'Healthy / On Track' },
      { swatch: 'bg-amber-500', label: 'At Risk / Action Needed' },
      { swatch: 'bg-red-600', label: 'Overloaded / Blocked' },
    ],
    nextStep: { label: 'Next: Triage Intake Funnel', to: '/portfolio' },
  },
  '/portfolio': {
    title: 'Portfolio & Intake',
    tagline: 'Capture incoming work, prioritize with clients, and launch projects using templates.',
    quickBanner: 'Click a stage in the 4-step Funnel to filter requests, then click "Convert to Project" on any Approved request to auto-create milestones & tasks.',
    roles: ['Org Owner', 'Admin', 'Delivery Lead', 'Project Manager'],
    icon: Briefcase,
    accent: 'bg-sky-600',
    steps: [
      {
        title: 'Submit or Triage Requests',
        hint: 'Use "+ New Request" to capture scope, budget, billing model, and desired dates, then move its status dropdown.',
      },
      {
        title: 'Convert Approved Requests',
        hint: 'Clicking "Convert to Project" applies the selected Project Template—seeding phases, chained milestones, tasks, and capacity demand.',
        tryIt: 'Convert "Helion Substation Predictive Alerts" to see a full project created automatically.',
      },
      {
        title: 'Review Clients & Portfolios',
        hint: 'Switch to Clients or Portfolios tabs to see budget charts, portal status, and health gauges per program.',
      },
    ],
    tips: [
      'Left colored card borders indicate priority: Red = Critical, Amber = High, Blue = Medium.',
      'Leave "Initial Lead" blank during conversion to create an Unstaffed Role Placeholder in Capacity.',
    ],
    visualLegend: [
      { swatch: 'bg-red-600', label: 'Critical Priority' },
      { swatch: 'bg-amber-500', label: 'High Priority' },
      { swatch: 'bg-blue-500', label: 'Medium Priority' },
    ],
    nextStep: { label: 'Next: Explore Projects Hub', to: '/projects' },
  },
  '/projects': {
    title: 'Projects Hub',
    tagline: 'One source of truth rendered as Visual Cards, Kanban Board, Gantt Timeline, or Table.',
    quickBanner: 'Toggle Cards / Board / Timeline / List in the top-right, save filter presets with the bookmark icon, or click any project to open its 6-tab Workspace.',
    roles: ['All Internal Roles'],
    icon: FolderKanban,
    accent: 'bg-indigo-600',
    steps: [
      {
        title: 'Switch Views Effortlessly',
        hint: 'Cards show delivery rings & budgets; Board lets PMs move project stages; Timeline compares current vs baseline bars.',
        tryIt: 'Click "Timeline" to see solid schedule bars against dashed baselines & milestone diamonds.',
      },
      {
        title: 'Filter & Bookmark Views',
        hint: 'Filter by Client, Health, or Status, enter a name, and click the Bookmark button to save a 1-click preset.',
      },
      {
        title: 'Dive Into Any Project',
        hint: 'Click any project title or card to open its 6-tab workspace (Delivery, Schedule, Team, Time, Budget, Activity).',
      },
    ],
    tips: [
      'A "slipped" target date means the current end date moved past the original baseline.',
      'Projects with "Client Portal" enabled only expose items explicitly marked published.',
    ],
    visualLegend: [
      { swatch: 'bg-blue-600', label: 'Current Schedule Bar' },
      { swatch: 'border border-dashed border-slate-500 bg-slate-200', label: 'Baseline Schedule' },
      { swatch: 'bg-slate-900 rotate-45', label: 'Milestone Gate' },
    ],
    nextStep: { label: 'Next: Balance Team Capacity', to: '/capacity' },
  },
  '/project-workspace': {
    title: 'Project Workspace',
    tagline: '6 connected tabs to plan, deliver, track time, monitor margin, and update clients.',
    quickBanner: 'Use Delivery & Schedule for execution, Team & Time for effort tracking, Budget for margin math, and Activity to publish Client Portal updates.',
    roles: ['All Internal Roles (Budget scoped to Finance/Leads)'],
    icon: FolderKanban,
    accent: 'bg-indigo-600',
    steps: [
      {
        title: 'Delivery & Schedule',
        hint: 'Click any task card to check subtasks, @mention teammates, or update status. Check Schedule for Milestone Roadmap & dependency conflicts.',
      },
      {
        title: 'Team & Time',
        hint: 'See named allocations vs amber unstaffed placeholders, plus contributor logged vs approved hours charts.',
      },
      {
        title: 'Budget & Client Publishing',
        hint: 'Review Budget Burn, Forecast Margin, and the Hours Funnel. In Activity, check "Publish explicitly to Client Portal" to share updates.',
      },
    ],
    tips: [
      'Mentioning @FirstName in a task comment sends an instant alert to that teammate’s Inbox.',
      'Optimistic versioning (rev v1, v2…) prevents silent overwrites when two people edit concurrently.',
    ],
    nextStep: { label: 'Next: Open Capacity Planner', to: '/capacity' },
  },
  '/capacity': {
    title: 'Capacity & Scenario Planner',
    tagline: 'Visual resource grid with isolated "what-if" scenario modeling before committing changes.',
    quickBanner: 'Click any booking pill to edit/reassign on the right, or select a Draft Scenario at the top to test changes without affecting the live schedule.',
    roles: ['Delivery Lead', 'Project Manager', 'Admin', 'Org Owner (Workers view-only)'],
    icon: CalendarRange,
    accent: 'bg-violet-600',
    steps: [
      {
        title: 'Read Load Bars & Patterns',
        hint: 'Every cell shows booked/available hours + a meter bar. Red diagonal stripes flag >100% overload; gray hatch shows PTO/holidays.',
      },
      {
        title: 'Reassign or Staff Placeholders',
        hint: 'Click a booking pill to adjust hours/assignee in the Inspector, or open the "Unstaffed" tab to assign open roles.',
        tryIt: 'Toggle between People view and Projects view to see milestone diamonds alongside bookings.',
      },
      {
        title: 'Model & Publish a Draft Scenario',
        hint: 'Choose a Draft Scenario from the top dropdown (or create one), review cost & date deltas, then click "Publish Scenario to Live Plan".',
        tryIt: 'Select "Draft: Q1 Rebalance" to watch Wes’s overload clear and forecast cost drop.',
      },
    ],
    tips: [
      'Draft scenario edits stay 100% isolated from workers until a Delivery Lead or Admin publishes.',
      'Publishing automatically updates live bookings, records publish history, and notifies affected staff.',
    ],
    visualLegend: [
      { swatch: 'wp-pattern-overallocated border border-red-400', label: 'Overallocated (>100%)' },
      { swatch: 'wp-pattern-pto border border-slate-400', label: 'PTO / Holiday' },
      { swatch: 'wp-pattern-placeholder border border-amber-400', label: 'Unstaffed Placeholder' },
      { swatch: 'wp-pattern-soft border border-dashed border-blue-400', label: 'Soft Booking' },
    ],
    nextStep: { label: 'Next: Try Worker Home & Timer', to: '/my-work' },
  },
  '/my-work': {
    title: 'My Work (Worker Home)',
    tagline: 'Focused execution home with a self-initiated timer that survives page reloads.',
    quickBanner: 'Start the persistent timer (or click Track on any task), update task statuses, flag blockers for your PM, and submit your weekly timesheet.',
    roles: ['Worker', 'Project Manager', 'Delivery Lead'],
    icon: CheckSquare,
    accent: 'bg-blue-600',
    steps: [
      {
        title: 'Run the Persistent Timer',
        hint: 'Pick a project/task and click Start. The live timer pill stays in the header across pages and survives full browser reloads.',
        tryIt: 'Start the timer, reload the browser tab, and watch it keep ticking accurately.',
      },
      {
        title: 'Update Tasks & Flag Blockers',
        hint: 'Switch task statuses inline or click the red octagon icon on a task to flag a blocker (immediately notifies the Project Manager).',
      },
      {
        title: 'Check Schedule & Submit Week',
        hint: 'See your published allocations on the right and submit your week once hours are logged.',
      },
    ],
    tips: [
      'Only one timer can run at a time—protecting against accidental overlapping entries.',
      'WorkPulse never takes screenshots, keystrokes, or spy scores; all time is self-initiated.',
    ],
    nextStep: { label: 'Next: Review Weekly Timesheets', to: '/timesheets' },
  },
  '/timesheets': {
    title: 'Timesheets & Approvals',
    tagline: 'Weekly time ledger with manual entries, audited corrections, and locked approvals.',
    quickBanner: 'Review your Mon–Sun bar chart, log missed time manually, correct draft entries with an audit reason, or approve team weeks in Reviewer Queue.',
    roles: ['All Internal Roles (Reviewer Queue for PM / Lead / Finance / Admin)'],
    icon: Clock,
    accent: 'bg-amber-600',
    steps: [
      {
        title: 'Add Missed Time Manually',
        hint: 'Forgot to run a timer? Click "+ Add Missed Time Manually" to record date, minutes, billable code, and notes.',
      },
      {
        title: 'Correct With Revision History',
        hint: 'Click "Correct" on any draft or returned entry—WorkPulse logs previous vs new duration and your reason for full transparency.',
      },
      {
        title: 'Review, Return, or Approve & Lock',
        hint: 'In Reviewer Queue, reviewers can Return with required feedback or Approve & Lock. Approved entries cannot be silently altered.',
      },
    ],
    tips: [
      'Approved timesheets immediately roll into Finance Actual Approved Cost and Billable Value.',
      'Delivery Leads and Finance Reviewers can explicitly Reopen an approved sheet with an audit reason.',
    ],
    visualLegend: [
      { swatch: 'bg-blue-600', label: 'Standard Day (≤8h)' },
      { swatch: 'bg-amber-500', label: 'Heavy Day (>8h)' },
      { swatch: 'bg-emerald-600', label: 'Approved & Locked' },
    ],
    nextStep: { label: 'Next: Inspect Finance & Margins', to: '/finance' },
  },
  '/finance': {
    title: 'Commercial Finance',
    tagline: 'Fixed-fee & T&M budgets, rate cards, transparent margin math, and CSV exports.',
    quickBanner: 'Click any row in the Project Financial Ledger to expand its exact calculation formula, manage Role Rate Cards, or export finance-ready CSVs.',
    roles: ['Org Owner', 'Admin', 'Delivery Lead', 'Finance Reviewer'],
    icon: DollarSign,
    accent: 'bg-emerald-600',
    steps: [
      {
        title: 'Read Portfolio Gauges & Charts',
        hint: 'Compare Contract Budget, Approved Cost, and Forecast Margin across projects, plus Fixed-Fee vs T&M Contract Mix.',
      },
      {
        title: 'Expand Any Project Derivation',
        hint: 'Click a project row to reveal the exact formula separating Estimated, Logged, Approved, and Billable hours & dollars.',
        tryIt: 'Click HLN-201 in the ledger to inspect its live cost & margin breakdown.',
      },
      {
        title: 'Manage Rates & Export CSVs',
        hint: 'Add org default or project override rate cards, and download Approved Time Ledger or Project P&L CSV files.',
      },
    ],
    tips: [
      'Workers and Client Guests are strictly blocked from viewing internal cost rates or margins.',
      'Only entries inside Approved (Locked) timesheets count toward Billable Approved Value.',
    ],
    nextStep: { label: 'Next: Drill Into Reports', to: '/reports' },
  },
  '/reports': {
    title: 'Portfolio Reports',
    tagline: 'Truthful delivery cohorts, utilization, milestones, and click-to-drill-down records.',
    quickBanner: 'Click any of the top radial gauge cards to drill down into the exact underlying tasks, switch report tabs, or export the filtered dataset to CSV.',
    roles: ['All Internal Roles (Budget tab Finance-scoped)'],
    icon: BarChart3,
    accent: 'bg-blue-700',
    steps: [
      {
        title: 'Understand Truthful Cohorts',
        hint: 'WorkPulse explicitly separates Tasks Completed in Period (by completed_at), Created-Cohort Rate (created in period), and Outstanding as of End Date.',
        tryIt: 'Click the "Tasks Completed in Period" ring card to inspect the exact task list.',
      },
      {
        title: 'Explore Charts Across Tabs',
        hint: 'Switch between Milestones (donut), Overdue Work, Utilization (grouped % bars), Time Breakdown, and Budget Variance.',
      },
      {
        title: 'Save Presets & Export CSV',
        hint: 'Combine Period + Client + Team + Project filters, bookmark them, or click "Export Current Report CSV".',
      },
    ],
    tips: [
      'Utilization measures capacity balance across teams—never an employee surveillance score.',
    ],
    nextStep: { label: 'Next: Preview Client Portal', to: '/client-portal' },
  },
  '/client-portal': {
    title: 'Client Delivery Portal',
    tagline: 'Strict client-scoped view displaying only explicitly published milestones & updates.',
    quickBanner: 'Clients see only published milestones, deliverables, updates, and approved billable effort—internal margins, cost rates, and other clients stay completely hidden.',
    roles: ['Client Guest (Previewable by Admin / Lead / PM)'],
    icon: Globe,
    accent: 'bg-emerald-700',
    steps: [
      {
        title: 'Track the Milestone Roadmap',
        hint: 'Each published project shows a visual Milestone Stepper (Completed ✓, At Risk ⚠, Upcoming) and completion ring.',
      },
      {
        title: 'Review Published Updates & Deliverables',
        hint: 'Only status updates and tasks explicitly checked "Publish to Client Portal" inside Project Workspace appear here.',
      },
      {
        title: 'Verify Isolation as a Client Guest',
        hint: 'Switch the top Session picker to "Claire Vance · Client Guest" to confirm Finance, Capacity, Admin, and internal projects vanish.',
      },
    ],
    tips: [
      'Unpublished projects for the same client (like internal pre-sales spikes) are filtered out at the backend policy layer.',
    ],
    nextStep: { label: 'Back to Operations Overview', to: '/' },
  },
  '/admin': {
    title: 'Workspace Administration',
    tagline: 'Manage org members, authorized invitations, teams, settings, audit logs & diagnostics.',
    quickBanner: 'Invite teammates with exact roles & teams, manage org settings/holidays, review the immutable Audit Log, or test controlled 503 save failures in Diagnostics.',
    roles: ['Org Owner', 'Admin (Audit tab also viewable by Finance)'],
    icon: Settings,
    accent: 'bg-slate-800',
    steps: [
      {
        title: 'Send Authorized Invitations',
        hint: 'Open Invitations to create role- and team-scoped invite links (including Client Guest invites scoped to one client).',
      },
      {
        title: 'Manage Directory & Holidays',
        hint: 'Change roles, move members between teams, revoke access, or add company holidays that auto-update Capacity.',
      },
      {
        title: 'Audit History & Diagnostics',
        hint: 'Inspect every sensitive action in Audit Log, export a tenant JSON backup, or test the one-shot 503 failure toggle.',
      },
    ],
    tips: [
      'Public /signup always creates a brand-new isolated organization—nobody can self-assign Admin or Manager in your org.',
    ],
  },
  '/inbox': {
    title: 'Operational Inbox',
    tagline: 'Color-coded operational alerts linked straight to the underlying record.',
    quickBanner: 'Scan alerts by icon color (Red = blocker, Violet = schedule change, Green = approval) and click "Open →" to jump right to the record.',
    roles: ['All Internal Roles'],
    icon: Bell,
    accent: 'bg-blue-600',
    steps: [
      { title: 'Spot New Alerts by Color', hint: 'Unread alerts show a blue dot and colored category icon.' },
      { title: 'Jump Directly to Work', hint: 'Click "Open →" to navigate straight to the project, task, or timesheet.' },
      { title: 'Clear Your Queue', hint: 'Click "Mark all read" once reviewed.' },
    ],
    tips: ['Published capacity scenarios, @mentions, blockers, and timesheet decisions automatically generate inbox alerts.'],
  },
  '/profile': {
    title: 'Profile & Planned Time Off',
    tagline: 'Keep your profile, working timezone, and PTO aligned with team capacity.',
    quickBanner: 'Update your details or add planned PTO—time off immediately reduces your available hours in the Capacity Planner.',
    roles: ['All Roles'],
    icon: UserCircle,
    accent: 'bg-indigo-600',
    steps: [
      { title: 'Update Profile Details', hint: 'Keep your display name, job title, and timezone accurate.' },
      { title: 'Record Planned PTO', hint: 'Log upcoming vacations or offsites so leads never double-book you.' },
      { title: 'Check Weekly Target', hint: 'Your header ring shows your configured weekly capacity.' },
    ],
    tips: ['PTO appears as gray hatched shading directly on your Capacity Planner row.'],
  },
  '/privacy': {
    title: 'Privacy & Ethical Operations',
    tagline: 'Operational evidence without employee surveillance.',
    quickBanner: 'WorkPulse records only self-initiated timers and delivery outcomes—never screenshots, keystrokes, webcam feeds, or surveillance scores.',
    roles: ['All Roles'],
    icon: ShieldCheck,
    accent: 'bg-emerald-700',
    steps: [
      { title: 'Transparent Time Logging', hint: 'Time is only captured when you start a timer or add a manual entry.' },
      { title: 'Strict Role & Tenant Isolation', hint: 'Organizations are completely isolated; financial rates and internal notes stay role-gated.' },
      { title: 'Audited Changes Only', hint: 'Time corrections, timesheet reopens, and scenario publishes keep a visible trail.' },
    ],
    tips: ['Hours logged inform staffing and billing—they are never used as a standalone productivity score.'],
  },
}

const FULL_TOUR = [
  { num: '1', label: 'Intake & Portfolio', hint: 'Approve client requests & convert via templates', to: '/portfolio', color: 'bg-sky-600' },
  { num: '2', label: 'Projects & Workspace', hint: 'Cards, Board, Timeline, Milestones & Tasks', to: '/projects', color: 'bg-indigo-600' },
  { num: '3', label: 'Capacity & Scenarios', hint: 'Fix overloads in an isolated draft, then publish', to: '/capacity', color: 'bg-violet-600' },
  { num: '4', label: 'My Work & Timesheets', hint: 'Reload-safe timer, manual time & locked approvals', to: '/my-work', color: 'bg-amber-600' },
  { num: '5', label: 'Finance & Reports', hint: 'Margin math, rate cards, CSV exports & drill-down', to: '/finance', color: 'bg-emerald-600' },
  { num: '6', label: 'Client Portal', hint: 'Published-only roadmap & updates for clients', to: '/client-portal', color: 'bg-slate-800' },
]

const ROLE_SUMMARY = [
  { role: 'Org Owner / Admin', desc: 'Full workspace setup, invites, teams, settings & audit logs' },
  { role: 'Delivery Lead', desc: 'Portfolio intake, capacity scenarios, publishing & margins' },
  { role: 'Project Manager', desc: 'Projects, milestones, tasks, staffing & timesheet review' },
  { role: 'Worker', desc: 'My Work tasks, persistent timer, own timesheets & PTO' },
  { role: 'Finance Reviewer', desc: 'Budgets, rate cards, CSV exports & reopening timesheets' },
  { role: 'Client Guest', desc: 'Client Portal ONLY—explicitly published milestones & updates' },
]

const BANNER_DISMISS_KEY = 'workpulse_guide_banner_hidden_v1'

function useCurrentGuide(): PageGuideConfig {
  const location = useLocation()
  const matchedKey = location.pathname.startsWith('/projects/')
    ? '/project-workspace'
    : GUIDE_MAP[location.pathname]
      ? location.pathname
      : '/'
  return GUIDE_MAP[matchedKey]
}

export function PageGuideBanner({ onOpenGuide }: { onOpenGuide: () => void }) {
  const cfg = useCurrentGuide()
  const [hidden, setHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem(BANNER_DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })

  if (hidden) return null

  return (
    <div className="mb-3 flex items-center justify-between gap-2 rounded-lg border border-blue-200/80 bg-blue-50/60 px-3 py-1.5 text-xs text-blue-950">
      <div className="flex items-center gap-2 min-w-0">
        <Lightbulb className="h-3.5 w-3.5 shrink-0 text-blue-600" />
        <span className="truncate sm:whitespace-normal">
          <strong className="font-semibold">{cfg.title}:</strong> {cfg.quickBanner}
        </span>
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onOpenGuide}
          className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-blue-700 border border-blue-200 hover:bg-blue-100 whitespace-nowrap"
        >
          How-to →
        </button>
        <button
          type="button"
          aria-label="Hide quick guide banner"
          onClick={() => {
            setHidden(true)
            try { localStorage.setItem(BANNER_DISMISS_KEY, '1') } catch { /* ignore */ }
          }}
          className="rounded p-0.5 text-blue-700/70 hover:bg-blue-100 hover:text-blue-950"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

export function PageGuideModal({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const cfg = useCurrentGuide()
  const [mode, setMode] = useState<'page' | 'tour'>('page')
  const Icon = cfg.icon

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl max-h-[88vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center gap-3 pr-6">
            <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white shadow-sm ${cfg.accent}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-base">{mode === 'page' ? cfg.title : 'WorkPulse Platform Tour & Roles'}</DialogTitle>
              <p className="text-xs text-muted-foreground">
                {mode === 'page' ? cfg.tagline : 'How work flows end-to-end and what each role can access.'}
              </p>
            </div>
          </div>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1 text-xs">
          <button
            type="button"
            onClick={() => setMode('page')}
            className={`rounded-md py-1.5 font-medium transition ${mode === 'page' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}
          >
            This Page Guide
          </button>
          <button
            type="button"
            onClick={() => setMode('tour')}
            className={`flex items-center justify-center gap-1 rounded-md py-1.5 font-medium transition ${mode === 'tour' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground'}`}
          >
            <Sparkles className="h-3.5 w-3.5 text-blue-600" /> Full Tour &amp; Roles
          </button>
        </div>

        {mode === 'page' ? (
          <div className="space-y-4 text-xs">
            {/* Roles Pill Strip */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted-foreground">
                <Users className="h-3.5 w-3.5" /> Used by:
              </span>
              {cfg.roles.map((r) => (
                <span key={r} className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                  {r}
                </span>
              ))}
            </div>

            {/* 3 Visual Action Steps */}
            <div className="space-y-2">
              {cfg.steps.map((s, idx) => (
                <div key={s.title} className="flex items-start gap-3 rounded-xl border bg-background p-3">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white ${cfg.accent}`}>
                    {idx + 1}
                  </span>
                  <div className="space-y-1">
                    <div className="font-bold text-foreground">{s.title}</div>
                    <div className="text-muted-foreground leading-relaxed">{s.hint}</div>
                    {s.tryIt && (
                      <div className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-1 text-[11px] font-medium text-blue-900 border border-blue-200/70">
                        <Sparkles className="h-3 w-3 shrink-0 text-blue-600" /> Try it: {s.tryIt}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Visual Key / Legend */}
            {cfg.visualLegend && (
              <div className="rounded-xl border bg-muted/40 p-3 space-y-2">
                <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Visual Key</div>
                <div className="flex flex-wrap gap-3">
                  {cfg.visualLegend.map((item) => (
                    <span key={item.label} className="inline-flex items-center gap-1.5 text-[11px] font-medium">
                      <span className={`inline-block h-3 w-3 rounded-sm ${item.swatch}`} />
                      {item.label}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Good-to-Know Tips */}
            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-950">
                <Lightbulb className="h-3.5 w-3.5 text-amber-600" /> Good to know
              </div>
              <ul className="space-y-1 text-[11px] text-amber-950/90">
                {cfg.tips.map((tip) => (
                  <li key={tip}>• {tip}</li>
                ))}
              </ul>
            </div>

            <div className="flex items-center justify-between pt-1">
              <Button type="button" variant="ghost" size="sm" className="text-xs" onClick={() => onOpenChange(false)}>
                Close
              </Button>
              {cfg.nextStep && (
                <Button asChild size="sm" className="gap-1.5 text-xs" onClick={() => onOpenChange(false)}>
                  <Link to={cfg.nextStep.to}>
                    {cfg.nextStep.label} <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">6-Step Operational Flow</div>
              {FULL_TOUR.map((t) => (
                <Link
                  key={t.num}
                  to={t.to}
                  onClick={() => onOpenChange(false)}
                  className="group flex items-center justify-between gap-3 rounded-xl border bg-background p-2.5 transition hover:border-blue-400 hover:bg-blue-50/30"
                >
                  <div className="flex items-center gap-3">
                    <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-bold text-white ${t.color}`}>
                      {t.num}
                    </span>
                    <div>
                      <div className="font-bold text-foreground">{t.label}</div>
                      <div className="text-[11px] text-muted-foreground">{t.hint}</div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground group-hover:translate-x-0.5 group-hover:text-blue-600" />
                </Link>
              ))}
            </div>

            <div className="space-y-2 border-t pt-3">
              <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Role Cheat Sheet (Switch via top Session picker)</div>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {ROLE_SUMMARY.map((r) => (
                  <div key={r.role} className="rounded-lg border bg-muted/30 p-2">
                    <div className="font-bold text-foreground">{r.role}</div>
                    <div className="text-[11px] text-muted-foreground">{r.desc}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}

export function PageGuideButton({ onClick }: { onClick: () => void }) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      className="h-8 gap-1.5 rounded-full border-blue-200 bg-blue-50/70 px-2.5 text-xs font-medium text-blue-800 hover:bg-blue-100 hover:text-blue-900"
      aria-label="Open How-To Guide"
    >
      <HelpCircle className="h-3.5 w-3.5" />
      <span className="hidden sm:inline">Guide</span>
    </Button>
  )
}
