import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useNavigate } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { ROLE_LABELS } from '@/lib/domain/permissions'
import { DEMO_PASSWORD } from '@/lib/backend/seedData'
import { isDemoMode } from '@/lib/demoMode'
import { AvatarChip, WorkflowPipelineDiagram } from '@/components/VisualPrimitives'
import { WorkPulseLogo } from '@/components/BrandIcons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const schema = z.object({
  email: z.string().email('Enter a valid work email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
})
type FormValues = z.infer<typeof schema>

const QUICK_DEMO_ACCOUNTS = [
  { email: 'jordan.lead@northstar.work', label: 'Jordan Blake', badge: 'Delivery Lead', org: 'Northstar', dest: '/' },
  { email: 'wes.eng@northstar.work', label: 'Wes Carter', badge: 'Worker (130% load)', org: 'Northstar', dest: '/my-work' },
  { email: 'maya.pm@northstar.work', label: 'Maya Chen', badge: 'Project Manager', org: 'Northstar', dest: '/timesheets' },
  { email: 'sophia.fin@northstar.work', label: 'Sophia Patel', badge: 'Finance', org: 'Northstar', dest: '/finance' },
  { email: 'priya.admin@northstar.work', label: 'Priya Nair', badge: 'Admin', org: 'Northstar', dest: '/admin' },
  { email: 'claire.client@helion.example', label: 'Claire Vance', badge: 'Client Guest', org: 'Helion Portal', dest: '/client-portal' },
  { email: 'diana.owner@meridian.work', label: 'Diana Sterling', badge: 'Isolated Org 2', org: 'Meridian', dest: '/' },
]

export default function Login() {
  const { login, backendMode } = useAuth()
  const navigate = useNavigate()
  const [authError, setAuthError] = useState('')
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
  })

  const routeForRole = (role: string) => {
    if (role === 'client_guest') return '/client-portal'
    if (role === 'worker') return '/my-work'
    return '/'
  }

  const onSubmit = async (v: FormValues) => {
    setAuthError('')
    try {
      const ctx = await login(v.email, v.password)
      toast.success(`Signed in as ${ctx.member.full_name}`)
      navigate(routeForRole(ctx.member.role))
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in'
      setAuthError(msg)
      toast.error(msg)
    }
  }

  const handleQuickDemo = async (email: string, dest: string) => {
    if (!isDemoMode) return
    setAuthError('')
    try {
      const ctx = await login(email, DEMO_PASSWORD)
      toast.success(`Signed in as ${ctx.member.full_name} (${ROLE_LABELS[ctx.member.role]})`)
      navigate(dest)
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Demo login failed')
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8">
      <div className="mx-auto max-w-5xl space-y-6">
        {/* Visual Platform Map at Top so New Users Grasp WorkPulse in 3 Seconds */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <WorkPulseLogo size="lg" subtitle="Visual Work Operations" />
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-800 whitespace-nowrap">
                <ShieldCheck className="h-3.5 w-3.5" /> Zero Surveillance
              </span>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800 border border-blue-200 whitespace-nowrap shrink-0">
                {backendMode === 'local' ? 'Local Persistent Engine' : 'Supabase Auth'}
              </span>
            </div>
          </div>

          {isDemoMode && (
          <WorkflowPipelineDiagram
            intakeCount={3}
            activeProjects={6}
            overallocatedCount={3}
            pendingTimesheets={1}
            marginPct={42}
            publishedProjects={2}
            canFinance={true}
            interactive={false}
          />
          )}
        </div>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Quick Visual Role Picker (demo mode only: signs in with the shared demo password) */}
          {isDemoMode && (
          <div className="lg:col-span-7">
            <Card className="shadow-sm">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm">One-Click Role Preview</CardTitle>
              </CardHeader>
              <CardContent className="grid gap-2 sm:grid-cols-2">
                {QUICK_DEMO_ACCOUNTS.map((acct) => (
                  <button
                    key={acct.email}
                    type="button"
                    onClick={() => handleQuickDemo(acct.email, acct.dest)}
                    className="flex items-center justify-between gap-2 rounded-lg border bg-background p-2.5 text-left transition hover:border-blue-400 hover:bg-blue-50/40"
                  >
                    <AvatarChip name={acct.label} subtitle={acct.badge} size="md" />
                    <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      {acct.org}
                    </span>
                  </button>
                ))}
              </CardContent>
            </Card>
          </div>
          )}

          {/* Standard Sign-In Form */}
          <div className={isDemoMode ? 'lg:col-span-5' : 'lg:col-span-6 lg:col-start-4'}>
            <Card className="shadow-sm">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Sign in with Email</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
                  {authError && (
                    <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-2.5 text-xs text-red-800">
                      {authError}
                    </div>
                  )}
                  <div className="space-y-1">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register('email')} />
                    {errors.email && <p role="alert" className="text-xs text-red-600">{errors.email.message}</p>}
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      <Link to="/forgot-password" className="text-xs text-blue-700 hover:underline">Forgot?</Link>
                    </div>
                    <Input id="password" type="password" autoComplete="current-password" aria-invalid={!!errors.password} {...register('password')} />
                    {errors.password && <p role="alert" className="text-xs text-red-600">{errors.password.message}</p>}
                  </div>
                  <Button type="submit" className="w-full" disabled={isSubmitting}>
                    {isSubmitting ? 'Signing in…' : 'Sign in'}
                  </Button>
                  <div className="flex justify-between border-t pt-3 text-xs text-muted-foreground">
                    <Link className="font-medium text-blue-700 hover:underline" to="/signup">New Workspace</Link>
                    <Link className="font-medium text-blue-700 hover:underline" to="/invite">Use Invite Token</Link>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </main>
  )
}
