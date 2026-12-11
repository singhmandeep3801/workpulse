import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { workpulseEngine } from '@/lib/backend/workpulseStore'
import { activeBackendMode, getSupabaseClient } from '@/lib/supabase'
import { isDemoMode } from '@/lib/demoMode'
import type { MemberProfile, Organization, OrgRole, SessionContext } from '@/types'

interface AuthContextValue {
  session: SessionContext | null
  member: MemberProfile | null
  organization: Organization | null
  role: OrgRole | null
  loading: boolean
  backendMode: 'local' | 'supabase'
  login: (email: string, password: string) => Promise<SessionContext>
  signupWorkspaceOwner: (input: { full_name: string; email: string; password: string; org_name: string; workspace_name?: string }) => Promise<SessionContext>
  acceptInvitation: (token: string, input: { full_name: string; password: string; job_title?: string }) => Promise<SessionContext>
  switchPersona: (memberId: string) => void
  signOut: () => Promise<void>
  refreshSession: () => void
}

const AuthCtx = createContext<AuthContextValue | null>(null)

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthCtx)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<SessionContext | null>(null)
  const [loading, setLoading] = useState(true)

  const refreshSession = useCallback(() => {
    const persisted = workpulseEngine.getPersistedSession()
    setSession(persisted)
  }, [])

  useEffect(() => {
    const init = async () => {
      if (activeBackendMode === 'supabase') {
        const sb = getSupabaseClient()
        if (sb) {
          const { data } = await sb.auth.getSession()
          if (data.session?.user) {
            // Hydrate session if Supabase profile exists, else fall back cleanly
            const persisted = workpulseEngine.getPersistedSession()
            setSession(persisted)
          }
        }
      } else {
        const persisted = workpulseEngine.getPersistedSession()
        setSession(persisted)
      }
      setLoading(false)
    }
    init()

    const unsubscribe = workpulseEngine.subscribe(() => {
      const latest = workpulseEngine.getPersistedSession()
      setSession(latest)
    })
    return unsubscribe
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    if (activeBackendMode === 'supabase') {
      const sb = getSupabaseClient()
      if (sb) {
        const { error } = await sb.auth.signInWithPassword({ email, password })
        if (error) throw new Error(error.message)
      }
    }
    const ctx = workpulseEngine.login(email, password)
    setSession(ctx)
    return ctx
  }, [])

  const signupWorkspaceOwner = useCallback(async (input: { full_name: string; email: string; password: string; org_name: string; workspace_name?: string }) => {
    if (activeBackendMode === 'supabase') {
      const sb = getSupabaseClient()
      if (sb) {
        const { error } = await sb.auth.signUp({
          email: input.email,
          password: input.password,
          options: { data: { full_name: input.full_name, org_name: input.org_name } },
        })
        if (error) throw new Error(error.message)
      }
    }
    const ctx = workpulseEngine.signupWorkspaceOwner(input)
    setSession(ctx)
    return ctx
  }, [])

  const acceptInvitation = useCallback(async (token: string, input: { full_name: string; password: string; job_title?: string }) => {
    const ctx = workpulseEngine.acceptInvitation(token, input)
    setSession(ctx)
    return ctx
  }, [])

  const switchPersona = useCallback((memberId: string) => {
    if (!isDemoMode) throw new Error('Persona switching is only available in demo mode.')
    const ctx = workpulseEngine.switchSessionMember(memberId)
    setSession(ctx)
  }, [])

  const signOut = useCallback(async () => {
    if (activeBackendMode === 'supabase') {
      const sb = getSupabaseClient()
      if (sb) await sb.auth.signOut()
    }
    workpulseEngine.logout()
    setSession(null)
  }, [])

  return (
    <AuthCtx.Provider
      value={{
        session,
        member: session?.member ?? null,
        organization: session?.organization ?? null,
        role: session?.member.role ?? null,
        loading,
        backendMode: activeBackendMode,
        login,
        signupWorkspaceOwner,
        acceptInvitation,
        switchPersona,
        signOut,
        refreshSession,
      }}
    >
      {children}
    </AuthCtx.Provider>
  )
}
