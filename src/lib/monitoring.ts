import { workpulseEngine } from '@/lib/backend/workpulseStore'

/**
 * Lightweight client error monitoring: uncaught errors and rejected promises are recorded as diagnostic
 * events for the organization (visible to admins in Org Settings). Only the message, source and route are
 * kept: no form contents, no personal data. Rate-limited and de-duplicated.
 */
const seen = new Map<string, number>()
let windowStart = Date.now()
let count = 0

export function reportClientError(source: string, error: unknown) {
  const session = workpulseEngine.getPersistedSession()
  if (!session) return
  const message = (error instanceof Error ? error.message : String(error ?? 'Unknown error')).slice(0, 300)
  const now = Date.now()
  if (now - windowStart > 60_000) {
    windowStart = now
    count = 0
  }
  const last = seen.get(message)
  if (count >= 10 || (last && now - last < 60_000)) return
  seen.set(message, now)
  count++
  try {
    workpulseEngine.logClientEvent(session.organization.id, session.member.id, 'error', source, message, { path: window.location.pathname })
  } catch {
    // never let monitoring break the app
  }
}

let installed = false
export function installMonitoring() {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener('error', (e) => reportClientError('window.error', e.error ?? e.message))
  window.addEventListener('unhandledrejection', (e) => reportClientError('unhandledrejection', e.reason))
}
