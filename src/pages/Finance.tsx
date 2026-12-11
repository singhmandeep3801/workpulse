import { Fragment, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, CircleSlash, Download, Info, Lock, Plus } from 'lucide-react'
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { RadialGauge } from '@/components/VisualPrimitives'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { hasPermission } from '@/lib/domain/permissions'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { computeProjectFinancials } from '@/lib/domain/financials'
import { serializeToCsv } from '@/lib/domain/reporting'
import { supabaseConfigStatus } from '@/lib/supabase'
import {
  BillingModelBadge,
  downloadCsv,
  formatCurrency,
  PermissionDeniedState,
} from '@/components/StatusPrimitives'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export default function Finance() {
  const { member, role, organization } = useAuth()
  const { data } = useWorkspaceData()
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null)

  // New rate card form
  const [rcRole, setRcRole] = useState('')
  const [rcProjectId, setRcProjectId] = useState('')
  const [rcCost, setRcCost] = useState('95')
  const [rcBill, setRcBill] = useState('185')

  if (!hasPermission(role, 'finance.view')) {
    return (
      <PermissionDeniedState
        title="Finance access restricted"
        description="Commercial budgets, internal cost rates, forecast margins, and finance exports are limited to Org Owners, Admins, Delivery Leads, and Finance Reviewers."
      />
    )
  }

  if (!data || !member) return null

  const canEditRates = hasPermission(role, 'finance.edit_rates')
  const currency = organization?.settings.currency ?? 'USD'

  const summaries = data.projects.map((project) =>
    computeProjectFinancials({
      project,
      workItems: data.work_items,
      allocations: data.allocations,
      timeEntries: data.time_entries,
      members: data.members,
      rateCards: data.rate_cards,
      billableCodes: data.billable_codes,
    })
  )

  const totalBudget = summaries.reduce((s, f) => s + f.budgetAmount, 0)
  const totalActualApprovedCost = summaries.reduce((s, f) => s + f.actualApprovedCost, 0)
  const totalActualLoggedCost = summaries.reduce((s, f) => s + f.actualLoggedCost, 0)
  const totalBillableApproved = summaries.reduce((s, f) => s + f.billableApprovedAmount, 0)
  const totalForecastMargin = summaries.reduce((s, f) => s + f.forecastMarginAmount, 0)
  const totalApprovedHours = summaries.reduce((s, f) => s + f.approvedHours, 0)
  const totalLoggedHours = summaries.reduce((s, f) => s + f.loggedHours, 0)

  const handleExportProjectPnL = () => {
    const csv = serializeToCsv(
      [
        'Project Code', 'Project Name', 'Billing Model', 'Budget', 'Estimated Hours',
        'Logged Hours', 'Approved Hours', 'Billable Approved Hours', 'Planned Cost',
        'Actual Approved Cost', 'Billable Approved Amount', 'Forecast Total Cost',
        'Forecast Margin Amount', 'Forecast Margin %',
      ],
      summaries.map((f) => [
        f.projectCode, f.projectName, f.billingModel, f.budgetAmount, f.estimatedHours,
        f.loggedHours, f.approvedHours, f.billableApprovedHours, f.plannedCost,
        f.actualApprovedCost, f.billableApprovedAmount, f.forecastTotalCost,
        f.forecastMarginAmount, f.forecastMarginPct,
      ])
    )
    downloadCsv(`workpulse-project-pnl-${new Date().toISOString().slice(0, 10)}.csv`, csv)
    toast.success('Exported Project P&L & Margin CSV.')
  }

  const handleExportApprovedTimeLedger = () => {
    const approved = data.time_entries.filter((e) => e.approval_status === 'approved')
    const csv = serializeToCsv(
      ['Entry Date', 'Project Code', 'Employee', 'Billable', 'Hours', 'Status', 'Notes'],
      approved.map((e) => {
        const proj = data.projects.find((p) => p.id === e.project_id)
        const u = data.members.find((m) => m.id === e.user_id)
        return [
          e.entry_date,
          proj?.code ?? '',
          u?.full_name ?? '',
          e.billable ? 'Yes' : 'No',
          (e.duration_seconds / 3600).toFixed(2),
          e.approval_status,
          e.notes ?? '',
        ]
      })
    )
    downloadCsv(`workpulse-approved-time-ledger-${new Date().toISOString().slice(0, 10)}.csv`, csv)
    toast.success(`Exported ${approved.length} approved time ledger row(s) to CSV.`)
  }

  const handleAddRateCard = (e: FormEvent) => {
    e.preventDefault()
    try {
      workpulseEngine.upsertRateCard(member, {
        project_id: rcProjectId || null,
        role_label: rcRole,
        internal_cost_rate: Number(rcCost),
        bill_rate: Number(rcBill),
      })
      toast.success(`Saved rate card for "${rcRole}".`)
      setRcRole('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save rate card')
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight">Commercial Finance</h1>
          <span className="rounded-full bg-muted px-2.5 py-0.5 font-mono text-xs font-semibold text-muted-foreground">{currency}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={handleExportApprovedTimeLedger}>
            <Download className="h-3.5 w-3.5" /> Approved Time Ledger CSV
          </Button>
          <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={handleExportProjectPnL}>
            <Download className="h-3.5 w-3.5" /> Project P&amp;L CSV
          </Button>
        </div>
      </div>

      {/* Visual Radial Gauge KPI Strip */}
      {(() => {
        const burnPct = totalBudget > 0 ? Math.round((totalActualApprovedCost / totalBudget) * 100) : 0
        const approvedRatio = totalLoggedHours > 0 ? Math.round((totalApprovedHours / totalLoggedHours) * 100) : 0
        const marginPct = totalBudget > 0 ? Math.round((totalForecastMargin / totalBudget) * 100) : 0
        const billRatio = totalBudget > 0 ? Math.round((totalBillableApproved / totalBudget) * 100) : 0
        return (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="flex items-center gap-3 p-3.5">
                <RadialGauge value={burnPct} size={56} color="#2563eb" centerLabel={`${burnPct}%`} subLabel="burn" />
                <div>
                  <div className="text-xs text-muted-foreground">Contract Budget</div>
                  <div className="font-mono text-lg font-bold">{formatCurrency(totalBudget, currency)}</div>
                  <div className="text-[11px] text-muted-foreground">{summaries.length} projects</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-3.5">
                <RadialGauge value={approvedRatio} size={56} color="#0284c7" centerLabel={`${approvedRatio}%`} subLabel="appr" />
                <div>
                  <div className="text-xs text-muted-foreground">Approved Cost</div>
                  <div className="font-mono text-lg font-bold">{formatCurrency(totalActualApprovedCost, currency)}</div>
                  <div className="text-[11px] text-muted-foreground">{totalApprovedHours.toFixed(1)}h / {totalLoggedHours.toFixed(1)}h</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-3.5">
                <RadialGauge value={billRatio} size={56} color="#10b981" centerLabel={`${billRatio}%`} subLabel="billed" />
                <div>
                  <div className="text-xs text-muted-foreground">Billable Approved</div>
                  <div className="font-mono text-lg font-bold text-emerald-700">{formatCurrency(totalBillableApproved, currency)}</div>
                  <div className="text-[11px] text-muted-foreground">Locked entries only</div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-3.5">
                <RadialGauge value={Math.max(0, marginPct)} size={56} color={marginPct < 20 ? '#dc2626' : '#4f46e5'} centerLabel={`${marginPct}%`} subLabel="margin" />
                <div>
                  <div className="text-xs text-muted-foreground">Forecast Margin</div>
                  <div className="font-mono text-lg font-bold">{formatCurrency(totalForecastMargin, currency)}</div>
                  <div className="text-[11px] text-muted-foreground">All logged: {formatCurrency(totalActualLoggedCost, currency)}</div>
                </div>
              </CardContent>
            </Card>
          </div>
        )
      })()}

      {/* Charts Row: Budget vs Cost/Margin Bar + Billing Model Donut */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="min-w-0 lg:col-span-8">
          <CardHeader className="pb-1">
            <CardTitle className="text-sm">Portfolio Budget vs Cost &amp; Forecast Margin</CardTitle>
          </CardHeader>
          <CardContent className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={summaries.map((f) => ({
                  code: f.projectCode,
                  Budget: f.budgetAmount,
                  'Approved Cost': f.actualApprovedCost,
                  'Forecast Margin': Math.max(0, f.forecastMarginAmount),
                }))}
                margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="code" fontSize={11} />
                <YAxis fontSize={11} tickFormatter={(v) => `$${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(v: number) => formatCurrency(v, currency)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="Budget" fill="#cbd5e1" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Approved Cost" fill="#2563eb" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Forecast Margin" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-4">
          <CardHeader className="pb-1"><CardTitle className="text-sm">Contract Mix</CardTitle></CardHeader>
          <CardContent className="flex h-56 items-center gap-2">
            {(() => {
              const mix = [
                { name: 'Fixed Fee', value: summaries.filter((s) => s.billingModel === 'fixed_fee').reduce((a, b) => a + b.budgetAmount, 0), color: '#4f46e5' },
                { name: 'T&M', value: summaries.filter((s) => s.billingModel === 'time_and_materials').reduce((a, b) => a + b.budgetAmount, 0), color: '#0d9488' },
                { name: 'Internal', value: summaries.filter((s) => s.billingModel === 'non_billable').reduce((a, b) => a + b.budgetAmount, 0), color: '#94a3b8' },
              ].filter((m) => m.value > 0)
              return (
                <>
                  <div className="h-40 w-40 shrink-0">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={mix} dataKey="value" nameKey="name" innerRadius={38} outerRadius={62} paddingAngle={3}>
                          {mix.map((m) => <Cell key={m.name} fill={m.color} />)}
                        </Pie>
                        <Tooltip formatter={(v: number) => formatCurrency(v, currency)} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex-1 space-y-2 text-xs">
                    {mix.map((m) => (
                      <div key={m.name} className="space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: m.color }} />
                          <span className="font-medium">{m.name}</span>
                        </div>
                        <div className="pl-4 font-mono font-bold">{formatCurrency(m.value, currency)}</div>
                      </div>
                    ))}
                  </div>
                </>
              )
            })()}
          </CardContent>
        </Card>
      </div>

      {/* Project Financial Ledger */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Project Financial Ledger (Click any row to inspect calculation derivation)</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead className="border-y bg-muted/50 text-muted-foreground">
              <tr>
                <th className="px-4 py-2 font-medium">Project</th>
                <th className="px-3 py-2 font-medium">Model</th>
                <th className="px-3 py-2 text-right font-medium">Budget</th>
                <th className="px-3 py-2 text-right font-medium">Est / Logged / Appr (h)</th>
                <th className="px-3 py-2 text-right font-medium">Approved Cost</th>
                <th className="px-3 py-2 text-right font-medium">Billable Approved</th>
                <th className="px-3 py-2 text-right font-medium">Forecast Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {summaries.map((f) => {
                const open = expandedProjectId === f.projectId
                return (
                  <Fragment key={f.projectId}>
                    <tr
                      onClick={() => setExpandedProjectId(open ? null : f.projectId)}
                      className="cursor-pointer hover:bg-muted/30"
                    >
                      <td className="px-4 py-2.5">
                        <Link
                          to={`/projects/${f.projectId}`}
                          onClick={(ev) => ev.stopPropagation()}
                          className="font-semibold text-blue-700 hover:underline"
                        >
                          {f.projectCode} · {f.projectName}
                        </Link>
                      </td>
                      <td className="px-3 py-2.5"><BillingModelBadge model={f.billingModel} /></td>
                      <td className="px-3 py-2.5 text-right font-mono">{formatCurrency(f.budgetAmount, currency)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {f.estimatedHours} / {f.loggedHours} / <strong className="text-emerald-800">{f.approvedHours}</strong>
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">{formatCurrency(f.actualApprovedCost, currency)}</td>
                      <td className="px-3 py-2.5 text-right font-mono">{formatCurrency(f.billableApprovedAmount, currency)}</td>
                      <td className="px-3 py-2.5 text-right font-mono font-semibold">
                        <span className={f.forecastMarginPct < 20 ? 'text-red-700' : 'text-emerald-800'}>
                          {f.forecastMarginPct}% ({formatCurrency(f.forecastMarginAmount, currency)})
                        </span>
                      </td>
                    </tr>
                    {open && (
                      <tr key={`${f.projectId}-deriv`} className="bg-slate-50">
                        <td colSpan={7} className="px-5 py-3 text-xs space-y-1">
                          <div className="font-semibold flex items-center gap-1 text-slate-900">
                            <Info className="h-3.5 w-3.5 text-blue-600" /> Transparent Total Derivation for {f.projectCode}
                          </div>
                          <ul className="list-disc pl-5 text-muted-foreground space-y-0.5">
                            <li>{f.derivationNotes.estimatedHoursFormula}</li>
                            <li>{f.derivationNotes.loggedVsApprovedFormula}</li>
                            <li>{f.derivationNotes.actualCostFormula}</li>
                            <li>{f.derivationNotes.billableRevenueFormula}</li>
                            <li>{f.derivationNotes.forecastMarginFormula}</li>
                          </ul>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Rate Cards & External Accounting Integration Status */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Role &amp; Project Rate Cards</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="overflow-x-auto rounded border">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Role Title</th>
                    <th className="px-3 py-2 font-medium">Scope</th>
                    <th className="px-3 py-2 text-right font-medium">Internal Cost / h</th>
                    <th className="px-3 py-2 text-right font-medium">Client Bill / h</th>
                    <th className="px-3 py-2 text-right font-medium">Gross Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.rate_cards.map((rc) => {
                    const proj = rc.project_id ? data.projects.find((p) => p.id === rc.project_id) : null
                    const gm = rc.bill_rate > 0 ? Math.round(((rc.bill_rate - rc.internal_cost_rate) / rc.bill_rate) * 100) : 0
                    return (
                      <tr key={rc.id}>
                        <td className="px-3 py-2 font-medium">{rc.role_label}</td>
                        <td className="px-3 py-2 text-muted-foreground">{proj ? `${proj.code} override` : 'Org Default'}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatCurrency(rc.internal_cost_rate, currency)}</td>
                        <td className="px-3 py-2 text-right font-mono">{formatCurrency(rc.bill_rate, currency)}</td>
                        <td className="px-3 py-2 text-right font-mono font-semibold text-emerald-700">{gm}%</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {canEditRates && (
              <form onSubmit={handleAddRateCard} className="grid gap-2 rounded border bg-muted/30 p-3 sm:grid-cols-5 items-end">
                <div className="sm:col-span-2 space-y-1">
                  <Label htmlFor="rc-role">Role Title</Label>
                  <Input id="rc-role" required value={rcRole} onChange={(e) => setRcRole(e.target.value)} placeholder="e.g., Data Engineer" className="h-8 text-xs" />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rc-proj">Project (opt.)</Label>
                  <select id="rc-proj" value={rcProjectId} onChange={(e) => setRcProjectId(e.target.value)} className="h-8 w-full rounded border bg-background px-1.5 text-xs">
                    <option value="">Org default</option>
                    {data.projects.map((p) => <option key={p.id} value={p.id}>{p.code}</option>)}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rc-cost">Cost / Bill</Label>
                  <div className="flex gap-1">
                    <Input id="rc-cost" type="number" min={0} value={rcCost} onChange={(e) => setRcCost(e.target.value)} className="h-8 text-xs font-mono" aria-label="Cost rate" />
                    <Input type="number" min={0} value={rcBill} onChange={(e) => setRcBill(e.target.value)} className="h-8 text-xs font-mono" aria-label="Bill rate" />
                  </div>
                </div>
                <Button type="submit" size="sm" className="h-8 gap-1 text-xs"><Plus className="h-3.5 w-3.5" /> Add</Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Billing Controls &amp; Connectors</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between rounded-lg border bg-emerald-50/50 p-3">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0" />
                <div>
                  <div className="font-semibold">Finance CSV Exports</div>
                  <div className="text-[11px] text-muted-foreground">Time Ledger &amp; P&amp;L ready</div>
                </div>
              </div>
              <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">Active</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border bg-blue-50/50 p-3">
              <div className="flex items-center gap-2.5">
                <Lock className="h-5 w-5 text-blue-700 shrink-0" />
                <div>
                  <div className="font-semibold">Approved-Only Billing Lock</div>
                  <div className="text-[11px] text-muted-foreground">Draft time isolated from billing</div>
                </div>
              </div>
              <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-800">Enforced</span>
            </div>
            <div className="flex items-center justify-between rounded-lg border bg-amber-50/50 p-3">
              <div className="flex items-center gap-2.5">
                <CircleSlash className="h-5 w-5 text-amber-700 shrink-0" />
                <div>
                  <div className="font-semibold">Accounting API</div>
                  <div className="text-[11px] text-muted-foreground">QuickBooks / Xero / NetSuite</div>
                </div>
              </div>
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                {supabaseConfigStatus.accountingProvider === 'none' ? 'Not Configured' : supabaseConfigStatus.accountingProvider}
              </span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
