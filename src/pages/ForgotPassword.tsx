import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { KeyRound } from 'lucide-react'
import { toast } from 'sonner'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { activeBackendMode, getSupabaseClient } from '@/lib/supabase'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

export default function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [statusMessage, setStatusMessage] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    try {
      const sb = getSupabaseClient()
      if (activeBackendMode === 'supabase' && sb) {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/profile` })
        if (error) throw new Error(error.message)
        setStatusMessage('If an account exists for that address, a reset link is on its way.')
        return
      }
      const res = workpulseEngine.requestPasswordRecovery(email)
      setStatusMessage(res.message)
      toast.info('Recovery checked.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Request failed')
    }
  }

  return (
    <main className="min-h-screen grid place-items-center bg-slate-50 p-4">
      <Card className="w-full max-w-md shadow-sm">
        <CardHeader className="flex flex-row items-center gap-3 pb-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><KeyRound className="h-5 w-5" /></div>
          <CardTitle className="text-lg">Password Recovery</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleSubmit} className="space-y-3">
            <div className="space-y-1"><Label htmlFor="rec-email">Work Email</Label><Input id="rec-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
            <Button type="submit" className="w-full">Send Recovery Link</Button>
          </form>
          {statusMessage && (
            <div role="status" className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-950">{statusMessage}</div>
          )}
          <p className="text-center text-xs text-muted-foreground border-t pt-3">
            <Link to="/login" className="text-blue-700 hover:underline font-medium">Return to Sign in</Link>
          </p>
        </CardContent>
      </Card>
    </main>
  )
}
