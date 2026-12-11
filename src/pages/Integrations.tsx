import { useMemo, useState } from 'react'
import { CalendarDays, CheckCircle2, Code2, Download, FileSpreadsheet, Link2, Lock, Plug, Settings2, Trash2, Unplug } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { activeBackendMode, getSupabaseClient, supabaseConfigStatus } from '@/lib/supabase'
import { PROVIDERS, type ProviderDefinition } from '@/lib/integrations/catalog'
import { approvedBillableLines, buildIcs, calendarEvents, downloadText, quickbooksInvoiceCsv, xeroInvoiceCsv } from '@/lib/integrations/exports'
import { addDaysIso, getMondayOfWeek } from '@/lib/domain/capacity'
import { FEATURE_LABELS } from '@/lib/domain/plans'
import { hasPermission } from '@/lib/domain/permissions'
import { PageHeader, Panel, StatusDot } from '@/components/command/primitives'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import type { IntegrationConnection, IntegrationStatus } from '@/types'

const STATUS_LABEL: Record<IntegrationStatus | 'none', { label: string; tone: 'ok' | 'warn' | 'crit' | 'info' | 'idle' }> = {
  none: { label: 'Not set up', tone: 'idle' },
  configured: { label: 'Configured · not authorised', tone: 'info' },
  pending_authorization: { label: 'Awaiting authorisation', tone: 'warn' },
  connected: { label: 'Connected', tone: 'ok' },
  error: { label: 'Error', tone: 'crit' },
  disabled: { label: 'Disabled', tone: 'idle' },
}

