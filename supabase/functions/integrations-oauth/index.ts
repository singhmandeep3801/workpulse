// OAuth 2.0 authorisation-code flow for Microsoft 365, Google Workspace, Xero, QuickBooks, Slack, SharePoint, Drive.
// POST {action:'start', provider, connection_id, redirect_to}  -> { url }   (owners/admins only)
// GET  ?action=callback&code&state                             -> exchanges the code, stores tokens server-side, redirects to the app
import { admin, caller, env, handle, hmac, HttpError, json, timingSafeEqual } from '../_shared/common.ts'

type Provider = 'microsoft365' | 'google_workspace' | 'xero' | 'quickbooks' | 'slack' | 'sharepoint' | 'google_drive'
const PROVIDERS: Record<Provider, { authorize: string; token: string; idVar: string; secretVar: string; scopes: string[]; extra?: Record<string, string> }> = {
  microsoft365: { authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', idVar: 'MS_CLIENT_ID', secretVar: 'MS_CLIENT_SECRET', scopes: ['offline_access', 'Calendars.ReadWrite', 'User.Read', 'ChannelMessage.Send'] },
  sharepoint: { authorize: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token', idVar: 'MS_CLIENT_ID', secretVar: 'MS_CLIENT_SECRET', scopes: ['offline_access', 'Sites.Read.All'] },
  google_workspace: { authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', idVar: 'GOOGLE_CLIENT_ID', secretVar: 'GOOGLE_CLIENT_SECRET', scopes: ['openid', 'email', 'https://www.googleapis.com/auth/calendar.events'], extra: { access_type: 'offline', prompt: 'consent' } },
  google_drive: { authorize: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token', idVar: 'GOOGLE_CLIENT_ID', secretVar: 'GOOGLE_CLIENT_SECRET', scopes: ['https://www.googleapis.com/auth/drive.readonly'], extra: { access_type: 'offline', prompt: 'consent' } },
  xero: { authorize: 'https://login.xero.com/identity/connect/authorize', token: 'https://identity.xero.com/connect/token', idVar: 'XERO_CLIENT_ID', secretVar: 'XERO_CLIENT_SECRET', scopes: ['offline_access', 'accounting.transactions', 'accounting.contacts'] },
  quickbooks: { authorize: 'https://appcenter.intuit.com/connect/oauth2', token: 'https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer', idVar: 'QBO_CLIENT_ID', secretVar: 'QBO_CLIENT_SECRET', scopes: ['com.intuit.quickbooks.accounting'] },
  slack: { authorize: 'https://slack.com/oauth/v2/authorize', token: 'https://slack.com/api/oauth.v2.access', idVar: 'SLACK_CLIENT_ID', secretVar: 'SLACK_CLIENT_SECRET', scopes: ['chat:write', 'channels:read'] },
}

const callbackUrl = () => `${env('SUPABASE_URL')}/functions/v1/integrations-oauth?action=callback`

async function signState(payload: Record<string, string | number>) {
  const body = btoa(JSON.stringify(payload))
  return `${body}.${await hmac(env('OAUTH_STATE_SECRET'), body)}`
}
async function readState(state: string) {
  const [body, sig] = state.split('.')
  if (!body || !sig || !timingSafeEqual(sig, await hmac(env('OAUTH_STATE_SECRET'), body))) throw new HttpError(400, 'Invalid OAuth state.')
  const data = JSON.parse(atob(body)) as { c: string; p: Provider; u: string; o: string; exp: number }
  if (Date.now() > data.exp) throw new HttpError(400, 'Authorisation took too long. Please try again.')
  return data
}

Deno.serve(handle(async (req) => {
  const url = new URL(req.url)
  if (req.method === 'GET' && url.searchParams.get('action') === 'callback') {
    const appUrl = env('APP_URL')
    const state = await readState(url.searchParams.get('state') ?? '')
    const db = admin()
    const fail = async (message: string) => {
      await db.from('integration_connections').update({ status: 'error', last_error: message.slice(0, 300) }).eq('id', state.c).eq('org_id', state.o)
      return Response.redirect(`${appUrl}/integrations?error=${encodeURIComponent(state.p)}`, 302)
    }
    const code = url.searchParams.get('code')
    if (!code) return fail(url.searchParams.get('error_description') ?? 'Authorisation was cancelled.')
    const cfg = PROVIDERS[state.p]
    const res = await fetch(cfg.token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: `Basic ${btoa(`${env(cfg.idVar)}:${env(cfg.secretVar)}`)}` },
      body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: callbackUrl(), client_id: env(cfg.idVar), client_secret: env(cfg.secretVar) }),
    })
    const tokens = await res.json().catch(() => ({}))
    if (!res.ok || !(tokens.access_token ?? tokens.authed_user)) return fail(`Token exchange failed (${res.status}).`)
    await db.from('integration_secrets').upsert({
      connection_id: state.c,
      access_token: tokens.access_token ?? null,
      refresh_token: tokens.refresh_token ?? null,
      expires_at: tokens.expires_in ? new Date(Date.now() + Number(tokens.expires_in) * 1000).toISOString() : null,
      external_tenant_id: url.searchParams.get('realmId') ?? tokens.team?.id ?? null,
      updated_at: new Date().toISOString(),
    })
    await db.from('integration_connections')
      .update({ status: 'connected', connected_by: state.u, connected_at: new Date().toISOString(), last_error: null })
      .eq('id', state.c).eq('org_id', state.o)
    return Response.redirect(`${appUrl}/integrations?connected=${encodeURIComponent(state.p)}`, 302)
  }

  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed.')
  const { profile, db } = await caller(req)
  if (!['org_owner', 'admin'].includes(profile.role)) throw new HttpError(403, 'Only owners and admins can connect integrations.')
  const body = await req.json()
  const provider = body.provider as Provider
  const cfg = PROVIDERS[provider]
  if (body.action !== 'start' || !cfg) throw new HttpError(400, 'Unsupported request.')
  const { data: conn } = await db.from('integration_connections').select('id, org_id, provider').eq('id', body.connection_id).single()
  if (!conn || conn.org_id !== profile.org_id || conn.provider !== provider) throw new HttpError(404, 'Integration not found.')
  const state = await signState({ c: conn.id, p: provider, u: profile.id, o: profile.org_id, exp: Date.now() + 10 * 60 * 1000 })
  const params = new URLSearchParams({ client_id: env(cfg.idVar), response_type: 'code', redirect_uri: callbackUrl(), scope: cfg.scopes.join(provider === 'slack' ? ',' : ' '), state, ...(cfg.extra ?? {}) })
  return json({ url: `${cfg.authorize}?${params}` })
}))
