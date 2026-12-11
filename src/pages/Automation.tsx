import { useState } from 'react'
import { Pencil, Plus, Power, Trash2, Workflow, Zap } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { ROLE_LABELS } from '@/lib/domain/permissions'
import { EmptyNote, PageHeader, Panel, StatusDot } from '@/components/command/primitives'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { AutomationAction, AutomationCondition, AutomationRule, AutomationTrigger, OrgRole } from '@/types'

const TRIGGERS: { value: AutomationTrigger; label: string; fields: string[] }[] = [
  { value: 'timesheet_submitted', label: 'Timesheet submitted', fields: ['actor', 'hours'] },
  { value: 'timesheet_returned', label: 'Timesheet returned for changes', fields: ['actor', 'member'] },
  { value: 'timesheet_approved', label: 'Timesheet approved', fields: ['actor', 'member'] },
  { value: 'task_blocked', label: 'Task marked blocked', fields: ['actor', 'subject', 'reason'] },
  { value: 'intake_created', label: 'Intake request created', fields: ['actor', 'subject', 'priority'] },
  { value: 'project_health_changed', label: 'Project health changed', fields: ['subject', 'health', 'previous'] },
  { value: 'milestone_at_risk', label: 'Milestone marked at risk', fields: ['actor', 'subject'] },
  { value: 'scenario_published', label: 'Staffing scenario published', fields: ['actor', 'subject'] },
]
const ROLES: OrgRole[] = ['org_owner', 'admin', 'delivery_lead', 'project_manager', 'finance_reviewer', 'worker']

const blank = (): Pick<AutomationRule, 'name' | 'trigger' | 'conditions' | 'actions' | 'enabled'> & { id?: string } => ({
  name: '',
  trigger: 'timesheet_submitted',
  conditions: [],
  actions: [{ type: 'notify_role', target: 'delivery_lead', message: '{{actor}}: {{subject}}' }],
  enabled: true,
})

