import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const envUrl = import.meta.env?.VITE_SUPABASE_URL?.trim() || ''
const envAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY?.trim() || ''
const requestedMode = import.meta.env?.VITE_WORKPULSE_MODE?.trim().toLowerCase() || ''

export const isSupabaseConfigured = Boolean(envUrl && envAnonKey)
export const activeBackendMode: 'supabase' | 'local' =
  requestedMode === 'local'
    ? 'local'
    : requestedMode === 'supabase' && isSupabaseConfigured
      ? 'supabase'
      : isSupabaseConfigured
        ? 'supabase'
        : 'local'

export const supabaseConfigStatus = {
  mode: activeBackendMode,
  configured: isSupabaseConfigured,
  urlPreview: envUrl ? envUrl.replace(/^(https?:\/\/[^/]+).*$/, '$1') : null,
  realtimeEnabled: activeBackendMode === 'supabase',
  smtpConfigured: import.meta.env?.VITE_SMTP_STATUS === 'configured',
  accountingProvider: import.meta.env?.VITE_ACCOUNTING_PROVIDER || 'none',
}

let clientInstance: SupabaseClient | null = null

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null
  if (!clientInstance) {
    clientInstance = createClient(envUrl, envAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  }
  return clientInstance
}

// Backwards-compatible named export when Supabase is configured
export const supabase = getSupabaseClient()
