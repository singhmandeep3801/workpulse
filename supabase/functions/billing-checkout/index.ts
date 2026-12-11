// Starts a Stripe Checkout session for a plan change (organization owners only).
// Live keys are refused unless ALLOW_LIVE_BILLING=true is set deliberately after approval.
import Stripe from 'npm:stripe@14'
import { caller, env, handle, HttpError, json } from '../_shared/common.ts'

const PLANS = ['starter', 'growth', 'scale'] as const

Deno.serve(handle(async (req) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed.')
  const { profile, db, user } = await caller(req)
  if (profile.role !== 'org_owner') throw new HttpError(403, 'Only an organization owner can change the subscription.')
  const key = env('STRIPE_SECRET_KEY')
  if (key.startsWith('sk_live_') && Deno.env.get('ALLOW_LIVE_BILLING') !== 'true') throw new HttpError(403, 'Live billing is not enabled for this deployment.')
  const { plan, interval, seats } = await req.json()
  if (!PLANS.includes(plan) || !['month', 'year'].includes(interval)) throw new HttpError(400, 'Choose a plan and billing interval.')
  const qty = Math.max(1, Math.min(500, Math.floor(Number(seats) || 1)))
  const price = env(`STRIPE_PRICE_${String(plan).toUpperCase()}_${interval === 'year' ? 'YEARLY' : 'MONTHLY'}`)
  const stripe = new Stripe(key, { apiVersion: '2024-06-20' })
  const { data: sub } = await db.from('subscriptions').select('provider_customer_id').eq('org_id', profile.org_id).maybeSingle()
  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    line_items: [{ price, quantity: qty }],
    customer: sub?.provider_customer_id ?? undefined,
    customer_email: sub?.provider_customer_id ? undefined : user.email,
    client_reference_id: profile.org_id,
    subscription_data: { metadata: { org_id: profile.org_id, plan, interval } },
    metadata: { org_id: profile.org_id, plan, interval },
    success_url: `${env('APP_URL')}/billing?checkout=success`,
    cancel_url: `${env('APP_URL')}/billing?checkout=cancelled`,
  })
  return json({ url: session.url, mode: key.startsWith('sk_test_') ? 'test' : 'live' })
}))