export default function Integrations() {
  const { member, role } = useAuth()
  const { data } = useWorkspaceData()
  const [editing, setEditing] = useState<ProviderDefinition | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const [period, setPeriod] = useState(() => {
    const monday = getMondayOfWeek(new Date())
    return { from: addDaysIso(monday, -28), to: addDaysIso(monday, 6) }
  })
  const cloud = activeBackendMode === 'supabase'
  const canManage = role === 'org_owner' || role === 'admin'

  const byProvider = useMemo(() => new Map((data?.integrations ?? []).map((c) => [c.provider, c])), [data?.integrations])
  if (!data || !member) return null
  const ent = data.entitlements
  const currency = data.organization.settings.currency || 'USD'

  const openEditor = (p: ProviderDefinition) => {
    const existing = byProvider.get(p.id)
    setForm(Object.fromEntries(p.settings.map((s) => [s.key, String(existing?.settings[s.key] ?? '')])))
    setEditing(p)
  }

  const save = (p: ProviderDefinition) => {
    try {
      for (const s of p.settings) if (s.required && !form[s.key]?.trim()) throw new Error(`${s.label} is required.`)
      workpulseEngine.saveIntegration(member, p.id, Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])))
      toast.success(`${p.name} settings saved.`)
      setEditing(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
    }
  }

  const authorise = async (p: ProviderDefinition, conn: IntegrationConnection | undefined) => {
    if (!conn) return toast.error('Save the settings first.')
    if (!cloud) {
      toast.info('Authorisation needs the Supabase backend and the integrations-oauth Edge Function. Settings are saved; nothing was connected.')
      return
    }
    const sb = getSupabaseClient()!
    workpulseEngine.saveIntegration(member, p.id, conn.settings, 'pending_authorization')
    const { data: res, error } = await sb.functions.invoke('integrations-oauth', {
      body: { action: 'start', provider: p.id, connection_id: conn.id, redirect_to: `${window.location.origin}/integrations` },
    })
    if (error || !res?.url) {
      toast.error(`Could not start ${p.name} authorisation: ${error?.message ?? 'the integrations-oauth function is not deployed or the provider client ID is not configured.'}`)
      return
    }
    window.location.assign(res.url as string)
  }

  const exportCalendar = (mine: boolean) => {
    const events = calendarEvents({
      projects: data.projects, milestones: data.milestones, workItems: data.work_items, timeOff: data.time_off,
      holidays: data.holidays, members: data.members, memberId: mine ? member.id : undefined,
    })
    downloadText(mine ? 'workpulse-my-calendar.ics' : 'workpulse-team-calendar.ics', buildIcs(mine ? `WorkPulse · ${member.full_name}` : `WorkPulse · ${data.organization.name}`, events), 'text/calendar')
    toast.success(`${events.length} events exported. Import the .ics file into Outlook or Google Calendar.`)
  }

  const canFinance = hasPermission(role, 'finance.export')
  const lines = canFinance
    ? approvedBillableLines({ entries: data.time_entries, projects: data.projects, clients: data.clients, members: data.members, billableCodes: data.billable_codes, rateCards: data.rate_cards, ...period })
    : []
  const total = lines.reduce((s, l) => s + l.amount, 0)

  const exportAccounting = (target: 'xero' | 'quickbooks') => {
    if (lines.length === 0) return toast.info('No approved billable time in this period.')
    const issueDate = new Date().toISOString().slice(0, 10)
    const dueDate = addDaysIso(issueDate, 30)
    const xero = byProvider.get('xero')
    const qbo = byProvider.get('quickbooks')
    const csv =
      target === 'xero'
        ? xeroInvoiceCsv(lines, { invoicePrefix: 'WP', issueDate, dueDate, accountCode: String(xero?.settings.revenue_account_code ?? '200'), taxType: String(xero?.settings.tax_type ?? 'OUTPUT') })
        : quickbooksInvoiceCsv(lines, { invoicePrefix: 'WP', issueDate, dueDate, serviceItem: String(qbo?.settings.service_item ?? 'Professional services') })
    downloadText(`workpulse-${target}-invoices-${period.from}-to-${period.to}.csv`, csv, 'text/csv')
    toast.success(`${lines.length} approved billable lines exported for ${target === 'xero' ? 'Xero' : 'QuickBooks'} import.`)
  }

  const categories = [...new Set(PROVIDERS.map((p) => p.category))]

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Organization"
        title="Integrations"
        description="Connect calendars, accounting and messaging. Credentials are exchanged and stored server-side; this page never holds secrets."
      />

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Calendar feeds" subtitle="iCalendar export · works in every mode">
          <div className="space-y-2">
            <Button variant="outline" className="w-full justify-start gap-2" onClick={() => exportCalendar(true)}><CalendarDays className="h-4 w-4 text-primary" /> My assignments, time off and holidays</Button>
            {role !== 'worker' && <Button variant="outline" className="w-full justify-start gap-2" onClick={() => exportCalendar(false)}><CalendarDays className="h-4 w-4 text-cyan-400" /> Team milestones and time off</Button>}
            <p className="text-[11px] text-muted-foreground">Live two-way sync uses the Microsoft 365 or Google Workspace connection below.</p>
          </div>
        </Panel>

        <Panel title="Accounting export" subtitle="Approved billable time → invoice import file" className="lg:col-span-2">
          {!canFinance ? (
            <p className="flex items-center gap-2 text-xs text-muted-foreground"><Lock className="h-3.5 w-3.5" /> Available to finance roles.</p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="space-y-1"><Label htmlFor="ax-from" className="text-xs">From</Label><Input id="ax-from" type="date" value={period.from} onChange={(e) => setPeriod((p) => ({ ...p, from: e.target.value }))} className="h-8 w-40" /></div>
                <div className="space-y-1"><Label htmlFor="ax-to" className="text-xs">To</Label><Input id="ax-to" type="date" value={period.to} onChange={(e) => setPeriod((p) => ({ ...p, to: e.target.value }))} className="h-8 w-40" /></div>
                <div className="ml-auto text-right text-xs"><div className="kpi-label">Approved billable</div><div className="text-lg font-semibold tabular-nums">{new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(total)}</div><div className="text-muted-foreground">{lines.length} lines · {[...new Set(lines.map((l) => l.client))].length} clients</div></div>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" className="gap-1.5" onClick={() => exportAccounting('xero')}><FileSpreadsheet className="h-3.5 w-3.5" /> Xero invoice CSV</Button>
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => exportAccounting('quickbooks')}><FileSpreadsheet className="h-3.5 w-3.5" /> QuickBooks invoice CSV</Button>
              </div>
              <p className="text-[11px] text-muted-foreground">Only approved, billable time on billable projects is included. Direct invoice push needs a connected Xero or QuickBooks account ({FEATURE_LABELS.accounting_sync}).</p>
            </div>
          )}
        </Panel>
      </div>

      {categories.map((cat) => (
        <section key={cat} className="space-y-2">
          <h2 className="kpi-label">{cat}</h2>
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {PROVIDERS.filter((p) => p.category === cat).map((p) => {
              const conn = byProvider.get(p.id)
              const st = STATUS_LABEL[conn?.status ?? 'none']
              const included = ent.has(p.feature)
              return (
                <div key={p.id} className={cn('glass glass-hover flex flex-col rounded-2xl p-4', !included && 'opacity-70')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-9 w-9 place-items-center rounded-xl bg-primary/15 text-primary"><Plug className="h-4 w-4" /></span>
                      <div>
                        <div className="text-sm font-semibold">{p.name}</div>
                        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground"><StatusDot tone={st.tone} /> {st.label}</div>
                      </div>
                    </div>
                    {!included && <span className="rounded-full border border-amber-400/40 px-2 py-0.5 text-[10px] text-amber-400">Upgrade</span>}
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">{p.description}</p>
                  <ul className="mt-2 space-y-1">
                    {p.capabilities.map((c) => <li key={c} className="flex items-center gap-1.5 text-[11px]"><CheckCircle2 className="h-3 w-3 text-emerald-400" /> {c}</li>)}
                  </ul>
                  {conn?.last_error && <p className="mt-2 rounded-lg bg-red-500/10 p-2 text-[11px] text-red-400">{conn.last_error}</p>}
                  {canManage && included && (
                    <div className="mt-auto flex flex-wrap gap-1.5 pt-3">
                      <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => openEditor(p)}><Settings2 className="h-3 w-3" /> {conn ? 'Settings' : 'Set up'}</Button>
                      {p.connect === 'oauth' && conn && conn.status !== 'connected' && (
                        <Button size="sm" className="h-7 gap-1 text-xs" onClick={() => authorise(p, conn)}><Link2 className="h-3 w-3" /> Authorise</Button>
                      )}
                      {conn && (
                        <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs text-red-400" onClick={() => { workpulseEngine.removeIntegration(member, conn.id); toast.success(`${p.name} removed.`) }}>
                          {conn.status === 'connected' ? <Unplug className="h-3 w-3" /> : <Trash2 className="h-3 w-3" />} Remove
                        </Button>
                      )}
                    </div>
                  )}
                  {editing?.id === p.id && (
                    <form className="mt-3 space-y-2 rounded-xl border border-[hsl(var(--glass-border))] bg-muted/30 p-3" onSubmit={(e) => { e.preventDefault(); save(p) }}>
                      {p.settings.map((s) => (
                        <div key={s.key} className="space-y-1">
                          <Label htmlFor={`${p.id}-${s.key}`} className="text-xs">{s.label}{s.required ? ' *' : ''}</Label>
                          <Input id={`${p.id}-${s.key}`} value={form[s.key] ?? ''} placeholder={s.placeholder} onChange={(e) => setForm((f) => ({ ...f, [s.key]: e.target.value }))} className="h-8 text-xs" />
                        </div>
                      ))}
                      {p.scopes && <p className="text-[10px] text-muted-foreground">Requested scopes: {p.scopes.join(', ')}</p>}
                      <div className="flex gap-1.5"><Button type="submit" size="sm" className="h-7 text-xs">Save</Button><Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setEditing(null)}>Cancel</Button></div>
                    </form>
                  )}
                </div>
              )
            })}
          </div>
        </section>
      ))}

      <Panel title="API access" subtitle="REST over PostgREST, scoped by row-level security">
        <div className="flex items-start gap-3 text-xs">
          <Code2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <div className="min-w-0 space-y-2">
            {!ent.has('api_access') && <p className="text-amber-400">API access is included in the Scale and Enterprise plans.</p>}
            <p className="text-muted-foreground">
              Every table and RPC is available at <code className="rounded bg-muted px-1">{supabaseConfigStatus.urlPreview ?? 'https://<project>.supabase.co'}/rest/v1/</code>, authenticated with a signed-in user's access token, so the API enforces the same tenant isolation and role rules as the app. Service-role keys must never be used in browsers or shared with clients.
            </p>
            <pre className="overflow-x-auto rounded-lg bg-muted/60 p-2 font-mono text-[11px]">{`curl "$SUPABASE_URL/rest/v1/projects?select=code,name,health" \\
  -H "apikey: $SUPABASE_ANON_KEY" \\
  -H "Authorization: Bearer $USER_ACCESS_TOKEN"`}</pre>
            <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" onClick={() => downloadText('workpulse-api.md', API_DOC, 'text/markdown')}><Download className="h-3 w-3" /> Download API reference</Button>
          </div>
        </div>
      </Panel>
    </div>
  )
}

const API_DOC = `# WorkPulse REST API

Base URL: \`$SUPABASE_URL/rest/v1\` (PostgREST). Authenticate as a user: \`apikey: <anon key>\` and \`Authorization: Bearer <user access token>\`.
All reads and writes are limited by row-level security to the caller's organization and role.

## Tables
projects, tasks, milestones, project_phases, risks_issues, intake_requests, clients, portfolios,
capacity_allocations, capacity_scenarios, time_entries, timesheets, notifications, project_documents,
integration_connections, automation_rules (admins).

## Workflow RPCs (POST /rpc/<name>)
- submit_timesheet(p_week_start date)
- review_timesheet(p_timesheet uuid, p_action 'approve'|'return'|'reopen', p_comment text)
- publish_scenario(p_scenario uuid, p_note text)
- convert_intake_to_project(p_intake uuid, ...)
- admin_update_member(p_member uuid, p_role text, ...)
- accept_invitation(p_token text)
- client_portal_hours()
- finance_rates() (finance roles)
- notify_member(p_recipient uuid, p_category text, p_title text, p_body text, p_link text)
`
