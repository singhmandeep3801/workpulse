import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, MailOpen } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { WorkPulseLogo } from '@/components/BrandIcons'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { activeBackendMode } from '@/lib/supabase'
import { ROLE_LABELS } from '@/lib/domain/permissions'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function AcceptInvite() {
  const { token: urlToken } = useParams()
  const { acceptInvitation } = useAuth()
  const navigate = useNavigate()

  const [tokenInput, setTokenInput] = useState(urlToken ?? '')
  const [checked, setChecked] = useState<ReturnType<typeof workpulseEngine.inspectInvitation> | null>(null)
  const [inspectError, setInspectError] = useState('')
  const [fullName, setFullName] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [password, setPassword] = useState('')
  const [email, setEmail] = useState('')
  const cloud = activeBackendMode === 'supabase'
  const [cloudReady, setCloudReady] = useState(false)

  const validateToken = (t: string) => {
    setInspectError('')
    setChecked(null)
    if (!t.trim()) return
    // With Supabase, invitations are only readable by their organization; the token is checked on acceptance.
    if (cloud) { setCloudReady(true); return }
    try {
      setChecked(workpulseEngine.inspectInvitation(t))
    } catch (err) {
      setInspectError(err instanceof Error ? err.message : 'Invalid invitation token.')
    }
  }

  useEffect(() => {
    if (urlToken) {
      setTokenInput(urlToken)
      validateToken(urlToken)
    }
  }, [urlToken])

  const handleAccept = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const ctx = await acceptInvitation(tokenInput.trim(), { full_name: fullName, password, job_title: jobTitle, email })
      toast.success(`Joined ${ctx.organization.name} as ${ROLE_LABELS[ctx.member.role]}.`)
      navigate(ctx.member.role === 'client_guest' ? '/client-portal' : ctx.member.role === 'worker' ? '/my-work' : '/')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not accept invitation')
    }
  }

  return (
    <main className="min-h-screen grid place-items-center bg-slate-50 p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex justify-center"><WorkPulseLogo size="md" subtitle="Workspace Invitation" /></div>
      <Card className="w-full shadow-sm">
        <CardHeader className="flex flex-row items-center gap-3 pb-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><MailOpen className="h-5 w-5" /></div>
          <CardTitle className="text-lg">Accept Invitation</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div className="flex gap-2">
            <Input value={tokenInput} onChange={(e) => setTokenInput(e.target.value)} placeholder="Invite token (e.g. ns-invite-valid-2026)" aria-label="Invitation token" />
            <Button type="button" variant="outline" onClick={() => validateToken(tokenInput)}>Verify</Button>
          </div>

          {inspectError && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-red-300 bg-red-50 p-3 text-red-900">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
              <span>{inspectError}</span>
            </div>
          )}

          {checked && !checked.valid && (
            <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-950">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
              <div><div className="font-semibold">Invitation unavailable</div><p>{checked.reason}</p></div>
            </div>
          )}

          {((checked && checked.valid) || cloudReady) && (
            <form onSubmit={handleAccept} className="space-y-3">
              {checked && checked.valid ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-950 space-y-1">
                  <div className="flex items-center gap-1.5 font-semibold"><CheckCircle2 className="h-4 w-4 text-emerald-700" /> Verified</div>
                  <div><strong>{checked.orgName}</strong> · {ROLE_LABELS[checked.invitation.role]}{checked.teamName ? ` · ${checked.teamName}` : ''}</div>
                  <div className="font-mono text-[11px]">{checked.invitation.email}</div>
                </div>
              ) : (
                <div className="space-y-1"><Label htmlFor="acc-email">Invited email address</Label><Input id="acc-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              )}
              <div className="space-y-1"><Label htmlFor="acc-name">Full Name</Label><Input id="acc-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor="acc-title">Job Title</Label><Input id="acc-title" value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Senior Engineer" /></div>
              <div className="space-y-1"><Label htmlFor="acc-pw">Password (min 8)</Label><Input id="acc-pw" type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
              <Button type="submit" className="w-full">Join Workspace</Button>
            </form>
          )}

          <p className="text-center text-muted-foreground border-t pt-3">
            <Link to="/login" className="text-blue-700 hover:underline font-medium">Back to Sign in</Link>
          </p>
        </CardContent>
      </Card>
      </div>
    </main>
  )
}
