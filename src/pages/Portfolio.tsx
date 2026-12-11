import { useState, type FormEvent, useEffect } from 'react'
import { Link, useNavigate, useLocation } from 'react-router-dom'
import {
  ArrowRight,
  ArrowRightCircle,
  Briefcase,
  Building,
  Calendar,
  FolderPlus,
  Globe,
  Layers,
  Plus,
} from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { hasPermission } from '@/lib/domain/permissions'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { addDaysIso, getMondayOfWeek } from '@/lib/domain/capacity'
import { BillingModelBadge, formatCurrency, PriorityBadge } from '@/components/StatusPrimitives'
import { AvatarChip, HorizontalMeter, RadialGauge } from '@/components/VisualPrimitives'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { BillingModel, IntakeRequest, Priority } from '@/types'

const PRIORITY_ACCENT: Record<Priority, string> = {
  critical: 'border-l-red-600',
  high: 'border-l-amber-500',
  medium: 'border-l-blue-500',
  low: 'border-l-slate-300',
}

export default function Portfolio() {
  const { member, role } = useAuth()
  const { data } = useWorkspaceData()
  const navigate = useNavigate()
  const location = useLocation()
  const [tab, setTab] = useState<'intake' | 'clients' | 'portfolios'>(location.pathname.startsWith('/intake') ? 'intake' : 'portfolios')
  const [statusFilter, setStatusFilter] = useState<string>('all')

  // New intake dialog
  const [newIntakeOpen, setNewIntakeOpen] = useState(() => new URLSearchParams(location.search).get('new') === '1')
  useEffect(() => {
    setTab(location.pathname.startsWith('/intake') ? 'intake' : 'portfolios')
    if (new URLSearchParams(location.search).get('new') === '1') setNewIntakeOpen(true)
  }, [location.pathname, location.search])
  const [intakeTitle, setIntakeTitle] = useState('')
  const [intakeSummary, setIntakeSummary] = useState('')
  const [intakeClientId, setIntakeClientId] = useState('')
  const [intakePortfolioId, setIntakePortfolioId] = useState('')
  const [intakePriority, setIntakePriority] = useState<Priority>('high')
  const [intakeBudget, setIntakeBudget] = useState('85000')
  const [intakeBilling, setIntakeBilling] = useState<BillingModel>('time_and_materials')
  const [intakeTemplateId, setIntakeTemplateId] = useState('')

  // Convert intake modal
  const [converting, setConverting] = useState<IntakeRequest | null>(null)
  const [convertTeamId, setConvertTeamId] = useState('')
  const [convertAssigneeId, setConvertAssigneeId] = useState('')
  const [convertWeeklyHours, setConvertWeeklyHours] = useState('24')
  const [convertClientVisible, setConvertClientVisible] = useState(false)

  // New client dialog
  const [newClientOpen, setNewClientOpen] = useState(false)
  const [clientName, setClientName] = useState('')
  const [clientCode, setClientCode] = useState('')
  const [clientIndustry, setClientIndustry] = useState('')
  const [clientContact, setClientContact] = useState('')
  const [clientEmail, setClientEmail] = useState('')

  if (!data || !member) return null

  const canTriage = hasPermission(role, 'intake.triage')
  const canConvert = hasPermission(role, 'intake.convert')
  const canCreateProject = hasPermission(role, 'project.create')

  const filteredIntakes = data.intake_requests.filter((r) => statusFilter === 'all' || r.status === statusFilter)
  const deliveryMembers = data.members.filter((m) => m.active && m.role !== 'client_guest')

  const openPipeline = data.intake_requests.filter((r) => r.status !== 'converted' && r.status !== 'rejected')
  const pipelineBudget = openPipeline.reduce((s, r) => s + r.estimated_budget, 0)
  const approvedReady = data.intake_requests.filter((r) => r.status === 'approved').length

  const clientBudgetChart = data.clients.map((c) => {
    const projBudget = data.projects.filter((p) => p.client_id === c.id).reduce((s, p) => s + p.budget_amount, 0)
    const inqBudget = openPipeline.filter((r) => r.client_id === c.id).reduce((s, r) => s + r.estimated_budget, 0)
    return { code: c.code, name: c.name, active: projBudget, pipeline: inqBudget }
  })

  const handleCreateIntake = (e: FormEvent) => {
    e.preventDefault()
    try {
      const start = addDaysIso(getMondayOfWeek(new Date()), 7)
      const end = addDaysIso(start, 49)
      workpulseEngine.createIntakeRequest(member, {
        title: intakeTitle,
        summary: intakeSummary,
        client_id: intakeClientId || data.clients[0]?.id || '',
        portfolio_id: intakePortfolioId || data.portfolios[0]?.id || '',
        requester_name: member.full_name,
        priority: intakePriority,
        estimated_budget: Number(intakeBudget) || 0,
        billing_model: intakeBilling,
        desired_start_date: start,
        desired_end_date: end,
        template_id: intakeTemplateId || data.templates[0]?.id || null,
      })
      toast.success('Intake request added.')
      setNewIntakeOpen(false)
      setIntakeTitle('')
      setIntakeSummary('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create intake request')
    }
  }

  const handleConvert = (e: FormEvent) => {
    e.preventDefault()
    if (!converting) return
    try {
      const result = workpulseEngine.convertIntakeToProject(member, converting.id, {
        team_id: convertTeamId || data.teams[0]?.id || null,
        assign_member_id: convertAssigneeId || null,
        weekly_hours: Number(convertWeeklyHours) || 24,
        client_visible: convertClientVisible,
      })
      toast.success(`Created ${result.project.code} (${result.milestones.length} milestones).`)
      setConverting(null)
      navigate(`/projects/${result.project.id}`)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Conversion failed')
    }
  }

  const handleCreateClient = (e: FormEvent) => {
    e.preventDefault()
    try {
      workpulseEngine.createClient(member, {
        name: clientName,
        code: clientCode,
        industry: clientIndustry,
        primary_contact_name: clientContact,
        primary_contact_email: clientEmail,
        portal_enabled: true,
      })
      toast.success(`Client "${clientName}" added.`)
      setNewClientOpen(false)
      setClientName('')
      setClientCode('')
      setClientIndustry('')
      setClientContact('')
      setClientEmail('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to create client')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold tracking-tight">Portfolio &amp; Intake</h1>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => setNewIntakeOpen(true)} className="h-8 gap-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> New Request
          </Button>
          {canCreateProject && (
            <Button size="sm" variant="outline" onClick={() => setNewClientOpen(true)} className="h-8 gap-1.5 text-xs">
              <Building className="h-3.5 w-3.5" /> Add Client
            </Button>
          )}
        </div>
      </div>

      {/* Visual Summary Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <RadialGauge value={approvedReady} max={Math.max(1, openPipeline.length)} size={54} color="#10b981" centerLabel={`${approvedReady}`} subLabel="ready" />
            <div>
              <div className="text-xs text-muted-foreground">Pipeline Value</div>
              <div className="font-mono text-lg font-bold">{formatCurrency(pipelineBudget)}</div>
              <div className="text-[11px] text-muted-foreground">{openPipeline.length} open requests</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Building className="h-6 w-6" /></div>
            <div>
              <div className="text-xs text-muted-foreground">Clients</div>
              <div className="font-mono text-lg font-bold">{data.clients.length}</div>
              <div className="text-[11px] text-emerald-700">{data.clients.filter((c) => c.portal_enabled).length} portal active</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Layers className="h-6 w-6" /></div>
            <div>
              <div className="text-xs text-muted-foreground">Portfolios</div>
              <div className="font-mono text-lg font-bold">{data.portfolios.length}</div>
              <div className="text-[11px] text-muted-foreground">{data.projects.length} total projects</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><Briefcase className="h-6 w-6" /></div>
            <div>
              <div className="text-xs text-muted-foreground">Templates</div>
              <div className="font-mono text-lg font-bold">{data.templates.length}</div>
              <div className="text-[11px] text-muted-foreground">Auto-seed schedules</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
        <div className="flex gap-1" role="tablist">
          {([
            ['intake', `Intake Funnel (${data.intake_requests.length})`],
            ['clients', `Clients (${data.clients.length})`],
            ['portfolios', `Portfolios (${data.portfolios.length})`],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                tab === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab === 'intake' && statusFilter !== 'all' && (
          <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setStatusFilter('all')}>
            Show All Stages
          </Button>
        )}
      </div>

      {/* TAB: INTAKE */}
      {tab === 'intake' && (
        <div className="space-y-4">
          {/* Interactive 4-Stage Visual Intake Funnel */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([
              ['new', '1. New', 'border-slate-300 bg-slate-50 text-slate-900'],
              ['triaging', '2. Triaging', 'border-amber-300 bg-amber-50 text-amber-950'],
              ['approved', '3. Approved', 'border-emerald-300 bg-emerald-50 text-emerald-950'],
              ['converted', '4. Converted', 'border-blue-300 bg-blue-50 text-blue-950'],
            ] as const).map(([st, label, cls], idx) => {
              const count = data.intake_requests.filter((r) => r.status === st).length
              const active = statusFilter === st
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(active ? 'all' : st)}
                  className={`relative flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${cls} ${active ? 'ring-2 ring-blue-600' : 'hover:shadow-sm'}`}
                >
                  <div>
                    <div className="text-[11px] font-semibold opacity-80">{label}</div>
                    <div className="font-mono text-xl font-bold">{count}</div>
                  </div>
                  {idx < 3 && <ArrowRight className="h-4 w-4 opacity-40" />}
                </button>
              )
            })}
          </div>

          {/* Visual 2-Column Request Cards */}
          <div className="grid gap-3 md:grid-cols-2">
            {filteredIntakes.map((req) => {
              const client = data.clients.find((c) => c.id === req.client_id)
              const tpl = data.templates.find((t) => t.id === req.template_id)
              const owner = data.members.find((m) => m.id === req.owner_id)
              return (
                <Card key={req.id} className={`border-l-4 ${PRIORITY_ACCENT[req.priority]} transition hover:shadow-sm`}>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <PriorityBadge priority={req.priority} />
                          <span className="rounded-full border bg-muted px-2 py-0.5 text-[10px] font-bold uppercase">
                            {req.status}
                          </span>
                          <BillingModelBadge model={req.billing_model} />
                        </div>
                        <h3 className="text-sm font-bold leading-snug">{req.title}</h3>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono text-base font-bold text-foreground">{formatCurrency(req.estimated_budget)}</div>
                        <div className="text-[10px] text-muted-foreground">{client?.code ?? 'INT'}</div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/40 px-2.5 py-2 text-[11px]">
                      <span className="inline-flex items-center gap-1 font-mono text-muted-foreground">
                        <Calendar className="h-3.5 w-3.5 text-blue-600" /> {req.desired_start_date} → {req.desired_end_date}
                      </span>
                      {tpl && (
                        <span className="rounded bg-white px-1.5 py-0.5 font-medium text-slate-700 border">
                          {tpl.name.split('(')[0].trim()}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      {owner ? (
                        <AvatarChip name={owner.full_name} size="xs" />
                      ) : (
                        <span className="text-[11px] text-amber-700 font-medium">Unassigned owner</span>
                      )}

                      <div className="flex items-center gap-1.5">
                        {canTriage && req.status !== 'converted' && (
                          <select
                            aria-label={`Change status for ${req.title}`}
                            value={req.status}
                            onChange={(e) => {
                              try {
                                workpulseEngine.triageIntakeRequest(member, req.id, { status: e.target.value as IntakeRequest['status'] })
                                toast.success(`Moved to ${e.target.value}`)
                              } catch (err) {
                                toast.error(err instanceof Error ? err.message : 'Update failed')
                              }
                            }}
                            className="h-7 rounded-md border bg-background px-2 text-[11px] font-medium"
                          >
                            <option value="new">New</option>
                            <option value="triaging">Triaging</option>
                            <option value="approved">Approved</option>
                            <option value="rejected">Rejected</option>
                          </select>
                        )}

                        {canConvert && req.status === 'approved' && !req.converted_project_id && (
                          <Button
                            size="sm"
                            className="h-7 gap-1 text-xs"
                            onClick={() => {
                              setConverting(req)
                              setConvertTeamId(data.teams[0]?.id ?? '')
                              setConvertAssigneeId(deliveryMembers.find((m) => m.role === 'worker')?.id ?? '')
                            }}
                          >
                            <FolderPlus className="h-3.5 w-3.5" /> Convert to Project
                          </Button>
                        )}

                        {req.converted_project_id && (
                          <Button asChild size="sm" variant="outline" className="h-7 gap-1 text-xs">
                            <Link to={`/projects/${req.converted_project_id}`}>
                              Open <ArrowRightCircle className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {/* TAB: CLIENTS */}
      {tab === 'clients' && (
        <div className="space-y-4">
          <Card>
            <CardHeader className="pb-1"><CardTitle className="text-sm">Active vs Pipeline Value by Client</CardTitle></CardHeader>
            <CardContent className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={clientBudgetChart} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="code" fontSize={11} />
                  <YAxis fontSize={11} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                  <Tooltip formatter={(v: number) => formatCurrency(v)} />
                  <Bar dataKey="active" name="Active Budget" fill="#2563eb" radius={[4, 4, 0, 0]} maxBarSize={42} />
                  <Bar dataKey="pipeline" name="Intake Pipeline" fill="#93c5fd" radius={[4, 4, 0, 0]} maxBarSize={42} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
            {data.clients.map((client) => {
              const clientProjects = data.projects.filter((p) => p.client_id === client.id)
              const totalBudget = clientProjects.reduce((s, p) => s + p.budget_amount, 0)
              return (
                <Card key={client.id} className="hover:shadow-sm transition">
                  <CardContent className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <AvatarChip name={client.name} subtitle={client.industry} size="md" />
                      <span className="rounded bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">{client.code}</span>
                    </div>
                    <div className="flex items-baseline justify-between border-y py-2">
                      <div>
                        <div className="text-[10px] text-muted-foreground">Active Budget</div>
                        <div className="font-mono text-sm font-bold">{formatCurrency(totalBudget)}</div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-muted-foreground">Projects</div>
                        <div className="font-mono text-sm font-bold">{clientProjects.length}</div>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="truncate text-muted-foreground">{client.primary_contact_name}</span>
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${client.portal_enabled ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-slate-100 text-slate-600'}`}>
                        <Globe className="h-3 w-3" /> {client.portal_enabled ? 'Portal' : 'Off'}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        </div>
      )}

      {/* TAB: PORTFOLIOS */}
      {tab === 'portfolios' && (
        <div className="grid gap-4 md:grid-cols-2">
          {data.portfolios.map((port) => {
            const projects = data.projects.filter((p) => p.portfolio_id === port.id)
            const healthy = projects.filter((p) => p.health === 'on_track').length
            const healthPct = projects.length > 0 ? Math.round((healthy / projects.length) * 100) : 100
            const totalBudget = projects.reduce((s, p) => s + p.budget_amount, 0)
            const owner = data.members.find((m) => m.id === port.owner_id)
            return (
              <Card key={port.id}>
                <CardContent className="space-y-3 p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <RadialGauge value={healthPct} size={60} color={healthPct >= 70 ? '#10b981' : '#f59e0b'} centerLabel={`${healthPct}%`} subLabel="ok" />
                      <div className="min-w-0">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700">{port.program_name}</div>
                        <div className="truncate text-sm font-bold">{port.name}</div>
                        <div className="font-mono text-xs font-semibold text-muted-foreground">{formatCurrency(totalBudget)} · {projects.length} projects</div>
                      </div>
                    </div>
                  </div>
                  <HorizontalMeter value={healthy} max={Math.max(1, projects.length)} tone={healthPct >= 70 ? 'emerald' : 'amber'} />
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {owner && <AvatarChip name={owner.full_name} size="xs" />}
                    <div className="flex flex-wrap gap-1">
                      {projects.slice(0, 4).map((p) => (
                        <Link key={p.id} to={`/projects/${p.id}`} className="rounded bg-muted px-2 py-0.5 font-mono text-[10px] font-semibold hover:bg-blue-100 hover:text-blue-800">
                          {p.code}
                        </Link>
                      ))}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* New Intake Modal */}
      <Dialog open={newIntakeOpen} onOpenChange={setNewIntakeOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>New Intake Request</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateIntake} className="space-y-3">
            <div className="space-y-1"><Label htmlFor="inq-title">Title</Label><Input id="inq-title" required value={intakeTitle} onChange={(e) => setIntakeTitle(e.target.value)} placeholder="e.g., Helion Grid Mobile Dispatch" /></div>
            <div className="space-y-1"><Label htmlFor="inq-summary">Goal</Label><Input id="inq-summary" value={intakeSummary} onChange={(e) => setIntakeSummary(e.target.value)} placeholder="Short outcome summary" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="inq-client">Client</Label>
                <select id="inq-client" value={intakeClientId || data.clients[0]?.id || ''} onChange={(e) => setIntakeClientId(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-xs">
                  {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="inq-port">Portfolio</Label>
                <select id="inq-port" value={intakePortfolioId || data.portfolios[0]?.id || ''} onChange={(e) => setIntakePortfolioId(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-xs">
                  {data.portfolios.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <Label htmlFor="inq-prio">Priority</Label>
                <select id="inq-prio" value={intakePriority} onChange={(e) => setIntakePriority(e.target.value as Priority)} className="h-9 w-full rounded-md border bg-background px-2 text-xs">
                  <option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="critical">Critical</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="inq-bill">Billing</Label>
                <select id="inq-bill" value={intakeBilling} onChange={(e) => setIntakeBilling(e.target.value as BillingModel)} className="h-9 w-full rounded-md border bg-background px-2 text-xs">
                  <option value="time_and_materials">T&amp;M</option><option value="fixed_fee">Fixed Fee</option><option value="non_billable">Non-Billable</option>
                </select>
              </div>
              <div className="space-y-1"><Label htmlFor="inq-bud">Budget ($)</Label><Input id="inq-bud" type="number" min={0} value={intakeBudget} onChange={(e) => setIntakeBudget(e.target.value)} /></div>
            </div>
            <div className="space-y-1">
              <Label htmlFor="inq-tpl">Template</Label>
              <select id="inq-tpl" value={intakeTemplateId || data.templates[0]?.id || ''} onChange={(e) => setIntakeTemplateId(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-xs">
                <option value="">Blank project</option>
                {data.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={() => setNewIntakeOpen(false)}>Cancel</Button><Button type="submit">Submit</Button></div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Convert Intake Modal */}
      <Dialog open={Boolean(converting)} onOpenChange={(o) => !o && setConverting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Convert to Active Project</DialogTitle></DialogHeader>
          {converting && (
            <form onSubmit={handleConvert} className="space-y-3 text-xs">
              <div className="rounded-lg bg-blue-50 p-2.5 font-medium text-blue-950">{converting.title}</div>
              <div className="space-y-1">
                <Label htmlFor="conv-team">Team</Label>
                <select id="conv-team" value={convertTeamId} onChange={(e) => setConvertTeamId(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-xs">
                  {data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="conv-assignee">Initial Lead (or keep Placeholder)</Label>
                <select id="conv-assignee" value={convertAssigneeId} onChange={(e) => setConvertAssigneeId(e.target.value)} className="h-9 w-full rounded-md border bg-background px-2 text-xs">
                  <option value="">Unstaffed Role Placeholder</option>
                  {deliveryMembers.map((m) => <option key={m.id} value={m.id}>{m.full_name} ({m.job_title})</option>)}
                </select>
              </div>
              <div className="space-y-1"><Label htmlFor="conv-hrs">Weekly Hours</Label><Input id="conv-hrs" type="number" min={4} max={40} value={convertWeeklyHours} onChange={(e) => setConvertWeeklyHours(e.target.value)} /></div>
              <label className="flex items-center gap-2 pt-1"><input type="checkbox" checked={convertClientVisible} onChange={(e) => setConvertClientVisible(e.target.checked)} /><span>Enable Client Portal</span></label>
              <div className="flex justify-end gap-2 pt-2"><Button type="button" variant="outline" onClick={() => setConverting(null)}>Cancel</Button><Button type="submit">Create Project &amp; Seed Schedule</Button></div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* New Client Modal */}
      <Dialog open={newClientOpen} onOpenChange={setNewClientOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Add Client</DialogTitle></DialogHeader>
          <form onSubmit={handleCreateClient} className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2 space-y-1"><Label htmlFor="cl-name">Name</Label><Input id="cl-name" required value={clientName} onChange={(e) => setClientName(e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor="cl-code">Code</Label><Input id="cl-code" maxLength={5} value={clientCode} onChange={(e) => setClientCode(e.target.value)} placeholder="ABC" /></div>
            </div>
            <div className="space-y-1"><Label htmlFor="cl-ind">Industry</Label><Input id="cl-ind" value={clientIndustry} onChange={(e) => setClientIndustry(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="cl-con">Contact</Label><Input id="cl-con" value={clientContact} onChange={(e) => setClientContact(e.target.value)} /></div>
            <div className="space-y-1"><Label htmlFor="cl-em">Email</Label><Input id="cl-em" type="email" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} /></div>
            <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={() => setNewClientOpen(false)}>Cancel</Button><Button type="submit">Save</Button></div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