export default function Automation() {
  const { member, role } = useAuth()
  const { data } = useWorkspaceData()
  const [draft, setDraft] = useState<ReturnType<typeof blank> | null>(null)
  if (!data || !member) return null
  const canManage = role === 'org_owner' || role === 'admin'
  const ent = data.entitlements
  const webhooks = data.integrations.filter((c) => c.provider === 'webhook')
  const runs = [...data.automation_runs].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 25)
  const fields = TRIGGERS.find((t) => t.value === draft?.trigger)?.fields ?? []

  const save = () => {
    if (!draft) return
    try {
      workpulseEngine.saveAutomationRule(member, draft)
      toast.success('Automation saved.')
      setDraft(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
    }
  }
  const setAction = (i: number, patch: Partial<AutomationAction>) =>
    setDraft((d) => (d ? { ...d, actions: d.actions.map((a, j) => (j === i ? { ...a, ...patch } : a)) } : d))
  const setCondition = (i: number, patch: Partial<AutomationCondition>) =>
    setDraft((d) => (d ? { ...d, conditions: d.conditions.map((c, j) => (j === i ? { ...c, ...patch } : c)) } : d))

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Organization"
        title="Automation"
        description={`When something happens, notify the right people or call your systems. ${ent.plan.maxAutomationRules ? `${data.automation_rules.length} of ${ent.plan.maxAutomationRules} rules used on ${ent.plan.name}.` : `Not included in ${ent.plan.name}.`}`}
        actions={canManage && ent.has('automation') && !draft ? <Button size="sm" className="gap-1.5" onClick={() => setDraft(blank())}><Plus className="h-3.5 w-3.5" /> New rule</Button> : undefined}
      />

      {draft && (
        <Panel title={draft.id ? 'Edit rule' : 'New rule'} subtitle="Rules run inside the change that triggers them, so they are saved together.">
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="space-y-3">
              <div className="space-y-1"><Label htmlFor="r-name" className="text-xs">Name</Label><Input id="r-name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="h-8 text-xs" /></div>
              <div className="space-y-1">
                <Label htmlFor="r-trigger" className="text-xs">When</Label>
                <select id="r-trigger" value={draft.trigger} onChange={(e) => setDraft({ ...draft, trigger: e.target.value as AutomationTrigger, conditions: [] })} className="h-8 w-full rounded-md border bg-background px-2 text-xs">
                  {TRIGGERS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={draft.enabled} onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })} /> Enabled</label>
            </div>
            <div className="space-y-2">
              <div className="kpi-label">Only if</div>
              {draft.conditions.map((c, i) => (
                <div key={i} className="flex gap-1">
                  <select aria-label="Field" value={c.field} onChange={(e) => setCondition(i, { field: e.target.value })} className="h-8 rounded-md border bg-background px-1 text-xs">{fields.map((f) => <option key={f}>{f}</option>)}</select>
                  <select aria-label="Operator" value={c.op} onChange={(e) => setCondition(i, { op: e.target.value as AutomationCondition['op'] })} className="h-8 rounded-md border bg-background px-1 text-xs">
                    <option value="equals">equals</option><option value="not_equals">is not</option><option value="contains">contains</option><option value="greater_than">greater than</option>
                  </select>
                  <Input aria-label="Value" value={c.value} onChange={(e) => setCondition(i, { value: e.target.value })} className="h-8 text-xs" />
                  <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Remove condition" onClick={() => setDraft({ ...draft, conditions: draft.conditions.filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></Button>
                </div>
              ))}
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setDraft({ ...draft, conditions: [...draft.conditions, { field: fields[0] ?? 'subject', op: 'contains', value: '' }] })}>Add condition</Button>
              <p className="text-[11px] text-muted-foreground">No conditions means every event runs the rule.</p>
            </div>
            <div className="space-y-2">
              <div className="kpi-label">Then</div>
              {draft.actions.map((a, i) => (
                <div key={i} className="space-y-1 rounded-lg border border-[hsl(var(--glass-border))] p-2">
                  <div className="flex gap-1">
                    <select aria-label="Action" value={a.type} onChange={(e) => setAction(i, { type: e.target.value as AutomationAction['type'], target: e.target.value === 'notify_role' ? 'delivery_lead' : e.target.value === 'webhook' ? webhooks[0]?.id ?? '' : e.target.value === 'notify_user' ? member.id : '' })} className="h-8 flex-1 rounded-md border bg-background px-1 text-xs">
                      <option value="notify_role">Notify everyone with role</option>
                      <option value="notify_user">Notify a person</option>
                      <option value="notify_project_manager">Notify the project manager</option>
                      <option value="webhook">Send to webhook</option>
                    </select>
                    <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Remove action" onClick={() => setDraft({ ...draft, actions: draft.actions.filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                  {a.type === 'notify_role' && <select aria-label="Role" value={a.target} onChange={(e) => setAction(i, { target: e.target.value })} className="h-8 w-full rounded-md border bg-background px-1 text-xs">{ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>}
                  {a.type === 'notify_user' && <select aria-label="Person" value={a.target} onChange={(e) => setAction(i, { target: e.target.value })} className="h-8 w-full rounded-md border bg-background px-1 text-xs">{data.members.filter((m) => m.active && m.role !== 'client_guest').map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select>}
                  {a.type === 'webhook' && (webhooks.length ? <select aria-label="Webhook" value={a.target} onChange={(e) => setAction(i, { target: e.target.value })} className="h-8 w-full rounded-md border bg-background px-1 text-xs">{webhooks.map((w) => <option key={w.id} value={w.id}>{String(w.settings.url)}</option>)}</select> : <p className="text-[11px] text-amber-400">Set up an outgoing webhook under Integrations first.</p>)}
                  <Input aria-label="Message" value={a.message} onChange={(e) => setAction(i, { message: e.target.value })} className="h-8 text-xs" placeholder="Message, e.g. {{actor}}: {{subject}}" />
                </div>
              ))}
              <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => setDraft({ ...draft, actions: [...draft.actions, { type: 'notify_project_manager', target: '', message: '{{subject}}' }] })}>Add action</Button>
              <p className="text-[11px] text-muted-foreground">Placeholders: {fields.map((f) => `{{${f}}}`).join(' ')}</p>
            </div>
          </div>
          <div className="mt-4 flex gap-2"><Button size="sm" onClick={save}>Save rule</Button><Button size="sm" variant="ghost" onClick={() => setDraft(null)}>Cancel</Button></div>
        </Panel>
      )}

      <div className="grid gap-3 xl:grid-cols-3">
        <Panel title="Rules" subtitle="Evaluated in order of creation" className="xl:col-span-2">
          {data.automation_rules.length === 0 ? <EmptyNote><Workflow className="mx-auto mb-1 h-4 w-4" />No rules yet.</EmptyNote> : (
            <ul className="space-y-2">
              {data.automation_rules.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-[hsl(var(--glass-border))] bg-muted/20 p-3">
                  <span className="grid h-8 w-8 place-items-center rounded-lg bg-primary/15 text-primary"><Zap className="h-4 w-4" /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-medium"><StatusDot tone={r.enabled ? 'ok' : 'idle'} /> {r.name}</div>
                    <div className="text-[11px] text-muted-foreground">
                      When <span className="text-foreground">{TRIGGERS.find((t) => t.value === r.trigger)?.label}</span>
                      {r.conditions.length > 0 && ` · ${r.conditions.length} condition(s)`} · {r.actions.length} action(s) · ran {r.run_count}×
                      {r.last_run_at && ` · last ${new Date(r.last_run_at).toLocaleString()}`}
                    </div>
                  </div>
                  {canManage && (
                    <div className="flex gap-1">
                      <Button size="icon" variant="ghost" className="h-8 w-8" aria-label={r.enabled ? 'Disable rule' : 'Enable rule'} onClick={() => { try { workpulseEngine.saveAutomationRule(member, { ...r, enabled: !r.enabled }) } catch (e) { toast.error((e as Error).message) } }}><Power className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8" aria-label="Edit rule" onClick={() => setDraft({ id: r.id, name: r.name, trigger: r.trigger, conditions: r.conditions, actions: r.actions, enabled: r.enabled })}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button size="icon" variant="ghost" className="h-8 w-8 text-red-400" aria-label="Delete rule" onClick={() => { workpulseEngine.deleteAutomationRule(member, r.id); toast.success('Rule deleted.') }}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Run history" subtitle="Latest 25 evaluations">
          {runs.length === 0 ? <EmptyNote>No runs yet.</EmptyNote> : (
            <ul className="space-y-2 text-xs">
              {runs.map((run) => (
                <li key={run.id} className="flex gap-2">
                  <StatusDot tone={run.status === 'success' ? 'ok' : run.status === 'failed' ? 'crit' : run.status === 'queued' ? 'info' : 'idle'} />
                  <div className="min-w-0">
                    <div className="truncate font-medium">{data.automation_rules.find((r) => r.id === run.rule_id)?.name ?? 'Deleted rule'}</div>
                    <div className="text-[11px] text-muted-foreground">{run.status} · {run.detail} · {new Date(run.created_at).toLocaleString()}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-muted-foreground">Webhook actions are delivered by the automation-dispatch Edge Function, which signs each payload. In the local demo they stay queued.</p>
        </Panel>
      </div>
    </div>
  )
}
