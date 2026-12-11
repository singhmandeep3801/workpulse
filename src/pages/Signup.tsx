import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Link, useNavigate } from 'react-router-dom'
import { Building2, ShieldCheck, Users } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/context/AuthContext'
import { WorkPulseLogo } from '@/components/BrandIcons'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

const schema = z.object({
  full_name: z.string().trim().min(2, 'Enter your full name').max(100),
  org_name: z.string().trim().min(2, 'Enter your organization name').max(100),
  workspace_name: z.string().trim().max(100).optional(),
  email: z.string().email('Enter a valid work email'),
  password: z.string().min(8, 'Min 8 characters'),
})
type FormValues = z.infer<typeof schema>

export default function Signup() {
  const { signupWorkspaceOwner } = useAuth()
  const navigate = useNavigate()
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { workspace_name: 'Main Workspace' },
  })

  const onSubmit = async (v: FormValues) => {
    try {
      const ctx = await signupWorkspaceOwner(v)
      toast.success(`Created "${ctx.organization.name}" as Organization Owner.`)
      navigate('/admin')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Signup failed')
    }
  }

  return (
    <main className="min-h-screen grid place-items-center bg-slate-50 p-4">
      <div className="w-full max-w-md space-y-4">
        <div className="flex justify-center"><WorkPulseLogo size="lg" subtitle="Commercial Work Operations" /></div>
        <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
          <div className="rounded-lg border bg-white p-2.5"><Building2 className="mx-auto mb-1 h-4 w-4 text-blue-600" />1. Create Org</div>
          <div className="rounded-lg border bg-white p-2.5"><Users className="mx-auto mb-1 h-4 w-4 text-indigo-600" />2. Invite Team</div>
          <div className="rounded-lg border bg-white p-2.5"><ShieldCheck className="mx-auto mb-1 h-4 w-4 text-emerald-600" />3. Isolated Tenant</div>
        </div>

        <Card className="shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">Create WorkPulse Workspace</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
              <div className="space-y-1"><Label htmlFor="full_name">Full Name</Label><Input id="full_name" autoComplete="name" {...register('full_name')} />{errors.full_name && <p role="alert" className="text-xs text-red-600">{errors.full_name.message}</p>}</div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1"><Label htmlFor="org_name">Organization</Label><Input id="org_name" placeholder="Harbor Co" {...register('org_name')} />{errors.org_name && <p role="alert" className="text-xs text-red-600">{errors.org_name.message}</p>}</div>
                <div className="space-y-1"><Label htmlFor="workspace_name">Workspace</Label><Input id="workspace_name" {...register('workspace_name')} /></div>
              </div>
              <div className="space-y-1"><Label htmlFor="email">Work Email</Label><Input id="email" type="email" autoComplete="email" {...register('email')} />{errors.email && <p role="alert" className="text-xs text-red-600">{errors.email.message}</p>}</div>
              <div className="space-y-1"><Label htmlFor="password">Password (min 8)</Label><Input id="password" type="password" autoComplete="new-password" {...register('password')} />{errors.password && <p role="alert" className="text-xs text-red-600">{errors.password.message}</p>}</div>
              <Button type="submit" className="w-full" disabled={isSubmitting}>{isSubmitting ? 'Creating…' : 'Create Workspace'}</Button>
              <div className="flex justify-between border-t pt-3 text-xs text-muted-foreground">
                <Link className="font-medium text-blue-700 hover:underline" to="/login">Sign in</Link>
                <Link className="font-medium text-blue-700 hover:underline" to="/invite">Have an invite?</Link>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </main>
  )
}
