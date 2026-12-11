import { useState, type FormEvent } from 'react'
import {
  Building2,
  CheckCircle2,
  CircleSlash,
  Copy,
  Download,
  History,
  MailPlus,
  RefreshCw,
  Server,
  ShieldAlert,
  UserMinus,
  Users,
} from 'lucide-react'
import { AvatarChip, HorizontalMeter } from '@/components/VisualPrimitives'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { useWorkspaceData } from '@/hooks/useWorkspaceData'
import { hasPermission, ROLE_LABELS } from '@/lib/domain/permissions'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { supabaseConfigStatus } from '@/lib/supabase'
import { downloadCsv, PermissionDeniedState } from '@/components/StatusPrimitives'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import type { OrgRole } from '@/types'
import { isDemoMode } from '@/lib/demoMode'

type AdminTab = 'members' | 'invitations' | 'workspaces' | 'settings' | 'audit' | 'integrations'

export default function Admin() {
  const { member, role, organization } = useAuth()
  const { data } = useWorkspaceData()
  const [tab, setTab] = useState<AdminTab>('members')

  // Invite form
  const [invEmail, setInvEmail] = useState('')
  const [invRole, setInvRole] = useState<OrgRole>('worker')
  const [invTeamId, setInvTeamId] = useState('')
  const [invClientId, setInvClientId] = useState('')
  const [invDays, setInvDays] = useState('7')

  // Workspace / Team forms
  const [wsName, setWsName] = useState('')
  const [wsDesc, setWsDesc] = useState('')
  const [teamName, setTeamName] = useState('')

  // Settings form
  const [tz, setTz] = useState(organization?.settings.timezone ?? 'America/New_York')
  const [currency, setCurrency] = useState(organization?.settings.currency ?? 'USD')
  const [retention, setRetention] = useState(String(organization?.settings.retention_days ?? 730))
  const [holName, setHolName] = useState('')
  const [holDate, setHolDate] = useState('')

  // Controlled failure test toggle
  const [simFail, setSimFail] = useState(() => workpulseEngine.isSimulatedSaveFailureEnabled())

  if (!hasPermission(role, 'admin.manage_org') && !hasPermission(role, 'admin.audit_view')) {
    return (
      <PermissionDeniedState
        title="Administration restricted"
        description="Organization administration, invitations, role assignments, and settings are restricted to Org Owners and Admins."
      />
    )
  }

  if (!data || !member || !organization) return null

  const canManageMembers = hasPermission(role, 'admin.manage_members')
  const canManageOrg = hasPermission(role, 'admin.manage_org')

  const handleInvite = (e: FormEvent) => {
    e.preventDefault()
    try {
      const created = workpulseEngine.createInvitation(member, {
        email: invEmail,
        role: invRole,
        team_id: invRole === 'client_guest' ? null : (invTeamId || data.teams[0]?.id || null),
        client_id: invRole === 'client_guest' ? (invClientId || data.clients[0]?.id || null) : null,
        expires_in_days: Number(invDays) || 7,
      })
      toast.success(`Invitation created for ${created.email}. Invite token: ${created.token}`)
      setInvEmail('')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Invitation failed')
    }
  }

  const handleSaveSettings = (e: FormEvent) => {
    e.preventDefault()
    try {
      workpulseEngine.updateOrganizationSettings(
        member,
        { timezone: tz, currency, retention_days: Number(retention) || 365 },
        organization.version
      )
      toast.success('Organization settings saved and logged to audit history.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save settings')
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight">Administration</h1>
          <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium text-muted-foreground">{organization.name}</span>
        </div>
      </div>

      {/* Visual Admin Overview Strip */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Users className="h-5 w-5" /></div>
            <div>
              <div className="text-[11px] text-muted-foreground">Active Members</div>
              <div className="font-mono text-lg font-bold">{data.members.filter((m) => m.active).length} / {data.members.length}</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600"><MailPlus className="h-5 w-5" /></div>
            <div>
              <div className="text-[11px] text-muted-foreground">Pending Invites</div>
              <div className="font-mono text-lg font-bold">{data.invitations.filter((i) => i.status === 'pending' && new Date(i.expires_at).getTime() >= Date.now()).length}</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Building2 className="h-5 w-5" /></div>
            <div>
              <div className="text-[11px] text-muted-foreground">Teams &amp; Spaces</div>
              <div className="font-mono text-lg font-bold">{data.teams.length} teams · {data.workspaces.length} ws</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-3.5">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-800"><Server className="h-5 w-5" /></div>
            <div>
              <div className="text-[11px] text-muted-foreground">Backend Mode</div>
              <div className="font-mono text-sm font-bold uppercase text-blue-700">{supabaseConfigStatus.mode}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap gap-1 border-b pb-2" role="tablist">
        {([
          ['members', `Members (${data.members.length})`, Users],
          ['invitations', `Invitations (${data.invitations.length})`, MailPlus],
          ['workspaces', `Workspaces & Teams (${data.teams.length})`, Building2],
          ['settings', 'Settings & Holidays', Server],
          ['audit', `Audit Log (${data.audit_logs.length})`, History],
          ['integrations', 'Integrations & Diagnostics', ShieldAlert],
        ] as [AdminTab, string, typeof Users][]).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${tab === key ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted'}`}
          >
            <Icon className="h-3.5 w-3.5" /> {label}
          </button>
        ))}
      </div>

      {/* TAB 1: MEMBER DIRECTORY */}
      {tab === 'members' && (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Member</th>
                  <th className="px-3 py-2.5 font-medium">Role</th>
                  <th className="px-3 py-2.5 font-medium">Team</th>
                  <th className="px-3 py-2.5 font-medium">Skills &amp; Title</th>
                  <th className="px-3 py-2.5 text-right font-medium">Capacity</th>
                  <th className="px-4 py-2.5 text-right font-medium">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.members.map((m) => (
                  <tr key={m.id} className={!m.active ? 'opacity-50 bg-muted/30' : ''}>
                    <td className="px-4 py-2.5">
                      <AvatarChip name={m.full_name} subtitle={m.email} size="sm" />
                    </td>
                    <td className="px-3 py-2.5">
                      {canManageMembers &&
                      m.id !== member.id &&
                      m.role !== 'client_guest' &&
                      (role === 'org_owner' || (m.role !== 'org_owner' && m.role !== 'admin')) ? (
                        <select
                          aria-label={`Role for ${m.full_name}`}
                          value={m.role}
                          onChange={(e) => {
                            try {
                              workpulseEngine.updateMemberAdmin(member, m.id, { role: e.target.value as OrgRole })
                              toast.success(`Updated ${m.full_name} role to ${ROLE_LABELS[e.target.value as OrgRole]}.`)
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : 'Update failed')
                            }
                          }}
                          className="h-7 rounded border bg-background px-1.5 text-xs"
                        >
                          {(Object.keys(ROLE_LABELS) as OrgRole[])
                            .filter((r) => r !== 'client_guest')
                            .filter((r) => role === 'org_owner' || (r !== 'org_owner' && r !== 'admin'))
                            .map((r) => (
                            <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                          ))}
                        </select>
                      ) : (
                        <span className="font-medium">{ROLE_LABELS[m.role]}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      {canManageMembers && m.role !== 'client_guest' ? (
                        <select
                          aria-label={`Team for ${m.full_name}`}
                          value={m.team_id ?? ''}
                          onChange={(e) => {
                            workpulseEngine.updateMemberAdmin(member, m.id, { team_id: e.target.value || null })
                            toast.success(`Moved ${m.full_name} to new team.`)
                          }}
                          className="h-7 rounded border bg-background px-1.5 text-xs"
                        >
                          <option value="">No Team</option>
                          {data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                      ) : (
                        <span>{data.teams.find((t) => t.id === m.team_id)?.name ?? (m.role === 'client_guest' ? 'External Client' : '—')}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div>{m.job_title}</div>
                      <div className="text-[10px] text-muted-foreground">{m.skills.join(', ') || '—'}</div>
                    </td>
                    <td className="px-3 py-2.5 w-28">
                      <div className="flex items-center gap-1.5">
                        <HorizontalMeter value={m.weekly_capacity_hours} max={40} tone="blue" height="h-1.5" />
                        <span className="font-mono text-[11px]">{m.weekly_capacity_hours}h</span>
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {canManageMembers && m.id !== member.id && (role === 'org_owner' || m.role !== 'org_owner') && (
                        <Button
                          size="sm"
                          variant={m.active ? 'outline' : 'default'}
                          className="h-7 px-2 text-[11px] gap-1"
                          onClick={() => {
                            try {
                              workpulseEngine.updateMemberAdmin(member, m.id, { active: !m.active })
                              toast.success(m.active ? `Revoked workspace access for ${m.full_name}.` : `Restored access for ${m.full_name}.`)
                            } catch (err) {
                              toast.error(err instanceof Error ? err.message : 'Action failed')
                            }
                          }}
                        >
                          <UserMinus className="h-3 w-3" /> {m.active ? 'Revoke' : 'Restore'}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* TAB 2: INVITATIONS */}
      {tab === 'invitations' && (
        <div className="space-y-4">
          {canManageMembers && (
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm">Send Authorized Workspace Invitation</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={handleInvite} className="grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-6 items-end">
                  <div className="lg:col-span-2 space-y-1">
                    <Label htmlFor="inv-email">Work Email</Label>
                    <Input id="inv-email" type="email" required value={invEmail} onChange={(e) => setInvEmail(e.target.value)} placeholder="teammate@company.com" className="h-8 text-xs" />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="inv-role">Authorized Role</Label>
                    <select id="inv-role" value={invRole} onChange={(e) => setInvRole(e.target.value as OrgRole)} className="h-8 w-full rounded border bg-background px-2 text-xs">
                      {(Object.keys(ROLE_LABELS) as OrgRole[]).map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                    </select>
                  </div>
                  {invRole === 'client_guest' ? (
                    <div className="space-y-1">
                      <Label htmlFor="inv-client">Client Scope</Label>
                      <select id="inv-client" value={invClientId || data.clients[0]?.id || ''} onChange={(e) => setInvClientId(e.target.value)} className="h-8 w-full rounded border bg-background px-2 text-xs">
                        {data.clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Label htmlFor="inv-team">Team</Label>
                      <select id="inv-team" value={invTeamId || data.teams[0]?.id || ''} onChange={(e) => setInvTeamId(e.target.value)} className="h-8 w-full rounded border bg-background px-2 text-xs">
                        {data.teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label htmlFor="inv-days">Expires (days)</Label>
                    <Input id="inv-days" type="number" min={1} max={30} value={invDays} onChange={(e) => setInvDays(e.target.value)} className="h-8 text-xs" />
                  </div>
                  <Button type="submit" size="sm" className="h-8 text-xs">Generate Invite</Button>
                </form>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent className="overflow-x-auto p-0">
              <table className="w-full text-left text-xs">
                <thead className="border-b bg-muted/50 text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-medium">Invitee Email</th>
                    <th className="px-3 py-2 font-medium">Role &amp; Team</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Invite Token / Link</th>
                    <th className="px-4 py-2 text-right font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.invitations.map((inv) => {
                    const expired = inv.status === 'pending' && new Date(inv.expires_at).getTime() < Date.now()
                    const invitePath = `/invite/${inv.token}`
                    return (
                      <tr key={inv.id}>
                        <td className="px-4 py-2.5 font-medium">{inv.email}</td>
                        <td className="px-3 py-2.5">
                          {ROLE_LABELS[inv.role]}
                          {inv.team_id && ` · ${data.teams.find((t) => t.id === inv.team_id)?.name ?? ''}`}
                        </td>
                        <td className="px-3 py-2.5 uppercase font-medium">
                          {expired ? <span className="text-red-700">Expired</span> : inv.status}
                        </td>
                        <td className="px-3 py-2.5 font-mono text-[11px]">
                          {invitePath}
                          <button
                            type="button"
                            className="ml-2 inline-flex items-center text-blue-700 hover:underline"
                            onClick={() => {
                              navigator.clipboard?.writeText(`${window.location.origin}${invitePath}`)
                              toast.success(`Copied invite URL: ${invitePath}`)
                            }}
                          >
                            <Copy className="h-3 w-3 mr-0.5" /> Copy
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          {inv.status === 'pending' && !expired && canManageMembers && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-7 text-[11px]"
                              onClick={() => {
                                workpulseEngine.revokeInvitation(member, inv.id)
                                toast.info('Invitation revoked.')
                              }}
                            >
                              Revoke
                            </Button>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 3: WORKSPACES & TEAMS */}
      {tab === 'workspaces' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Workspaces ({data.workspaces.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              {data.workspaces.map((ws) => (
                <div key={ws.id} className="rounded border p-2.5">
                  <div className="font-semibold">{ws.name}</div>
                  <div className="text-muted-foreground">{ws.description}</div>
                </div>
              ))}
              {canManageOrg && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    try {
                      workpulseEngine.createWorkspace(member, { name: wsName, description: wsDesc })
                      setWsName(''); setWsDesc('')
                      toast.success('Workspace created.')
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Failed')
                    }
                  }}
                  className="space-y-2 border-t pt-3"
                >
                  <Input value={wsName} onChange={(e) => setWsName(e.target.value)} placeholder="New workspace name…" className="h-8 text-xs" required />
                  <Input value={wsDesc} onChange={(e) => setWsDesc(e.target.value)} placeholder="Description…" className="h-8 text-xs" />
                  <Button type="submit" size="sm" className="h-8 text-xs">Create Workspace</Button>
                </form>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Teams ({data.teams.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              {data.teams.map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded border p-2.5">
                  <span className="font-semibold">{t.name}</span>
                  <span className="text-muted-foreground">{data.members.filter((m) => m.team_id === t.id).length} member(s)</span>
                </div>
              ))}
              {canManageMembers && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    try {
                      workpulseEngine.createTeam(member, { name: teamName, workspace_id: data.workspaces[0]?.id ?? '', lead_id: member.id })
                      setTeamName('')
                      toast.success('Team added.')
                    } catch (err) {
                      toast.error(err instanceof Error ? err.message : 'Failed')
                    }
                  }}
                  className="flex gap-2 border-t pt-3"
                >
                  <Input value={teamName} onChange={(e) => setTeamName(e.target.value)} placeholder="New team name…" className="h-8 flex-1 text-xs" required />
                  <Button type="submit" size="sm" className="h-8 text-xs">Add Team</Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 4: SETTINGS & HOLIDAYS */}
      {tab === 'settings' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Organization Settings (v{organization.version})</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleSaveSettings} className="space-y-3 text-xs">
                <div className="space-y-1"><Label htmlFor="set-tz">Default Time Zone</Label><Input id="set-tz" value={tz} onChange={(e) => setTz(e.target.value)} /></div>
                <div className="space-y-1"><Label htmlFor="set-cur">Reporting Currency</Label>
                  <select id="set-cur" value={currency} onChange={(e) => setCurrency(e.target.value)} className="h-9 w-full rounded border bg-background px-2 text-xs">
                    <option value="USD">USD ($)</option><option value="EUR">EUR (€)</option><option value="GBP">GBP (£)</option><option value="CAD">CAD ($)</option>
                  </select>
                </div>
                <div className="space-y-1"><Label htmlFor="set-ret">Data Retention (days)</Label><Input id="set-ret" type="number" min={30} value={retention} onChange={(e) => setRetention(e.target.value)} /></div>
                {canManageOrg && <Button type="submit" size="sm">Save Organization Settings</Button>}
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">Company Holidays ({data.holidays.length})</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              {data.holidays.map((h) => (
                <div key={h.id} className="flex justify-between rounded border p-2">
                  <span className="font-medium">{h.name}</span>
                  <span className="font-mono text-muted-foreground">{h.date} ({h.hours}h)</span>
                </div>
              ))}
              {canManageOrg && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    workpulseEngine.addHoliday(member, { name: holName, date: holDate, hours: 8 })
                    setHolName(''); setHolDate('')
                    toast.success('Holiday added to capacity calendar.')
                  }}
                  className="flex gap-2 border-t pt-3"
                >
                  <Input value={holName} onChange={(e) => setHolName(e.target.value)} placeholder="Holiday name" className="h-8 flex-1 text-xs" required />
                  <Input type="date" value={holDate} onChange={(e) => setHolDate(e.target.value)} className="h-8 w-36 text-xs" required />
                  <Button type="submit" size="sm" className="h-8 text-xs">Add</Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* TAB 5: AUDIT HISTORY */}
      {tab === 'audit' && (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <table className="w-full text-left text-xs">
              <thead className="border-b bg-muted/50 text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">Timestamp</th>
                  <th className="px-3 py-2 font-medium">Actor</th>
                  <th className="px-3 py-2 font-medium">Action</th>
                  <th className="px-4 py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.audit_logs.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2 font-mono text-[11px] text-muted-foreground">{a.created_at.slice(0, 19).replace('T', ' ')}</td>
                    <td className="px-3 py-2 font-medium">{a.actor_name}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{a.action}</td>
                    <td className="px-4 py-2 text-muted-foreground">{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* TAB 6: INTEGRATIONS & DIAGNOSTICS */}
      {tab === 'integrations' && (
        <div className="grid gap-4 md:grid-cols-2 text-xs">
          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">System &amp; Connector Status</CardTitle></CardHeader>
            <CardContent className="grid gap-2 sm:grid-cols-2">
              {[
                { name: 'Persistence Engine', val: supabaseConfigStatus.mode.toUpperCase(), ok: true },
                { name: 'Realtime Sync', val: supabaseConfigStatus.mode === 'supabase' ? 'Supabase' : 'BroadcastChannel', ok: true },
                { name: 'Supabase Cloud', val: supabaseConfigStatus.configured ? (supabaseConfigStatus.mode === 'supabase' ? 'Configured · active backend' : 'Configured · local mode') : 'Not configured', ok: supabaseConfigStatus.configured },
                { name: 'Outbound SMTP', val: supabaseConfigStatus.smtpConfigured ? 'Configured' : 'In-App Inbox Only', ok: supabaseConfigStatus.smtpConfigured },
                { name: 'Accounting API', val: supabaseConfigStatus.accountingProvider === 'none' ? 'CSV Export Only' : supabaseConfigStatus.accountingProvider, ok: supabaseConfigStatus.accountingProvider !== 'none' },
              ].map((s) => (
                <div key={s.name} className={`flex items-center gap-2.5 rounded-lg border p-2.5 ${s.ok ? 'border-emerald-200 bg-emerald-50/40' : 'border-amber-200 bg-amber-50/40'}`}>
                  {s.ok ? <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700" /> : <CircleSlash className="h-4 w-4 shrink-0 text-amber-700" />}
                  <div className="min-w-0">
                    <div className="font-semibold truncate">{s.name}</div>
                    <div className="font-mono text-[10px] text-muted-foreground truncate">{s.val}</div>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2"><CardTitle className="text-sm">{isDemoMode ? 'Workspace Backup & Demo Controls' : 'Workspace Backup'}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {canManageOrg && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 text-xs"
                    onClick={() => {
                      const json = workpulseEngine.exportSnapshotJson(member)
                      downloadCsv(`workpulse-org-snapshot-${organization.slug}.json`, json)
                      toast.success('Exported tenant-scoped JSON backup.')
                    }}
                  >
                    <Download className="h-3.5 w-3.5" /> Export Org Snapshot JSON
                  </Button>
                  {isDemoMode && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 gap-1.5 text-xs"
                    onClick={() => {
                      if (window.confirm('Reset local demo dataset back to initial multi-organization seed?')) {
                        workpulseEngine.resetDemoData()
                        toast.success('Demo dataset reset.')
                      }
                    }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" /> Reset Demo Seed Data
                  </Button>
                  )}
                </div>
              )}

              {isDemoMode && (
              <div className="rounded border border-amber-200 bg-amber-50/60 p-3 space-y-2">
                <div className="font-semibold text-amber-950">Controlled Save-Failure Verification</div>
                <p className="text-muted-foreground">
                  Enable to simulate a transient 503 backend failure on the very next mutation so you can verify error recovery without data loss.
                </p>
                <label className="flex items-center gap-2 cursor-pointer font-medium">
                  <input
                    type="checkbox"
                    checked={simFail}
                    onChange={(e) => {
                      setSimFail(e.target.checked)
                      workpulseEngine.setSimulatedSaveFailure(e.target.checked)
                      toast.info(e.target.checked ? 'Next save will simulate a transient 503 failure.' : 'Normal save behavior restored.')
                    }}
                  />
                  <span>Fail next save operation (one-shot)</span>
                </label>
              </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
