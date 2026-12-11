/**
 * Demo shortcuts (one-click role logins, the header persona switcher, demo data reset and the
 * simulated save-failure harness) let anyone act as any seeded user without a password.
 * They are only available with the local engine, and only when explicitly enabled:
 *   - `npm run dev` (and Start-WorkPulse.bat): on unless VITE_DEMO_MODE=false
 *   - production builds: off unless VITE_DEMO_MODE=true
 * They are never available when the Supabase backend is active.
 *
 * Written with build-time constants only, so production builds drop the demo code entirely.
 */
const demoFlag: string = import.meta.env.VITE_DEMO_MODE ?? ''
const requestedMode: string = import.meta.env.VITE_WORKPULSE_MODE ?? ''
const supabaseConfigured = Boolean(import.meta.env.VITE_SUPABASE_URL && import.meta.env.VITE_SUPABASE_ANON_KEY)
const usesSupabase = requestedMode !== 'local' && supabaseConfigured

export const isDemoMode: boolean =
  !usesSupabase && (demoFlag === 'true' || (import.meta.env.DEV && demoFlag !== 'false'))
