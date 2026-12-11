// Delivers queued automation webhook actions with an HMAC-SHA256 signature (X-WorkPulse-Signature).
// Invoke on a schedule (Supabase cron) or from a database webhook on automation_runs inserts.
// Requires the service role key as the bearer token, so it cannot be triggered by end users.
import { admin, env, handle, hmac, HttpError, json } from '../_shared/common.ts'

Deno.serve(handle(async (req) => {
  if ((req.headers.get('Authorization') ?? '') !== `Bearer ${env('SUPABASE_SERVICE_ROLE_KEY')}`) throw new HttpError(401, 'Service authorisation required.')
  const db = admin()
  const { data: runs } = await db.from('automation_runs').select('id, org_id, rule_id, trigger, detail, created_at').eq('status', 'queued').limit(50)
  let delivered = 0
  for (const run of runs ?? []) {
    const { data: rule } = await db.from('automation_rules').select('name, actions, org_id').eq('id', run.rule_id).single()
    const hooks = ((rule?.actions ?? []) as { type: string; target: string; message: string }[]).filter((a) => a.type === 'webhook')
    let ok = true
    const notes: string[] = []
    for (const hook of hooks) {
      const { data: conn } = await db.from('integration_connections').select('settings, org_id, status').eq('id', hook.target).single()
      if (!conn || conn.org_id !== run.org_id || conn.status === 'disabled') { ok = false; notes.push('webhook missing or disabled'); continue }
      const payload = JSON.stringify({ event: run.trigger, rule: rule?.name, message: hook.message, run_id: run.id, org_id: run.org_id, occurred_at: run.created_at })
      const ts = Math.floor(Date.now() / 1000).toString()
      const signature = await hmac(env('WEBHOOK_SIGNING_SECRET'), `${ts}.${payload}`)
      try {
        const res = await fetch(String((conn.settings as Record<string, string>).url), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-WorkPulse-Timestamp': ts, 'X-WorkPulse-Signature': `sha256=${signature}` },
          body: payload,
          signal: AbortSignal.timeout(8000),
        })
        if (!res.ok) { ok = false; notes.push(`HTTP ${res.status}`) } else notes.push('delivered')
      } catch (e) {
        ok = false
        notes.push(e instanceof Error ? e.message : 'network error')
      }
    }
    await db.from('automation_runs').update({ status: ok ? 'success' : 'failed', detail: `${run.detail}; ${notes.join(', ')}`.slice(0, 500) }).eq('id', run.id)
    if (ok) delivered++
  }
  return json({ processed: runs?.length ?? 0, delivered })
}))
