import type { PlanId, Subscription } from '@/types'

export type Feature =
  | 'scenarios'
  | 'client_portal'
  | 'integrations'
  | 'accounting_sync'
  | 'automation'
  | 'documents'
  | 'api_access'
  | 'advanced_reports'
  | 'audit_export'

export interface PlanDefinition {
  id: PlanId
  name: string
  tagline: string
  monthlyPricePerSeat: number | null // USD; null = contact sales
  maxSeats: number | null
  maxActiveProjects: number | null
  maxAutomationRules: number
  storageGb: number
  features: Feature[]
}

/** The commercial plan catalogue. Limits are enforced in the engine and, in Supabase, by migration 007. */
export const PLANS: Record<PlanId, PlanDefinition> = {
  starter: {
    id: 'starter', name: 'Starter', tagline: 'For small teams getting delivery under control',
    monthlyPricePerSeat: 12, maxSeats: 5, maxActiveProjects: 10, maxAutomationRules: 0, storageGb: 2,
    features: ['documents'],
  },
  growth: {
    id: 'growth', name: 'Growth', tagline: 'Capacity, scenarios and client portals for growing agencies',
    monthlyPricePerSeat: 24, maxSeats: 25, maxActiveProjects: null, maxAutomationRules: 10, storageGb: 25,
    features: ['documents', 'scenarios', 'client_portal', 'integrations', 'automation', 'advanced_reports'],
  },
  scale: {
    id: 'scale', name: 'Scale', tagline: 'Finance integrations, automation and API access at scale',
    monthlyPricePerSeat: 39, maxSeats: 150, maxActiveProjects: null, maxAutomationRules: 100, storageGb: 250,
    features: ['documents', 'scenarios', 'client_portal', 'integrations', 'accounting_sync', 'automation', 'api_access', 'advanced_reports', 'audit_export'],
  },
  enterprise: {
    id: 'enterprise', name: 'Enterprise', tagline: 'Custom limits, SSO and dedicated support',
    monthlyPricePerSeat: null, maxSeats: null, maxActiveProjects: null, maxAutomationRules: 1000, storageGb: 2000,
    features: ['documents', 'scenarios', 'client_portal', 'integrations', 'accounting_sync', 'automation', 'api_access', 'advanced_reports', 'audit_export'],
  },
}

export const FEATURE_LABELS: Record<Feature, string> = {
  scenarios: 'Scenario planning',
  client_portal: 'Client portal',
  integrations: 'Calendar & workspace integrations',
  accounting_sync: 'Accounting sync (Xero, QuickBooks)',
  automation: 'Workflow automation',
  documents: 'Project documents',
  api_access: 'API access',
  advanced_reports: 'Advanced reports',
  audit_export: 'Audit log export',
}

export interface Entitlements {
  plan: PlanDefinition
  status: Subscription['status'] | 'none'
  active: boolean
  seats: number | null
  trialDaysLeft: number | null
  has: (f: Feature) => boolean
}

/** Without a subscription record (e.g. older local data) an organization is treated as on Growth. */
export function getEntitlements(sub: Subscription | undefined | null, now = new Date()): Entitlements {
  if (!sub) {
    const plan = PLANS.growth
    return { plan, status: 'none', active: true, seats: plan.maxSeats, trialDaysLeft: null, has: (f) => plan.features.includes(f) }
  }
  const trialExpired = sub.status === 'trialing' && sub.trial_ends_at !== null && new Date(`${sub.trial_ends_at}T23:59:59`) < now
  const active = (sub.status === 'active' || sub.status === 'trialing' || sub.status === 'past_due') && !trialExpired
  // A lapsed subscription keeps read access and Starter capabilities; nothing is deleted.
  const plan = active ? PLANS[sub.plan] : PLANS.starter
  const seats = active ? (plan.maxSeats === null ? sub.seats : Math.min(sub.seats, plan.maxSeats)) : PLANS.starter.maxSeats
  const trialDaysLeft =
    sub.status === 'trialing' && sub.trial_ends_at ? Math.max(0, Math.ceil((new Date(`${sub.trial_ends_at}T23:59:59`).getTime() - now.getTime()) / 86400000)) : null
  return { plan, status: trialExpired ? 'canceled' : sub.status, active, seats, trialDaysLeft, has: (f) => plan.features.includes(f) }
}
