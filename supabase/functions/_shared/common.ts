// Shared helpers for WorkPulse Edge Functions (Deno). Secrets come only from function environment variables.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2'

export const env = (name: string, required = true): string => {
  const v = Deno.env.get(name) ?? ''
  if (required && !v) throw new HttpError(503, `Server is not configured: ${name} is missing.`)
  return v
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

const allowedOrigin = () => Deno.env.get('APP_URL') ?? '*'
export const cors = () => ({
  'Access-Control-Allow-Origin': allowedOrigin(),
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
})

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...cors() } })

export function handle(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: cors() })
    try {
      return await fn(req)
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500
      console.error(err)
      return json({ error: err instanceof Error ? err.message : 'Unexpected error' }, status)
    }
  }
}

/** Service-role client: bypasses RLS, so every use must re-check the caller's organization and role. */
export const admin = (): SupabaseClient => createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } })

/** Resolves the signed-in caller from their JWT and loads their profile. */
export async function caller(req: Request) {
  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  if (!token) throw new HttpError(401, 'Sign in required.')
  const db = admin()
  const { data: u, error } = await db.auth.getUser(token)
  if (error || !u.user) throw new HttpError(401, 'Invalid session.')
  const { data: profile } = await db.from('profiles').select('id, org_id, role, active, email').eq('id', u.user.id).single()
  if (!profile?.active || !profile.org_id) throw new HttpError(403, 'No active organization membership.')
  return { db, user: u.user, profile: profile as { id: string; org_id: string; role: string; active: boolean; email: string } }
}

const enc = new TextEncoder()
export async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message))
  return Array.from(new Uint8Array(sig)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let r = 0
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return r === 0
}
