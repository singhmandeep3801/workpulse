import { useEffect, useState } from 'react'
import { Activity, Database, Download, ShieldCheck, SlidersHorizontal, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { cloudSync } from '@/lib/backend/cloudSync'
import { activeBackendMode, getSupabaseClient, supabaseConfigStatus } from '@/lib/supabase'
import { downloadText } from '@/lib/integrations/exports'
import { EmptyNote, PageHeader, Panel, StatusDot } from '@/components/command/primitives'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function OrgSettings() {
  const { member, role } = useAuth()
  const { data } = useWorkspaceData()
  const [form, setForm] = useState(data?.organization.settings)
  const cloud = activeBackendMode === 'supabase'
  useEffect(() => setForm(data?.organization.settings), [data?.organization.settings])
  if (!data || !member || !form) return null
  const isOwner = role === 'org_owner'

  const save = () => {
    try {
      if (form.working_days.length === 0) throw new Error('Choose at least one working day.')
      workpulseEngine.updateOrganizationSettings(member, form, data.organization.version)
      toast.success('Organization settings saved.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
    }
  }

  const exportData = () => {
    try {
      const dump = workpulseEngine.exportOrganizationData(member)
      downloadText(`workpulse-${data.organization.slug || 'org'}-export-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(dump, null, 2), 'application/json')
      toast.success('Export downloaded. It contains no passwords or integration credentials.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Export failed')
    }
  }

  const retention = async () => {
    try {
      if (cloud) {
        const { data: res, error } = await getSupabaseClient()!.rpc('apply_retention', { p_days: form.retention_days })
        if (error) throw new Error(error.message)
        await cloudSync.hydrate('retention')
        toast.success(`Retention applied: ${res.removedNotifications} notifications and ${res.removedEvents} events removed.`)
      } else {
        const res = workpulseEngine.applyRetentionPolicy(member, form.retention_days)
        toast.success(`Retention applied: ${res.removedNotifications} notifications and ${res.removedEvents} events removed.`)
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Retention failed')
    }
  }

  const events = [...data.client_events].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 20)

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Organization" title="Organization settings" description="Defaults, data governance and operational health for the whole organization." />

      <div className="grid gap-3 xl:grid-cols-2">
        <Panel title={<span className="flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-primary" /> Defaults</span>} subtitle="Used by capacity, timesheets and finance">
          <form className="space-y-3 text-xs" onSubmit={(e) => { e.preventDefault(); save() }}>
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="space-y-1"><Label htmlFor="os-tz" className="text-xs">Time zone</Label><Input id="os-tz" value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })} className="h-8 text-xs" /></div>
              <div className="space-y-1"><Label htmlFor="os-cur" className="text-xs">Currency (ISO)</Label><Input id="os-cur" value={form.currency} maxLength={3} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} className="h-8 text-xs" /></div>
              <div className="space-y-1"><Label htmlFor="os-hrs" className="text-xs">Default weekly hours</Label><Input id="os-hrs" type="number" min={1} max={80} value={form.default_weekly_hours} onChange={(e) => setForm({ ...form, default_weekly_hours: Number(e.target.value) })} className="h-8 text-xs" /></div>
            </div>
            <fieldset>
              <legend className="mb-1 text-xs font-medium">Working days</legend>
              <div className="flex flex-wrap gap-1">
                {DAYS.map((d, i) => {
                  const day = i + 1
                  const on = form.working_days.includes(day)
                  return (
                    <button key={d} type="button" aria-pressed={on} onClick={() => setForm({ ...form, working_days: on ? form.working_days.filter((x) => x !== day) : [...form.working_days, day].sort() })} className={cn('h-8 w-11 rounded-lg border text-xs', on ? 'border-primary/60 bg-primary/15 text-foreground' : 'border-[hsl(var(--glass-border))] text-muted-foreground')}>
                      {d}
                    </button>
                  )
                })}
              </div>
            </fieldset>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.require_timesheet_notes} onChange={(e) => setForm({ ...form, require_timesheet_notes: e.target.checked })} /> Require notes on time entries</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={form.notifications_enabled} onChange={(e) => setForm({ ...form, notifications_enabled: e.target.checked })} /> In-app notifications enabled</label>
            <Button type="submit" size="sm" disabled={!['org_owner', 'admin'].includes(role ?? '')}>Save settings</Button>
          </form>
        </Panel>

        <Panel title={<span className="flex items-center gap-2"><ShieldCheck className="h-4 w-4 text-primary" /> Data governance</span>} subtitle="Portability, retention and access history">
          <div className="space-y-4 text-xs">
            <div className="flex items-start justify-between gap-3">
              <div><div className="font-medium">Export organization data</div><p className="text-muted-foreground">Every record for this organization as JSON. Credentials and other organizations are never included.</p></div>
              <Button size="sm" variant="outline" className="shrink-0 gap-1" onClick={exportData}><Download className="h-3.5 w-3.5" /> Export</Button>
            </div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-medium">Retention</div>
                <p className="text-muted-foreground">Notifications and diagnostic events older than the window are removed. Approved time, finance records and the audit log are kept.</p>
                <div className="mt-2 flex items-center gap-2"><Input type="number" min={30} value={form.retention_days} onChange={(e) => setForm({ ...form, retention_days: Number(e.target.value) })} className="h-8 w-24 text-xs" aria-label="Retention days" /> days</div>
              </div>
              <Button size="sm" variant="outline" className="shrink-0 gap-1 text-red-400" disabled={!isOwner} onClick={retention}><Trash2 className="h-3.5 w-3.5" /> Apply now</Button>
            </div>
            <div><div className="font-medium">Audit trail</div><p className="text-muted-foreground">{data.audit_logs.length} entries. {cloud ? 'Written by database triggers and append-only.' : 'The local demo audit trail is stored in this browser.'} View it under Administration.</p></div>
            {!isOwner && <p className="text-muted-foreground">Only an owner can apply retention.</p>}
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title={<span className="flex items-center gap-2"><Database className="h-4 w-4 text-primary" /> Platform health</span>}>
          <ul className="space-y-2 text-xs">
            <li className="flex items-center justify-between"><span>Backend</span><span className="flex items-center gap-1.5"><StatusDot tone={cloud ? 'ok' : 'warn'} />{cloud ? 'Supabase (cloud sync)' : 'Local demo engine'}</span></li>
            <li className="flex items-center justify-between"><span>Project URL</span><span className="text-muted-foreground">{supabaseConfigStatus.urlPreview ?? 'not configured'}</span></li>
            <li className="flex items-center justify-between"><span>Realtime</span><span className="flex items-center gap-1.5"><StatusDot tone={cloud ? 'ok' : 'idle'} />{cloud ? 'Subscribed' : 'Tabs only'}</span></li>
            <li className="flex items-center justify-between"><span>Pending writes</span><span className="tabular-nums">{cloud ? (cloudSync.busy ? 'Saving…' : 'None') : 'n/a'}</span></li>
            <li className="flex items-center justify-between"><span>Email delivery</span><span className="text-muted-foreground">{supabaseConfigStatus.smtpConfigured ? 'SMTP configured' : 'Supabase default / not configured'}</span></li>
          </ul>
        </Panel>
        <Panel title={<span className="flex items-center gap-2"><Activity className="h-4 w-4 text-primary" /> Client diagnostics</span>} subtitle="Errors captured in users' browsers (no personal content)" className="xl:col-span-2">
          {events.length === 0 ? <EmptyNote>No errors recorded.</EmptyNote> : (
            <ul className="space-y-1.5 text-xs">
              {events.map((e) => (
                <li key={e.id} className="flex items-start gap-2 rounded-lg bg-muted/30 px-2 py-1.5">
                  <StatusDot tone={e.level === 'error' ? 'crit' : e.level === 'warning' ? 'warn' : 'info'} />
                  <div className="min-w-0 flex-1"><div className="truncate font-mono">{e.message}</div><div className="text-[11px] text-muted-foreground">{e.source} · {String(e.context.path ?? '')} · {new Date(e.created_at).toLocaleString()}</div></div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  )
}
