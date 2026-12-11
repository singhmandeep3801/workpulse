// Stripe webhook: the only writer of public.subscriptions. Verifies the Stripe signature before trusting anything.
import Stripe from 'npm:stripe@14'
import { admin, env, handle, HttpError, json } from '../_shared/common.ts'

Deno.serve(handle(async (req) => {
  const stripe = new Stripe(env('STRIPE_SECRET_KEY'), { apiVersion: '2024-06-20' })
  const signature = req.headers.get('stripe-signature')
  if (!signature) throw new HttpError(400, 'Missing signature.')
  const event = await stripe.webhooks.constructEventAsync(await req.text(), signature, env('STRIPE_WEBHOOK_SECRET'))
  const db = admin()
  const mode = event.livemode ? 'live' : 'test'
  if (event.type.startsWith('customer.subscription.')) {
    const s = event.data.object as Stripe.Subscription
    const orgId = s.metadata.org_id
    if (!orgId) return json({ ignored: true })
    const status = s.status === 'trialing' ? 'trialing' : s.status === 'active' ? 'active' : s.status === 'past_due' || s.status === 'unpaid' ? 'past_due' : 'canceled'
    await db.from('subscriptions').upsert({
      org_id: orgId,
      plan: s.metadata.plan ?? 'growth',
      status: event.type === 'customer.subscription.deleted' ? 'canceled' : status,
      billing_interval: s.metadata.interval === 'year' ? 'year' : 'month',
      seats: s.items.data[0]?.quantity ?? 1,
      trial_ends_at: s.trial_end ? new Date(s.trial_end * 1000).toISOString().slice(0, 10) : null,
      current_period_end: new Date(s.current_period_end * 1000).toISOString().slice(0, 10),
      provider: 'stripe',
      provider_customer_id: String(s.customer),
      provider_mode: mode,
    }, { onConflict: 'org_id' })
  }
  return json({ received: true })
}))
