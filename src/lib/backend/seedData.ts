import type { WorkPulseDatabase } from '../../types'
import { addDaysIso, getMondayOfWeek } from '../domain/capacity'

export const DEMO_PASSWORD = 'password123'

// Simple deterministic hash for local demo authentication (not used in Supabase Auth mode)
export function hashLocalPassword(pw: string): string {
  let h = 5381
  for (let i = 0; i < pw.length; i++) {
    h = ((h << 5) + h) ^ pw.charCodeAt(i)
  }
  return `wp_local_${(h >>> 0).toString(16)}`
}

export function createSeedDatabase(anchorDate: Date = new Date()): WorkPulseDatabase {
  const thisMonday = getMondayOfWeek(anchorDate)
  const prevMonday = addDaysIso(thisMonday, -7)
  const prev2Monday = addDaysIso(thisMonday, -14)
  const nextMonday = addDaysIso(thisMonday, 7)
  const week2Monday = addDaysIso(thisMonday, 14)
  const week3Monday = addDaysIso(thisMonday, 21)
  const week4Monday = addDaysIso(thisMonday, 28)
  const week5Monday = addDaysIso(thisMonday, 35)
  const week6Monday = addDaysIso(thisMonday, 42)
  const week8Monday = addDaysIso(thisMonday, 56)

  const isoAt = (dateIso: string, time = '10:00:00.000Z') => `${dateIso}T${time}`
  const pwHash = hashLocalPassword(DEMO_PASSWORD)

  const ORG_NS = 'org-northstar'
  const ORG_MR = 'org-meridian'

  const WS_NS = 'ws-northstar-ops'
  const WS_MR = 'ws-meridian-core'

  const TEAM_ENG = 'team-eng'
  const TEAM_DES = 'team-design'
  const TEAM_CLD = 'team-cloud'
  const TEAM_MR = 'team-meridian'

  const CLIENT_HELION = 'client-helion'
  const CLIENT_VERIDIAN = 'client-veridian'
  const CLIENT_APEX = 'client-apex'
  const CLIENT_COBALT = 'client-cobalt'
  const CLIENT_KESTREL = 'client-kestrel'

  const PORT_GRID = 'port-grid'
  const PORT_CX = 'port-cx'
  const PORT_MR = 'port-meridian'

  const TPL_MOD = 'tpl-modernization'
  const TPL_SPRINT = 'tpl-design-sprint'
  const TPL_CLOUD = 'tpl-cloud-compliance'

  const U_ALEX = 'user-alex-owner'
  const U_PRIYA = 'user-priya-admin'
  const U_JORDAN = 'user-jordan-lead'
  const U_MAYA = 'user-maya-pm'
  const U_WES = 'user-wes-eng'
  const U_ELENA = 'user-elena-eng'
  const U_MARCUS = 'user-marcus-des'
  const U_DEVON = 'user-devon-cloud'
  const U_SOPHIA = 'user-sophia-fin'
  const U_CLAIRE = 'user-claire-client'
  const U_DIANA = 'user-diana-meridian'
  const U_SAM = 'user-sam-meridian'

  const P_HELION = 'proj-helion-grid'
  const P_VERIDIAN = 'proj-veridian-api'
  const P_APEX = 'proj-apex-checkout'
  const P_COBALT = 'proj-cobalt-risk'
  const P_HELION_INT = 'proj-helion-internal'
  const P_PLAYBOOK = 'proj-internal-ops'
  const P_MERIDIAN = 'proj-meridian-ma'

  const BC_STD = 'bc-std'
  const BC_ARCH = 'bc-arch'
  const BC_INT = 'bc-int'
  const BC_MR = 'bc-meridian'

  const TS_WES_PREV = 'ts-wes-prev'
  const TS_WES_CURR = 'ts-wes-curr'
  const TS_ELENA_PREV = 'ts-elena-prev'
  const TS_ELENA_CURR = 'ts-elena-curr'
  const TS_MARCUS_PREV = 'ts-marcus-prev'

  const baseAllocations = [
    // Deliberate contention on Wes Carter across Helion Grid (28h) + Veridian API (24h) = 52h vs 40h available!
    { id: 'al-1', org_id: ORG_NS, project_id: P_HELION, user_id: U_WES, placeholder_role: null, week_start: thisMonday, hours: 28, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Core telemetry ingestion', version: 1 },
    { id: 'al-2', org_id: ORG_NS, project_id: P_VERIDIAN, user_id: U_WES, placeholder_role: null, week_start: thisMonday, hours: 24, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'HIPAA API gateway spike', version: 1 },
    { id: 'al-3', org_id: ORG_NS, project_id: P_HELION, user_id: U_WES, placeholder_role: null, week_start: nextMonday, hours: 28, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Grid dashboard APIs', version: 1 },
    { id: 'al-4', org_id: ORG_NS, project_id: P_VERIDIAN, user_id: U_WES, placeholder_role: null, week_start: nextMonday, hours: 20, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'FHIR schema validation', version: 1 },
    { id: 'al-5', org_id: ORG_NS, project_id: P_HELION, user_id: U_WES, placeholder_role: null, week_start: week2Monday, hours: 24, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Load testing & cutover', version: 1 },
    { id: 'al-6', org_id: ORG_NS, project_id: P_VERIDIAN, user_id: U_WES, placeholder_role: null, week_start: week2Monday, hours: 24, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Telemetry streaming', version: 1 },

    // Elena Rostova has spare capacity (16h booked / 40h available) -> ideal reassignment target in Scenario Planner!
    { id: 'al-7', org_id: ORG_NS, project_id: P_COBALT, user_id: U_ELENA, placeholder_role: null, week_start: thisMonday, hours: 16, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Risk model query optimization', version: 1 },
    { id: 'al-8', org_id: ORG_NS, project_id: P_COBALT, user_id: U_ELENA, placeholder_role: null, week_start: nextMonday, hours: 16, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Batch scoring runner', version: 1 },
    { id: 'al-9', org_id: ORG_NS, project_id: P_COBALT, user_id: U_ELENA, placeholder_role: null, week_start: week2Monday, hours: 16, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'QA support', version: 1 },
    { id: 'al-10', org_id: ORG_NS, project_id: P_HELION, user_id: U_ELENA, placeholder_role: null, week_start: week3Monday, hours: 32, allocation_type: 'soft' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Phase 2 rollout', version: 1 },

    // Marcus Vance (Designer) — has 2 days PTO next week (24h available vs 28h booked = slight PTO conflict!)
    { id: 'al-11', org_id: ORG_NS, project_id: P_APEX, user_id: U_MARCUS, placeholder_role: null, week_start: thisMonday, hours: 32, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Checkout flow redesign', version: 1 },
    { id: 'al-12', org_id: ORG_NS, project_id: P_HELION, user_id: U_MARCUS, placeholder_role: null, week_start: nextMonday, hours: 28, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Grid operator UX review', version: 1 },
    { id: 'al-13', org_id: ORG_NS, project_id: P_APEX, user_id: U_MARCUS, placeholder_role: null, week_start: week2Monday, hours: 24, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Design system handoff', version: 1 },

    // Devon Brooks (Cloud Architect)
    { id: 'al-14', org_id: ORG_NS, project_id: P_HELION, user_id: U_DEVON, placeholder_role: null, week_start: thisMonday, hours: 24, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Multi-region Kubernetes setup', version: 1 },
    { id: 'al-15', org_id: ORG_NS, project_id: P_VERIDIAN, user_id: U_DEVON, placeholder_role: null, week_start: thisMonday, hours: 12, allocation_type: 'soft' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Security architecture review', version: 1 },
    { id: 'al-16', org_id: ORG_NS, project_id: P_HELION, user_id: U_DEVON, placeholder_role: null, week_start: nextMonday, hours: 32, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Failover drills', version: 1 },
    { id: 'al-17', org_id: ORG_NS, project_id: P_COBALT, user_id: U_DEVON, placeholder_role: null, week_start: week2Monday, hours: 20, allocation_type: 'soft' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Snowflake warehouse tuning', version: 1 },

    // Maya Chen (PM)
    { id: 'al-18', org_id: ORG_NS, project_id: P_HELION, user_id: U_MAYA, placeholder_role: null, week_start: thisMonday, hours: 16, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Steering committee & milestone tracking', version: 1 },
    { id: 'al-19', org_id: ORG_NS, project_id: P_APEX, user_id: U_MAYA, placeholder_role: null, week_start: thisMonday, hours: 16, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Release governance', version: 1 },
    { id: 'al-20', org_id: ORG_NS, project_id: P_VERIDIAN, user_id: U_MAYA, placeholder_role: null, week_start: nextMonday, hours: 16, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Clinical compliance signoff', version: 1 },

    // Unstaffed Role Placeholders (for Unstaffed Work Queue)
    { id: 'al-ph-1', org_id: ORG_NS, project_id: P_VERIDIAN, user_id: null, placeholder_role: 'Senior Backend Engineer', week_start: week2Monday, hours: 32, allocation_type: 'soft' as const, bill_rate_override: 185, cost_rate_override: 95, notes: 'Needed for HL7 connector milestone', version: 1 },
    { id: 'al-ph-2', org_id: ORG_NS, project_id: P_APEX, user_id: null, placeholder_role: 'QA Automation Engineer', week_start: week3Monday, hours: 24, allocation_type: 'soft' as const, bill_rate_override: 145, cost_rate_override: 75, notes: 'Regression suite for checkout launch', version: 1 },

    // Meridian Advisory isolated allocation
    { id: 'al-mr-1', org_id: ORG_MR, project_id: P_MERIDIAN, user_id: U_SAM, placeholder_role: null, week_start: thisMonday, hours: 36, allocation_type: 'hard' as const, bill_rate_override: null, cost_rate_override: null, notes: 'Confidential due diligence', version: 1 },
  ]

  // Pre-built draft scenario showing rebalancing Wes -> Elena on Veridian API
  const draftScenarioAllocations = baseAllocations
    .filter((a) => a.org_id === ORG_NS)
    .map((a) => {
      if (a.id === 'al-2' || a.id === 'al-4' || a.id === 'al-6') {
        return { ...a, user_id: U_ELENA, notes: `${a.notes} (reassigned from Wes in draft scenario)` }
      }
      if (a.id === 'al-ph-1') {
        return { ...a, user_id: U_DEVON, placeholder_role: null, notes: 'Staffed with Devon in draft scenario' }
      }
      return { ...a }
    })

  return {
    schema_version: 2,
    accounts: [
      { id: U_ALEX, email: 'alex.owner@northstar.work', password_hash: pwHash, full_name: 'Alex Rivera', created_at: isoAt(prev2Monday) },
      { id: U_PRIYA, email: 'priya.admin@northstar.work', password_hash: pwHash, full_name: 'Priya Nair', created_at: isoAt(prev2Monday) },
      { id: U_JORDAN, email: 'jordan.lead@northstar.work', password_hash: pwHash, full_name: 'Jordan Blake', created_at: isoAt(prev2Monday) },
      { id: U_MAYA, email: 'maya.pm@northstar.work', password_hash: pwHash, full_name: 'Maya Chen', created_at: isoAt(prev2Monday) },
      { id: U_WES, email: 'wes.eng@northstar.work', password_hash: pwHash, full_name: 'Wes Carter', created_at: isoAt(prev2Monday) },
      { id: U_ELENA, email: 'elena.eng@northstar.work', password_hash: pwHash, full_name: 'Elena Rostova', created_at: isoAt(prev2Monday) },
      { id: U_MARCUS, email: 'marcus.des@northstar.work', password_hash: pwHash, full_name: 'Marcus Vance', created_at: isoAt(prev2Monday) },
      { id: U_DEVON, email: 'devon.cloud@northstar.work', password_hash: pwHash, full_name: 'Devon Brooks', created_at: isoAt(prev2Monday) },
      { id: U_SOPHIA, email: 'sophia.fin@northstar.work', password_hash: pwHash, full_name: 'Sophia Patel', created_at: isoAt(prev2Monday) },
      { id: U_CLAIRE, email: 'claire.client@helion.example', password_hash: pwHash, full_name: 'Claire Vance', created_at: isoAt(prev2Monday) },
      { id: U_DIANA, email: 'diana.owner@meridian.work', password_hash: pwHash, full_name: 'Diana Sterling', created_at: isoAt(prev2Monday) },
      { id: U_SAM, email: 'sam.worker@meridian.work', password_hash: pwHash, full_name: 'Samir Patel', created_at: isoAt(prev2Monday) },
    ],
    organizations: [
      {
        id: ORG_NS,
        name: 'Northstar Digital',
        slug: 'northstar-digital',
        settings: {
          timezone: 'America/New_York',
          working_days: [1, 2, 3, 4, 5],
          default_weekly_hours: 40,
          currency: 'USD',
          retention_days: 730,
          notifications_enabled: true,
          require_timesheet_notes: false,
        },
        created_at: isoAt(prev2Monday),
        version: 1,
      },
      {
        id: ORG_MR,
        name: 'Meridian Advisory',
        slug: 'meridian-advisory',
        settings: {
          timezone: 'Europe/London',
          working_days: [1, 2, 3, 4, 5],
          default_weekly_hours: 40,
          currency: 'USD',
          retention_days: 365,
          notifications_enabled: true,
          require_timesheet_notes: true,
        },
        created_at: isoAt(prev2Monday),
        version: 1,
      },
    ],
    workspaces: [
      { id: WS_NS, org_id: ORG_NS, name: 'Northstar Delivery Ops', description: 'Client delivery, consulting, and product engineering', created_at: isoAt(prev2Monday) },
      { id: WS_MR, org_id: ORG_MR, name: 'Meridian Core', description: 'Isolated enterprise advisory workspace', created_at: isoAt(prev2Monday) },
    ],
    teams: [
      { id: TEAM_ENG, org_id: ORG_NS, workspace_id: WS_NS, name: 'Product Engineering', lead_id: U_JORDAN, created_at: isoAt(prev2Monday) },
      { id: TEAM_DES, org_id: ORG_NS, workspace_id: WS_NS, name: 'Design & Strategy', lead_id: U_MAYA, created_at: isoAt(prev2Monday) },
      { id: TEAM_CLD, org_id: ORG_NS, workspace_id: WS_NS, name: 'Cloud Delivery', lead_id: U_DEVON, created_at: isoAt(prev2Monday) },
      { id: TEAM_MR, org_id: ORG_MR, workspace_id: WS_MR, name: 'M&A Operations', lead_id: U_DIANA, created_at: isoAt(prev2Monday) },
    ],
    members: [
      { id: U_ALEX, org_id: ORG_NS, workspace_id: WS_NS, team_id: TEAM_ENG, client_id: null, full_name: 'Alex Rivera', email: 'alex.owner@northstar.work', role: 'org_owner', job_title: 'Managing Partner', skills: ['Executive Governance', 'Portfolio Strategy'], weekly_capacity_hours: 32, internal_cost_rate: 135, default_bill_rate: 260, timezone: 'America/New_York', active: true, created_at: isoAt(prev2Monday), version: 1 },
      { id: U_PRIYA, org_id: ORG_NS, workspace_id: WS_NS, team_id: TEAM_CLD, client_id: null, full_name: 'Priya Nair', email: 'priya.admin@northstar.work', role: 'admin', job_title: 'Operations Admin', skills: ['Governance', 'Security', 'WorkOps'], weekly_capacity_hours: 40, internal_cost_rate: 90, default_bill_rate: 165, timezone: 'America/New_York', active: true, created_at: isoAt(prev2Monday), version: 1 },
      { id: U_JORDAN, org_id: ORG_NS, workspace_id: WS_NS, team_id: TEAM_ENG, client_id: null, full_name: 'Jordan Blake', email: 'jordan.lead@northstar.work', role: 'delivery_lead', job_title: 'VP Delivery', skills: ['Capacity Planning', 'Architecture', 'Program Management'], weekly_capacity_hours: 40, internal_cost_rate: 115, default_bill_rate: 220, timezone: 'America/New_York', active: true, created_at: isoAt(prev2Monday), version: 1 },
      { id: U_MAYA, org_id: ORG_NS, workspace_id: WS_NS, team_id: TEAM_DES, client_id: null, full_name: 'Maya Chen', email: 'maya.pm@northstar.work', role: 'project_manager', job_title: 'Senior Project Manager', skills: ['Agile Delivery', 'Client Comms', 'Risk Management'], weekly_capacity_hours: 40, internal_cost_rate: 88, default_bill_rate: 175, timezone: 'America/Chicago', active: true, created_at: isoAt(prev2Monday), version: 1 },
      { id: U_WES, org_id: ORG_NS, workspace_id: WS_NS, team_id: TEAM_ENG, client_id: null, full_name: 'Wes Carter', email: 'wes.eng@northstar.work', role: 'worker', job_title: 'Staff Engineer', skills: ['TypeScript', 'PostgreSQL', 'Distributed Systems', 'React'], weekly_capacity_hours: 40, internal_cost_rate: 105, default_bill_rate: 205, timezone: 'America/New_York', active: true, created_at: isoAt(prev2Monday), version: 1 },
      { id: U_ELENA, org_id: ORG_NS, workspace_id: WS_NS, team_id: TEAM_ENG, client_id: null, full_name: 'Elena Rostova', email: 'elena.eng@northstar.work', role: 'worker', job_title: 'Senior Backend Engineer', skills: ['TypeScript', 'Go', 'FHIR APIs', 'PostgreSQL'], weekly_capacity_hours: 40, internal_cost_rate: 92, default_bill_rate: 185, timezone: 'America/Denver', active: true, created_at: isoAt(prev2Monday), version: 1 },
      { id: U_MARCUS, org_id: ORG_NS, workspace_id: WS_NS, team_id: TEAM_DES, client_id: null, full_name: 'Marcus Vance', email: 'marcus.des@northstar.work', role: 'worker', job_title: 'Principal Designer', skills: ['Design Systems', 'UX Research', 'Prototyping'], weekly_capacity_hours: 40, internal_cost_rate: 85, default_bill_rate: 170, timezone: 'America/Los_Angeles', active: true, created_at: isoAt(prev2Monday), version: 1 },
      { id: U_DEVON, org_id: ORG_NS, workspace_id: WS_NS, team_id: TEAM_CLD, client_id: null, full_name: 'Devon Brooks', email: 'devon.cloud@northstar.work', role: 'worker', job_title: 'Cloud Architect', skills: ['Kubernetes', 'Terraform', 'AWS', 'Security'], weekly_capacity_hours: 40, internal_cost_rate: 110, default_bill_rate: 215, timezone: 'America/New_York', active: true, created_at: isoAt(prev2Monday), version: 1 },
      { id: U_SOPHIA, org_id: ORG_NS, workspace_id: WS_NS, team_id: TEAM_CLD, client_id: null, full_name: 'Sophia Patel', email: 'sophia.fin@northstar.work', role: 'finance_reviewer', job_title: 'Commercial Finance Lead', skills: ['FP&A', 'RevRec', 'Margin Analysis'], weekly_capacity_hours: 40, internal_cost_rate: 95, default_bill_rate: 180, timezone: 'America/New_York', active: true, created_at: isoAt(prev2Monday), version: 1 },
      { id: U_CLAIRE, org_id: ORG_NS, workspace_id: WS_NS, team_id: null, client_id: CLIENT_HELION, full_name: 'Claire Vance', email: 'claire.client@helion.example', role: 'client_guest', job_title: 'VP Digital Operations (Client)', skills: [], weekly_capacity_hours: 0, internal_cost_rate: 0, default_bill_rate: 0, timezone: 'America/New_York', active: true, created_at: isoAt(prev2Monday), version: 1 },
      // Meridian Advisory (Org 2)
      { id: U_DIANA, org_id: ORG_MR, workspace_id: WS_MR, team_id: TEAM_MR, client_id: null, full_name: 'Diana Sterling', email: 'diana.owner@meridian.work', role: 'org_owner', job_title: 'Managing Director', skills: ['M&A', 'Advisory'], weekly_capacity_hours: 40, internal_cost_rate: 140, default_bill_rate: 290, timezone: 'Europe/London', active: true, created_at: isoAt(prev2Monday), version: 1 },
      { id: U_SAM, org_id: ORG_MR, workspace_id: WS_MR, team_id: TEAM_MR, client_id: null, full_name: 'Samir Patel', email: 'sam.worker@meridian.work', role: 'worker', job_title: 'Senior Consultant', skills: ['Financial Modeling', 'Audit'], weekly_capacity_hours: 40, internal_cost_rate: 95, default_bill_rate: 210, timezone: 'Europe/London', active: true, created_at: isoAt(prev2Monday), version: 1 },
    ],
    invitations: [
      {
        id: 'inv-valid-1',
        org_id: ORG_NS,
        workspace_id: WS_NS,
        team_id: TEAM_ENG,
        client_id: null,
        email: 'new.engineer@northstar.work',
        role: 'worker',
        token: 'ns-invite-valid-2026',
        status: 'pending',
        invited_by: U_PRIYA,
        expires_at: isoAt(addDaysIso(thisMonday, 10)),
        accepted_at: null,
        created_at: isoAt(thisMonday),
      },
      {
        id: 'inv-expired-1',
        org_id: ORG_NS,
        workspace_id: WS_NS,
        team_id: TEAM_DES,
        client_id: null,
        email: 'expired.contractor@northstar.work',
        role: 'worker',
        token: 'ns-invite-expired-001',
        status: 'pending',
        invited_by: U_PRIYA,
        expires_at: isoAt(addDaysIso(thisMonday, -5)),
        accepted_at: null,
        created_at: isoAt(prev2Monday),
      },
    ],
    holidays: [
      { id: 'hol-1', org_id: ORG_NS, name: 'Regional Operations Day', date: addDaysIso(week3Monday, 4), hours: 8 },
      { id: 'hol-2', org_id: ORG_MR, name: 'UK Bank Holiday', date: addDaysIso(week2Monday, 0), hours: 8 },
    ],
    time_off: [
      {
        id: 'pto-1',
        org_id: ORG_NS,
        user_id: U_MARCUS,
        type: 'pto',
        start_date: addDaysIso(nextMonday, 2),
        end_date: addDaysIso(nextMonday, 3),
        hours_per_day: 8,
        status: 'approved',
        notes: 'Family travel (Wed-Thu)',
      },
      {
        id: 'pto-2',
        org_id: ORG_NS,
        user_id: U_DEVON,
        type: 'company_offsite',
        start_date: addDaysIso(week4Monday, 4),
        end_date: addDaysIso(week4Monday, 4),
        hours_per_day: 8,
        status: 'approved',
        notes: 'Cloud Architecture Summit',
      },
    ],
    clients: [
      { id: CLIENT_HELION, org_id: ORG_NS, name: 'Helion Energy', code: 'HLN', industry: 'Clean Energy', primary_contact_name: 'Claire Vance', primary_contact_email: 'claire.client@helion.example', portal_enabled: true, created_at: isoAt(prev2Monday) },
      { id: CLIENT_VERIDIAN, org_id: ORG_NS, name: 'Veridian Health', code: 'VRD', industry: 'Healthcare Tech', primary_contact_name: 'Dr. Marcus Lin', primary_contact_email: 'mlin@veridian.example', portal_enabled: true, created_at: isoAt(prev2Monday) },
      { id: CLIENT_APEX, org_id: ORG_NS, name: 'Apex Retail', code: 'APX', industry: 'Commerce', primary_contact_name: 'Hannah Cho', primary_contact_email: 'hcho@apexretail.example', portal_enabled: false, created_at: isoAt(prev2Monday) },
      { id: CLIENT_COBALT, org_id: ORG_NS, name: 'Cobalt FinTech', code: 'CBL', industry: 'Financial Services', primary_contact_name: 'Victor Alvarez', primary_contact_email: 'valvarez@cobalt.example', portal_enabled: false, created_at: isoAt(prev2Monday) },
      { id: CLIENT_KESTREL, org_id: ORG_MR, name: 'Kestrel Logistics', code: 'KST', industry: 'Supply Chain', primary_contact_name: 'Omar Tariq', primary_contact_email: 'omar@kestrel.example', portal_enabled: false, created_at: isoAt(prev2Monday) },
    ],
    portfolios: [
      { id: PORT_GRID, org_id: ORG_NS, workspace_id: WS_NS, name: 'Grid & Cloud Transformation', program_name: 'Enterprise Modernization FY26', owner_id: U_JORDAN, description: 'Mission-critical energy and healthcare platform modernizations.', created_at: isoAt(prev2Monday) },
      { id: PORT_CX, org_id: ORG_NS, workspace_id: WS_NS, name: 'Customer Experience & Risk', program_name: 'Digital Growth FY26', owner_id: U_MAYA, description: 'Omnichannel commerce and real-time risk analytics engagements.', created_at: isoAt(prev2Monday) },
      { id: PORT_MR, org_id: ORG_MR, workspace_id: WS_MR, name: 'Meridian Confidential Portfolio', program_name: 'Private Advisory', owner_id: U_DIANA, description: 'Strictly isolated Meridian engagements.', created_at: isoAt(prev2Monday) },
    ],
    templates: [
      {
        id: TPL_MOD,
        org_id: ORG_NS,
        name: 'Platform Modernization (8 Weeks)',
        description: 'Discovery, Core Architecture, Integration, and Cutover with standard milestones and engineering placeholders.',
        billing_model: 'time_and_materials',
        default_phases: [
          { name: 'Discovery & Architecture', duration_weeks: 2, milestone_title: 'Architecture Blueprint Sign-off' },
          { name: 'Core Build & Integration', duration_weeks: 4, milestone_title: 'Staging Feature Complete' },
          { name: 'Hardening & Launch', duration_weeks: 2, milestone_title: 'Production Cutover Complete' },
        ],
        default_roles: [
          { role_label: 'Staff Engineer', hours_per_week: 24, weeks: 6, bill_rate: 205, cost_rate: 105 },
          { role_label: 'Cloud Architect', hours_per_week: 16, weeks: 4, bill_rate: 215, cost_rate: 110 },
        ],
        default_tasks: [
          { title: 'Draft technical architecture & data model', phase_index: 0, estimated_hours: 16, priority: 'high' },
          { title: 'Stand up CI/CD & staging environment', phase_index: 0, estimated_hours: 12, priority: 'medium' },
          { title: 'Implement primary API service layer', phase_index: 1, estimated_hours: 32, priority: 'high' },
          { title: 'Execute load & failover validation', phase_index: 2, estimated_hours: 20, priority: 'critical' },
        ],
      },
      {
        id: TPL_SPRINT,
        org_id: ORG_NS,
        name: 'Design & Discovery Sprint (4 Weeks)',
        description: 'Rapid user research, clickable prototypes, and delivery roadmap.',
        billing_model: 'fixed_fee',
        default_phases: [
          { name: 'Research & Synthesis', duration_weeks: 2, milestone_title: 'Customer Insights Readout' },
          { name: 'Prototype & Handoff', duration_weeks: 2, milestone_title: 'Validated Design System & Roadmap' },
        ],
        default_roles: [
          { role_label: 'Principal Designer', hours_per_week: 32, weeks: 4, bill_rate: 170, cost_rate: 85 },
        ],
        default_tasks: [
          { title: 'Conduct stakeholder interviews', phase_index: 0, estimated_hours: 14, priority: 'high' },
          { title: 'Deliver interactive Figma prototype', phase_index: 1, estimated_hours: 24, priority: 'high' },
        ],
      },
      {
        id: TPL_CLOUD,
        org_id: ORG_NS,
        name: 'Cloud Security & Compliance Audit (6 Weeks)',
        description: 'SOC2/HIPAA readiness, infrastructure-as-code hardening, and executive report.',
        billing_model: 'fixed_fee',
        default_phases: [
          { name: 'Baseline Assessment', duration_weeks: 2, milestone_title: 'Gap Analysis Delivered' },
          { name: 'Remediation & Controls', duration_weeks: 4, milestone_title: 'Audit Evidence Package Signed Off' },
        ],
        default_roles: [
          { role_label: 'Cloud Architect', hours_per_week: 24, weeks: 6, bill_rate: 215, cost_rate: 110 },
        ],
        default_tasks: [
          { title: 'Audit IAM roles and network boundaries', phase_index: 0, estimated_hours: 16, priority: 'critical' },
          { title: 'Automate compliance evidence snapshots', phase_index: 1, estimated_hours: 24, priority: 'high' },
        ],
      },
    ],
    intake_requests: [
      {
        id: 'inq-1',
        org_id: ORG_NS,
        workspace_id: WS_NS,
        client_id: CLIENT_HELION,
        portfolio_id: PORT_GRID,
        title: 'Helion Substation Predictive Alerts',
        summary: 'Add automated anomaly alerting and operator triage dashboard on top of the Grid Portal.',
        requester_name: 'Claire Vance (Helion Energy)',
        owner_id: U_JORDAN,
        priority: 'high',
        status: 'approved',
        estimated_budget: 92000,
        billing_model: 'time_and_materials',
        desired_start_date: nextMonday,
        desired_end_date: week8Monday,
        template_id: TPL_MOD,
        converted_project_id: null,
        created_at: isoAt(prevMonday),
        version: 1,
      },
      {
        id: 'inq-2',
        org_id: ORG_NS,
        workspace_id: WS_NS,
        client_id: CLIENT_APEX,
        portfolio_id: PORT_CX,
        title: 'Apex Loyalty Mobile Wallet Discovery',
        summary: 'Four-week UX discovery sprint to validate Apple/Google Wallet pass redemption in stores.',
        requester_name: 'Hannah Cho (Apex Retail)',
        owner_id: U_MAYA,
        priority: 'medium',
        status: 'triaging',
        estimated_budget: 48000,
        billing_model: 'fixed_fee',
        desired_start_date: week2Monday,
        desired_end_date: week6Monday,
        template_id: TPL_SPRINT,
        converted_project_id: null,
        created_at: isoAt(thisMonday),
        version: 1,
      },
      {
        id: 'inq-3',
        org_id: ORG_NS,
        workspace_id: WS_NS,
        client_id: CLIENT_COBALT,
        portfolio_id: PORT_CX,
        title: 'Cobalt SOC2 Type II Infrastructure Hardening',
        summary: 'Prepare cloud landing zones and automated audit logging ahead of Series C diligence.',
        requester_name: 'Victor Alvarez (Cobalt FinTech)',
        owner_id: null,
        priority: 'critical',
        status: 'new',
        estimated_budget: 74000,
        billing_model: 'fixed_fee',
        desired_start_date: week2Monday,
        desired_end_date: week8Monday,
        template_id: TPL_CLOUD,
        converted_project_id: null,
        created_at: isoAt(thisMonday),
        version: 1,
      },
    ],
    projects: [
      {
        id: P_HELION,
        org_id: ORG_NS,
        workspace_id: WS_NS,
        portfolio_id: PORT_GRID,
        client_id: CLIENT_HELION,
        team_id: TEAM_ENG,
        code: 'HLN-201',
        name: 'Helion Grid Portal Modernization',
        description: 'Real-time substation monitoring portal, operator dispatch console, and multi-region failover.',
        status: 'active',
        health: 'at_risk',
        billing_model: 'fixed_fee',
        budget_amount: 145000,
        planned_hours: 680,
        default_bill_rate: 195,
        start_date: prev2Monday,
        end_date: week5Monday,
        baseline_start_date: prev2Monday,
        baseline_end_date: week4Monday,
        manager_id: U_MAYA,
        client_visible: true,
        created_at: isoAt(prev2Monday),
        version: 1,
      },
      {
        id: P_VERIDIAN,
        org_id: ORG_NS,
        workspace_id: WS_NS,
        portfolio_id: PORT_GRID,
        client_id: CLIENT_VERIDIAN,
        team_id: TEAM_ENG,
        code: 'VRD-104',
        name: 'Veridian Patient Telemetry API',
        description: 'HIPAA-compliant FHIR telemetry ingestion pipeline competing for senior Product Engineering capacity.',
        status: 'active',
        health: 'at_risk',
        billing_model: 'time_and_materials',
        budget_amount: 118000,
        planned_hours: 540,
        default_bill_rate: 195,
        start_date: prevMonday,
        end_date: week6Monday,
        baseline_start_date: prevMonday,
        baseline_end_date: week5Monday,
        manager_id: U_JORDAN,
        client_visible: true,
        created_at: isoAt(prevMonday),
        version: 1,
      },
      {
        id: P_APEX,
        org_id: ORG_NS,
        workspace_id: WS_NS,
        portfolio_id: PORT_CX,
        client_id: CLIENT_APEX,
        team_id: TEAM_DES,
        code: 'APX-310',
        name: 'Apex Omnichannel Checkout',
        description: 'Unified cart & instant store-pickup checkout redesign across web and native POS.',
        status: 'active',
        health: 'on_track',
        billing_model: 'fixed_fee',
        budget_amount: 86000,
        planned_hours: 440,
        default_bill_rate: 175,
        start_date: prev2Monday,
        end_date: week4Monday,
        baseline_start_date: prev2Monday,
        baseline_end_date: week4Monday,
        manager_id: U_MAYA,
        client_visible: false,
        created_at: isoAt(prev2Monday),
        version: 1,
      },
      {
        id: P_COBALT,
        org_id: ORG_NS,
        workspace_id: WS_NS,
        portfolio_id: PORT_CX,
        client_id: CLIENT_COBALT,
        team_id: TEAM_ENG,
        code: 'CBL-088',
        name: 'Cobalt Risk Analytics Engine',
        description: 'Low-latency transaction risk scoring pipeline and analyst workbench.',
        status: 'active',
        health: 'on_track',
        billing_model: 'time_and_materials',
        budget_amount: 98000,
        planned_hours: 480,
        default_bill_rate: 190,
        start_date: prevMonday,
        end_date: week5Monday,
        baseline_start_date: prevMonday,
        baseline_end_date: week5Monday,
        manager_id: U_JORDAN,
        client_visible: false,
        created_at: isoAt(prevMonday),
        version: 1,
      },
      {
        id: P_HELION_INT,
        org_id: ORG_NS,
        workspace_id: WS_NS,
        portfolio_id: PORT_GRID,
        client_id: CLIENT_HELION,
        team_id: TEAM_CLD,
        code: 'HLN-INT',
        name: 'Helion Pre-Sales Architecture Spike (Internal)',
        description: 'Internal sizing & margin modeling for Helion Phase 3. Must NOT appear in Client Portal.',
        status: 'planning',
        health: 'on_track',
        billing_model: 'non_billable',
        budget_amount: 12000,
        planned_hours: 80,
        default_bill_rate: 0,
        start_date: thisMonday,
        end_date: week3Monday,
        baseline_start_date: thisMonday,
        baseline_end_date: week3Monday,
        manager_id: U_JORDAN,
        client_visible: false,
        created_at: isoAt(thisMonday),
        version: 1,
      },
      {
        id: P_PLAYBOOK,
        org_id: ORG_NS,
        workspace_id: WS_NS,
        portfolio_id: PORT_CX,
        client_id: CLIENT_HELION,
        team_id: TEAM_DES,
        code: 'INT-001',
        name: 'Northstar Delivery Playbook & Ops',
        description: 'Internal engineering enablement and delivery templates.',
        status: 'active',
        health: 'on_track',
        billing_model: 'non_billable',
        budget_amount: 18000,
        planned_hours: 120,
        default_bill_rate: 0,
        start_date: prev2Monday,
        end_date: week8Monday,
        baseline_start_date: prev2Monday,
        baseline_end_date: week8Monday,
        manager_id: U_PRIYA,
        client_visible: false,
        created_at: isoAt(prev2Monday),
        version: 1,
      },
      {
        id: P_MERIDIAN,
        org_id: ORG_MR,
        workspace_id: WS_MR,
        portfolio_id: PORT_MR,
        client_id: CLIENT_KESTREL,
        team_id: TEAM_MR,
        code: 'MRD-900',
        name: 'Meridian Confidential M&A Audit',
        description: 'Confidential org-2 engagement. Must be completely invisible to Northstar Digital.',
        status: 'active',
        health: 'on_track',
        billing_model: 'fixed_fee',
        budget_amount: 210000,
        planned_hours: 600,
        default_bill_rate: 260,
        start_date: prevMonday,
        end_date: week6Monday,
        baseline_start_date: prevMonday,
        baseline_end_date: week6Monday,
        manager_id: U_DIANA,
        client_visible: false,
        created_at: isoAt(prevMonday),
        version: 1,
      },
    ],
    phases: [
      { id: 'ph-hln-1', org_id: ORG_NS, project_id: P_HELION, name: 'Phase 1: Ingestion Core', order_index: 1, start_date: prev2Monday, end_date: addDaysIso(thisMonday, 4), baseline_end_date: addDaysIso(thisMonday, 4) },
      { id: 'ph-hln-2', org_id: ORG_NS, project_id: P_HELION, name: 'Phase 2: Operator Console', order_index: 2, start_date: nextMonday, end_date: addDaysIso(week3Monday, 4), baseline_end_date: addDaysIso(week2Monday, 4) },
      { id: 'ph-hln-3', org_id: ORG_NS, project_id: P_HELION, name: 'Phase 3: Multi-Region Cutover', order_index: 3, start_date: week4Monday, end_date: week5Monday, baseline_end_date: week4Monday },
      { id: 'ph-vrd-1', org_id: ORG_NS, project_id: P_VERIDIAN, name: 'Phase 1: FHIR Gateway', order_index: 1, start_date: prevMonday, end_date: addDaysIso(week2Monday, 4), baseline_end_date: addDaysIso(nextMonday, 4) },
      { id: 'ph-vrd-2', org_id: ORG_NS, project_id: P_VERIDIAN, name: 'Phase 2: Telemetry Streaming', order_index: 2, start_date: week3Monday, end_date: week6Monday, baseline_end_date: week5Monday },
      { id: 'ph-apx-1', org_id: ORG_NS, project_id: P_APEX, name: 'Checkout UX & Integration', order_index: 1, start_date: prev2Monday, end_date: week4Monday, baseline_end_date: week4Monday },
      { id: 'ph-cbl-1', org_id: ORG_NS, project_id: P_COBALT, name: 'Risk Scoring Core', order_index: 1, start_date: prevMonday, end_date: week5Monday, baseline_end_date: week5Monday },
    ],
    milestones: [
      { id: 'ms-hln-1', org_id: ORG_NS, project_id: P_HELION, phase_id: 'ph-hln-1', title: 'Telemetry Schema & Security Sign-Off', due_date: addDaysIso(prevMonday, 4), baseline_due_date: addDaysIso(prevMonday, 4), status: 'completed', depends_on_milestone_id: null, client_published: true, deliverable_summary: 'Signed telemetry ingestion contract and IAM boundary spec.' },
      { id: 'ms-hln-2', org_id: ORG_NS, project_id: P_HELION, phase_id: 'ph-hln-2', title: 'Live Substation Dashboard Beta', due_date: addDaysIso(week2Monday, 4), baseline_due_date: addDaysIso(nextMonday, 4), status: 'at_risk', depends_on_milestone_id: 'ms-hln-1', client_published: true, deliverable_summary: 'Interactive grid operator beta deployed to Helion UAT.' },
      { id: 'ms-hln-3', org_id: ORG_NS, project_id: P_HELION, phase_id: 'ph-hln-3', title: 'Internal Margin Checkpoint (Do Not Publish)', due_date: addDaysIso(week3Monday, 2), baseline_due_date: addDaysIso(week3Monday, 2), status: 'upcoming', depends_on_milestone_id: 'ms-hln-2', client_published: false, deliverable_summary: 'Internal commercial margin gate — hidden from Helion client guest.' },
      { id: 'ms-hln-4', org_id: ORG_NS, project_id: P_HELION, phase_id: 'ph-hln-3', title: 'Multi-Region Production Cutover', due_date: week5Monday, baseline_due_date: week4Monday, status: 'upcoming', depends_on_milestone_id: 'ms-hln-2', client_published: true, deliverable_summary: 'Zero-downtime switchover with verified failover runbook.' },
      { id: 'ms-vrd-1', org_id: ORG_NS, project_id: P_VERIDIAN, phase_id: 'ph-vrd-1', title: 'HIPAA Gateway Penetration Test', due_date: addDaysIso(week2Monday, 2), baseline_due_date: addDaysIso(nextMonday, 4), status: 'at_risk', depends_on_milestone_id: null, client_published: true, deliverable_summary: 'External security validation report.' },
      // Deliberate dependency conflict on ms-vrd-2 (scheduled before ms-vrd-1) so conflict banner works immediately!
      { id: 'ms-vrd-2', org_id: ORG_NS, project_id: P_VERIDIAN, phase_id: 'ph-vrd-2', title: 'Clinical Pilot Telemetry Go-Live', due_date: addDaysIso(week2Monday, 0), baseline_due_date: addDaysIso(week4Monday, 0), status: 'at_risk', depends_on_milestone_id: 'ms-vrd-1', client_published: true, deliverable_summary: 'Pilot stream for 3 clinical partner sites.' },
      { id: 'ms-apx-1', org_id: ORG_NS, project_id: P_APEX, phase_id: 'ph-apx-1', title: 'Checkout Prototype Approval', due_date: addDaysIso(thisMonday, 4), baseline_due_date: addDaysIso(thisMonday, 4), status: 'upcoming', depends_on_milestone_id: null, client_published: false, deliverable_summary: 'Executive retail sign-off on pickup checkout.' },
      { id: 'ms-cbl-1', org_id: ORG_NS, project_id: P_COBALT, phase_id: 'ph-cbl-1', title: 'Sub-50ms Scoring Benchmark', due_date: addDaysIso(week3Monday, 4), baseline_due_date: addDaysIso(week3Monday, 4), status: 'upcoming', depends_on_milestone_id: null, client_published: false, deliverable_summary: 'P99 latency verification under 5,000 TPS.' },
    ],
    work_items: [
      // Completed THIS week, created TWO weeks ago -> exposes truthful "Completed in period" vs "Created cohort"!
      {
        id: 'wi-1', org_id: ORG_NS, project_id: P_HELION, phase_id: 'ph-hln-1', team_id: TEAM_ENG,
        title: 'Build MQTT substation ingestion worker', description: 'High-throughput telemetry consumer with dead-letter retry queue.',
        assignee_id: U_WES, placeholder_role: null, status: 'completed', priority: 'high', estimated_hours: 18,
        due_date: addDaysIso(thisMonday, 1), completed_at: isoAt(addDaysIso(thisMonday, 1), '16:30:00.000Z'),
        blocker_reason: null, depends_on_task_id: null,
        subtasks: [{ id: 'st-1', title: 'Configure TLS mutual auth', completed: true }, { id: 'st-2', title: 'Add idempotent batch writer', completed: true }],
        comments: [{ id: 'cm-1', author_id: U_MAYA, author_name: 'Maya Chen', body: 'Verified against Helion sandbox stream.', created_at: isoAt(addDaysIso(thisMonday, 1), '17:00:00.000Z') }],
        activity: [{ id: 'ac-1', actor_id: U_WES, actor_name: 'Wes Carter', action: 'Marked task completed', created_at: isoAt(addDaysIso(thisMonday, 1), '16:30:00.000Z') }],
        client_published: true, created_at: isoAt(prev2Monday), version: 1,
      },
      {
        id: 'wi-2', org_id: ORG_NS, project_id: P_HELION, phase_id: 'ph-hln-2', team_id: TEAM_ENG,
        title: 'Implement live substation outage map & alert drawer', description: 'Render sub-second breaker status transitions with keyboard-accessible inspector.',
        assignee_id: U_WES, placeholder_role: null, status: 'in_progress', priority: 'critical', estimated_hours: 24,
        due_date: addDaysIso(thisMonday, 4), completed_at: null,
        blocker_reason: null, depends_on_task_id: 'wi-1',
        subtasks: [{ id: 'st-3', title: 'WebSocket delta reducer', completed: true }, { id: 'st-4', title: 'Keyboard focus trap & ARIA labels', completed: false }],
        comments: [], activity: [{ id: 'ac-2', actor_id: U_JORDAN, actor_name: 'Jordan Blake', action: 'Assigned to Wes Carter', created_at: isoAt(prevMonday) }],
        client_published: true, created_at: isoAt(thisMonday), version: 1,
      },
      {
        id: 'wi-3', org_id: ORG_NS, project_id: P_HELION, phase_id: 'ph-hln-2', team_id: TEAM_CLD,
        title: 'Provision active-active PostgreSQL read replicas', description: 'Cross-region failover terraform modules and automated smoke tests.',
        assignee_id: U_DEVON, placeholder_role: null, status: 'blocked', priority: 'high', estimated_hours: 16,
        due_date: addDaysIso(thisMonday, 2), completed_at: null,
        blocker_reason: 'Waiting on Helion InfoSec VPC peering approval ticket #SEC-418.', depends_on_task_id: null,
        subtasks: [{ id: 'st-5', title: 'Draft Terraform VPC module', completed: true }, { id: 'st-6', title: 'Apply peering handshake', completed: false }],
        comments: [{ id: 'cm-2', author_id: U_DEVON, author_name: 'Devon Brooks', body: 'Escalated to Claire Vance during Monday standup.', created_at: isoAt(thisMonday, '14:15:00.000Z') }],
        activity: [{ id: 'ac-3', actor_id: U_DEVON, actor_name: 'Devon Brooks', action: 'Flagged blocker: VPC peering approval', created_at: isoAt(thisMonday, '14:15:00.000Z') }],
        client_published: false, created_at: isoAt(prevMonday), version: 1,
      },
      {
        id: 'wi-4', org_id: ORG_NS, project_id: P_VERIDIAN, phase_id: 'ph-vrd-1', team_id: TEAM_ENG,
        title: 'Build HIPAA-compliant FHIR token introspection middleware', description: 'Validate short-lived OAuth2 scopes and redact PHI from operational logs.',
        assignee_id: U_WES, placeholder_role: null, status: 'in_progress', priority: 'critical', estimated_hours: 20,
        due_date: addDaysIso(thisMonday, 3), completed_at: null,
        blocker_reason: null, depends_on_task_id: null,
        subtasks: [{ id: 'st-7', title: 'Implement JWT signature rotation', completed: true }, { id: 'st-8', title: 'Add PHI redaction unit tests', completed: false }],
        comments: [], activity: [], client_published: true, created_at: isoAt(thisMonday), version: 1,
      },
      {
        id: 'wi-5', org_id: ORG_NS, project_id: P_VERIDIAN, phase_id: 'ph-vrd-1', team_id: TEAM_ENG,
        title: 'HL7 v2 to FHIR observation mapper', description: 'Unassigned backlog item competing for backend engineering capacity.',
        assignee_id: null, placeholder_role: 'Senior Backend Engineer', status: 'todo', priority: 'high', estimated_hours: 28,
        due_date: addDaysIso(nextMonday, 3), completed_at: null,
        blocker_reason: null, depends_on_task_id: 'wi-4',
        subtasks: [], comments: [], activity: [], client_published: false, created_at: isoAt(thisMonday), version: 1,
      },
      {
        id: 'wi-6', org_id: ORG_NS, project_id: P_COBALT, phase_id: 'ph-cbl-1', team_id: TEAM_ENG,
        title: 'Optimize risk feature vector aggregation SQL', description: 'Cut P99 scoring query latency from 180ms to <35ms via partial covering indexes.',
        assignee_id: U_ELENA, placeholder_role: null, status: 'completed', priority: 'high', estimated_hours: 14,
        due_date: addDaysIso(thisMonday, 2), completed_at: isoAt(addDaysIso(thisMonday, 1), '15:00:00.000Z'),
        blocker_reason: null, depends_on_task_id: null,
        subtasks: [{ id: 'st-9', title: 'Benchmark pg_stat_statements', completed: true }],
        comments: [], activity: [], client_published: false, created_at: isoAt(thisMonday), version: 1,
      },
      {
        id: 'wi-7', org_id: ORG_NS, project_id: P_COBALT, phase_id: 'ph-cbl-1', team_id: TEAM_ENG,
        title: 'Implement rule override audit export', description: 'Allow fraud analysts to export rule decision traces in CSV.',
        assignee_id: U_ELENA, placeholder_role: null, status: 'in_review', priority: 'medium', estimated_hours: 12,
        due_date: addDaysIso(nextMonday, 2), completed_at: null,
        blocker_reason: null, depends_on_task_id: 'wi-6',
        subtasks: [], comments: [], activity: [], client_published: false, created_at: isoAt(thisMonday), version: 1,
      },
      {
        id: 'wi-8', org_id: ORG_NS, project_id: P_APEX, phase_id: 'ph-apx-1', team_id: TEAM_DES,
        title: 'Design store-pickup inventory reservation states', description: 'Cover out-of-stock fallback, partial fulfillment, and mobile express pay.',
        assignee_id: U_MARCUS, placeholder_role: null, status: 'in_progress', priority: 'high', estimated_hours: 22,
        due_date: addDaysIso(thisMonday, 4), completed_at: null,
        blocker_reason: null, depends_on_task_id: null,
        subtasks: [{ id: 'st-10', title: 'Desktop & mobile flow frames', completed: true }, { id: 'st-11', title: 'Accessibility contrast audit', completed: false }],
        comments: [], activity: [], client_published: false, created_at: isoAt(prevMonday), version: 1,
      },
      {
        id: 'wi-9', org_id: ORG_NS, project_id: P_APEX, phase_id: 'ph-apx-1', team_id: TEAM_DES,
        title: 'Checkout usability testing script & scorecard', description: 'Structured 8-participant moderated test protocol.',
        assignee_id: U_MARCUS, placeholder_role: null, status: 'completed', priority: 'medium', estimated_hours: 8,
        due_date: addDaysIso(prevMonday, 4), completed_at: isoAt(addDaysIso(prevMonday, 3), '17:00:00.000Z'),
        blocker_reason: null, depends_on_task_id: null,
        subtasks: [], comments: [], activity: [], client_published: false, created_at: isoAt(prev2Monday), version: 1,
      },
      {
        id: 'wi-10', org_id: ORG_NS, project_id: P_APEX, phase_id: 'ph-apx-1', team_id: TEAM_ENG,
        title: 'Build automated Playwright checkout regression suite', description: 'Unstaffed QA automation deliverable.',
        assignee_id: null, placeholder_role: 'QA Automation Engineer', status: 'todo', priority: 'medium', estimated_hours: 24,
        due_date: addDaysIso(week3Monday, 3), completed_at: null,
        blocker_reason: null, depends_on_task_id: 'wi-8',
        subtasks: [], comments: [], activity: [], client_published: false, created_at: isoAt(thisMonday), version: 1,
      },
      // Overdue task for exception queue & overdue report!
      {
        id: 'wi-11', org_id: ORG_NS, project_id: P_VERIDIAN, phase_id: 'ph-vrd-1', team_id: TEAM_CLD,
        title: 'Complete BAA encryption-at-rest verification checklist', description: 'Verify KMS key rotation schedule across staging and prod.',
        assignee_id: U_DEVON, placeholder_role: null, status: 'in_progress', priority: 'critical', estimated_hours: 10,
        due_date: addDaysIso(thisMonday, -2), completed_at: null,
        blocker_reason: null, depends_on_task_id: null,
        subtasks: [], comments: [], activity: [], client_published: false, created_at: isoAt(prevMonday), version: 1,
      },
      // Org 2 isolated work item
      {
        id: 'wi-mr-1', org_id: ORG_MR, project_id: P_MERIDIAN, phase_id: null, team_id: TEAM_MR,
        title: 'Confidential Kestrel EBITDA Normalization', description: 'Org 2 private deliverable.',
        assignee_id: U_SAM, placeholder_role: null, status: 'in_progress', priority: 'high', estimated_hours: 30,
        due_date: addDaysIso(nextMonday, 2), completed_at: null,
        blocker_reason: null, depends_on_task_id: null,
        subtasks: [], comments: [], activity: [], client_published: false, created_at: isoAt(prevMonday), version: 1,
      },
    ],
    risks_issues: [
      {
        id: 'ri-1', org_id: ORG_NS, project_id: P_HELION, type: 'issue',
        title: 'Engineering contention between Helion Grid and Veridian API',
        description: 'Wes Carter is booked 52h/wk across both critical-path tracks for the next 3 weeks.',
        severity: 'critical', status: 'open', owner_id: U_JORDAN,
        mitigation_plan: 'Run Capacity Scenario to shift Veridian FHIR work to Elena Rostova.',
        due_date: addDaysIso(thisMonday, 4), created_at: isoAt(thisMonday),
      },
      {
        id: 'ri-2', org_id: ORG_NS, project_id: P_HELION, type: 'risk',
        title: 'Helion InfoSec VPC peering delay could slip UAT by 4 days',
        description: 'Ticket #SEC-418 pending customer CISO sign-off.',
        severity: 'high', status: 'mitigating', owner_id: U_MAYA,
        mitigation_plan: 'Escalated to Claire Vance; using isolated staging mirror in the interim.',
        due_date: addDaysIso(nextMonday, 1), created_at: isoAt(thisMonday),
      },
      {
        id: 'ri-3', org_id: ORG_NS, project_id: P_VERIDIAN, type: 'risk',
        title: 'Unstaffed Senior Backend Engineer placeholder for Phase 2',
        description: '32h/wk placeholder starts in 2 weeks without a confirmed assignee.',
        severity: 'high', status: 'open', owner_id: U_JORDAN,
        mitigation_plan: 'Assign Elena or onboard incoming engineering hire.',
        due_date: week2Monday, created_at: isoAt(thisMonday),
      },
    ],
    status_updates: [
      {
        id: 'su-1', org_id: ORG_NS, project_id: P_HELION, author_id: U_MAYA, health: 'at_risk',
        summary: 'Ingestion core completed on schedule; UAT Beta depends on VPC peering approval this week.',
        accomplishments: 'Completed MQTT ingestion worker with TLS mutual auth and passed sandbox throughput benchmarks.',
        next_steps: 'Finalize InfoSec VPC peering ticket #SEC-418 and ship Operator Console beta to UAT.',
        published_to_client: true, created_at: isoAt(addDaysIso(thisMonday, 1), '18:00:00.000Z'),
      },
      {
        id: 'su-2', org_id: ORG_NS, project_id: P_HELION, author_id: U_JORDAN, health: 'at_risk',
        summary: 'INTERNAL ONLY: Forecast margin dipped to 38% due to Wes overtime risk; rebalancing in Q1 scenario.',
        accomplishments: 'Drafted staffing scenario moving Veridian load to Elena to protect Helion fixed-fee margin.',
        next_steps: 'Publish scenario after Tuesday delivery review.',
        published_to_client: false, created_at: isoAt(addDaysIso(thisMonday, 1), '19:00:00.000Z'),
      },
      {
        id: 'su-3', org_id: ORG_NS, project_id: P_VERIDIAN, author_id: U_JORDAN, health: 'at_risk',
        summary: 'FHIR token introspection underway; aligning pilot go-live date after penetration test completion.',
        accomplishments: 'JWT rotation verified; security review scope locked.',
        next_steps: 'Resolve milestone dependency order and complete BAA encryption checklist.',
        published_to_client: true, created_at: isoAt(thisMonday, '16:00:00.000Z'),
      },
    ],
    allocations: baseAllocations,
    scenarios: [
      {
        id: 'scn-q1-rebalance',
        org_id: ORG_NS,
        name: 'Q1 Rebalance: Shift Veridian API to Elena',
        description: 'Eliminates Wes Carter 130% overallocation by shifting Veridian FHIR work to Elena Rostova and staffing the Week 3 placeholder with Devon.',
        status: 'draft',
        created_by: U_JORDAN,
        created_at: isoAt(thisMonday, '11:00:00.000Z'),
        published_at: null,
        published_by: null,
        assumptions: {
          blended_placeholder_cost_rate: 95,
          blended_placeholder_bill_rate: 185,
          overallocation_slip_factor: 1.0,
          notes: 'Assumes Elena ramps on Veridian FHIR gateway in 0.5 days; protects Helion fixed-fee cutover date.',
        },
        allocations: draftScenarioAllocations,
        base_allocations: baseAllocations.filter((a) => a.org_id === ORG_NS).map((a) => ({ ...a })),
        project_date_overrides: {
          [P_HELION]: { end_date: week4Monday }, // Recovers 1 week back to baseline!
        },
        publish_history: [],
        version: 1,
      },
    ],
    billable_codes: [
      { id: BC_STD, org_id: ORG_NS, code: 'BILL-STD', label: 'Standard Client Delivery', billable: true, rate_multiplier: 1.0 },
      { id: BC_ARCH, org_id: ORG_NS, code: 'BILL-ARCH', label: 'Architecture Advisory (+20%)', billable: true, rate_multiplier: 1.2 },
      { id: BC_INT, org_id: ORG_NS, code: 'INT-OPS', label: 'Internal Operations (Non-Billable)', billable: false, rate_multiplier: 0.0 },
      { id: BC_MR, org_id: ORG_MR, code: 'MRD-ADV', label: 'Meridian Advisory Billable', billable: true, rate_multiplier: 1.0 },
    ],
    active_timers: [],
    timesheets: [
      {
        id: TS_WES_PREV, org_id: ORG_NS, user_id: U_WES, week_start: prevMonday,
        status: 'approved', submitted_at: isoAt(addDaysIso(prevMonday, 4), '18:00:00.000Z'),
        reviewed_by: U_MAYA, reviewed_at: isoAt(thisMonday, '09:30:00.000Z'),
        review_comment: 'Approved — matches Helion & Veridian sprint milestones.', version: 2,
      },
      {
        id: TS_WES_CURR, org_id: ORG_NS, user_id: U_WES, week_start: thisMonday,
        status: 'draft', submitted_at: null, reviewed_by: null, reviewed_at: null, review_comment: null, version: 1,
      },
      {
        id: TS_ELENA_PREV, org_id: ORG_NS, user_id: U_ELENA, week_start: prevMonday,
        status: 'submitted', submitted_at: isoAt(addDaysIso(prevMonday, 4), '17:30:00.000Z'),
        reviewed_by: null, reviewed_at: null, review_comment: null, version: 1,
      },
      {
        id: TS_ELENA_CURR, org_id: ORG_NS, user_id: U_ELENA, week_start: thisMonday,
        status: 'draft', submitted_at: null, reviewed_by: null, reviewed_at: null, review_comment: null, version: 1,
      },
      {
        id: TS_MARCUS_PREV, org_id: ORG_NS, user_id: U_MARCUS, week_start: prevMonday,
        status: 'approved', submitted_at: isoAt(addDaysIso(prevMonday, 4), '17:00:00.000Z'),
        reviewed_by: U_MAYA, reviewed_at: isoAt(thisMonday, '10:00:00.000Z'),
        review_comment: 'Approved.', version: 2,
      },
    ],
    time_entries: [
      // Approved previous week entries for Wes (locked!)
      {
        id: 'te-1', org_id: ORG_NS, user_id: U_WES, project_id: P_HELION, task_id: 'wi-1', timesheet_id: TS_WES_PREV,
        billable_code_id: BC_STD, billable: true, entry_date: addDaysIso(prevMonday, 0),
        start_time: isoAt(addDaysIso(prevMonday, 0), '09:00:00.000Z'), end_time: isoAt(addDaysIso(prevMonday, 0), '17:00:00.000Z'),
        duration_seconds: 8 * 3600, notes: 'MQTT worker scaffolding and mutual TLS setup', source: 'timer',
        approval_status: 'approved', idempotency_key: 'seed-te-1', revisions: [], created_at: isoAt(addDaysIso(prevMonday, 0), '17:05:00.000Z'), version: 1,
      },
      {
        id: 'te-2', org_id: ORG_NS, user_id: U_WES, project_id: P_HELION, task_id: 'wi-1', timesheet_id: TS_WES_PREV,
        billable_code_id: BC_STD, billable: true, entry_date: addDaysIso(prevMonday, 1),
        start_time: isoAt(addDaysIso(prevMonday, 1), '09:00:00.000Z'), end_time: isoAt(addDaysIso(prevMonday, 1), '17:00:00.000Z'),
        duration_seconds: 8 * 3600, notes: 'Dead-letter queue & batch writer throughput tests', source: 'timer',
        approval_status: 'approved', idempotency_key: 'seed-te-2', revisions: [], created_at: isoAt(addDaysIso(prevMonday, 1), '17:05:00.000Z'), version: 1,
      },
      {
        id: 'te-3', org_id: ORG_NS, user_id: U_WES, project_id: P_VERIDIAN, task_id: 'wi-4', timesheet_id: TS_WES_PREV,
        billable_code_id: BC_ARCH, billable: true, entry_date: addDaysIso(prevMonday, 2),
        start_time: isoAt(addDaysIso(prevMonday, 2), '09:00:00.000Z'), end_time: isoAt(addDaysIso(prevMonday, 2), '16:00:00.000Z'),
        duration_seconds: 7 * 3600, notes: 'FHIR security gateway architecture review', source: 'timer',
        approval_status: 'approved', idempotency_key: 'seed-te-3', revisions: [], created_at: isoAt(addDaysIso(prevMonday, 2), '16:10:00.000Z'), version: 1,
      },
      // Draft current week entries for Wes (editable!)
      {
        id: 'te-4', org_id: ORG_NS, user_id: U_WES, project_id: P_HELION, task_id: 'wi-2', timesheet_id: TS_WES_CURR,
        billable_code_id: BC_STD, billable: true, entry_date: addDaysIso(thisMonday, 0),
        start_time: isoAt(addDaysIso(thisMonday, 0), '09:30:00.000Z'), end_time: isoAt(addDaysIso(thisMonday, 0), '15:30:00.000Z'),
        duration_seconds: 6 * 3600, notes: 'Live outage WebSocket delta state reducer', source: 'timer',
        approval_status: 'draft', idempotency_key: 'seed-te-4', revisions: [], created_at: isoAt(addDaysIso(thisMonday, 0), '15:35:00.000Z'), version: 1,
      },
      {
        id: 'te-5', org_id: ORG_NS, user_id: U_WES, project_id: P_VERIDIAN, task_id: 'wi-4', timesheet_id: TS_WES_CURR,
        billable_code_id: BC_STD, billable: true, entry_date: addDaysIso(thisMonday, 1),
        start_time: isoAt(addDaysIso(thisMonday, 1), '10:00:00.000Z'), end_time: isoAt(addDaysIso(thisMonday, 1), '14:30:00.000Z'),
        duration_seconds: 4.5 * 3600, notes: 'OAuth2 token introspection & unit coverage', source: 'manual',
        approval_status: 'draft', idempotency_key: 'seed-te-5', revisions: [], created_at: isoAt(addDaysIso(thisMonday, 1), '14:40:00.000Z'), version: 1,
      },
      // Submitted previous week entries for Elena (awaiting reviewer approval in Reviewer Queue!)
      {
        id: 'te-6', org_id: ORG_NS, user_id: U_ELENA, project_id: P_COBALT, task_id: 'wi-6', timesheet_id: TS_ELENA_PREV,
        billable_code_id: BC_STD, billable: true, entry_date: addDaysIso(prevMonday, 1),
        start_time: isoAt(addDaysIso(prevMonday, 1), '09:00:00.000Z'), end_time: isoAt(addDaysIso(prevMonday, 1), '17:00:00.000Z'),
        duration_seconds: 8 * 3600, notes: 'SQL explain-analyze and covering index benchmarks', source: 'timer',
        approval_status: 'submitted', idempotency_key: 'seed-te-6', revisions: [], created_at: isoAt(addDaysIso(prevMonday, 1), '17:05:00.000Z'), version: 1,
      },
      {
        id: 'te-7', org_id: ORG_NS, user_id: U_ELENA, project_id: P_COBALT, task_id: 'wi-7', timesheet_id: TS_ELENA_PREV,
        billable_code_id: BC_STD, billable: true, entry_date: addDaysIso(prevMonday, 3),
        start_time: isoAt(addDaysIso(prevMonday, 3), '09:00:00.000Z'), end_time: isoAt(addDaysIso(prevMonday, 3), '16:30:00.000Z'),
        duration_seconds: 7.5 * 3600, notes: 'Audit export schema & streaming CSV endpoint', source: 'timer',
        approval_status: 'submitted', idempotency_key: 'seed-te-7', revisions: [], created_at: isoAt(addDaysIso(prevMonday, 3), '16:35:00.000Z'), version: 1,
      },
      // Approved entries for Marcus on Apex
      {
        id: 'te-8', org_id: ORG_NS, user_id: U_MARCUS, project_id: P_APEX, task_id: 'wi-8', timesheet_id: TS_MARCUS_PREV,
        billable_code_id: BC_STD, billable: true, entry_date: addDaysIso(prevMonday, 2),
        start_time: isoAt(addDaysIso(prevMonday, 2), '09:00:00.000Z'), end_time: isoAt(addDaysIso(prevMonday, 2), '17:00:00.000Z'),
        duration_seconds: 8 * 3600, notes: 'Pickup checkout flows and responsive specs', source: 'timer',
        approval_status: 'approved', idempotency_key: 'seed-te-8', revisions: [], created_at: isoAt(addDaysIso(prevMonday, 2), '17:05:00.000Z'), version: 1,
      },
      {
        id: 'te-9', org_id: ORG_NS, user_id: U_MARCUS, project_id: P_PLAYBOOK, task_id: null, timesheet_id: TS_MARCUS_PREV,
        billable_code_id: BC_INT, billable: false, entry_date: addDaysIso(prevMonday, 4),
        start_time: isoAt(addDaysIso(prevMonday, 4), '13:00:00.000Z'), end_time: isoAt(addDaysIso(prevMonday, 4), '16:00:00.000Z'),
        duration_seconds: 3 * 3600, notes: 'Design ops documentation', source: 'manual',
        approval_status: 'approved', idempotency_key: 'seed-te-9', revisions: [], created_at: isoAt(addDaysIso(prevMonday, 4), '16:05:00.000Z'), version: 1,
      },
      // Meridian isolated time entry
      {
        id: 'te-mr-1', org_id: ORG_MR, user_id: U_SAM, project_id: P_MERIDIAN, task_id: 'wi-mr-1', timesheet_id: null,
        billable_code_id: BC_MR, billable: true, entry_date: thisMonday,
        start_time: isoAt(thisMonday, '09:00:00.000Z'), end_time: isoAt(thisMonday, '17:00:00.000Z'),
        duration_seconds: 8 * 3600, notes: 'Confidential Meridian financial diligence', source: 'timer',
        approval_status: 'approved', idempotency_key: 'seed-te-mr-1', revisions: [], created_at: isoAt(thisMonday, '17:00:00.000Z'), version: 1,
      },
    ],
    rate_cards: [
      { id: 'rc-1', org_id: ORG_NS, project_id: null, role_label: 'Staff Engineer', internal_cost_rate: 105, bill_rate: 205 },
      { id: 'rc-2', org_id: ORG_NS, project_id: null, role_label: 'Senior Backend Engineer', internal_cost_rate: 92, bill_rate: 185 },
      { id: 'rc-3', org_id: ORG_NS, project_id: null, role_label: 'Principal Designer', internal_cost_rate: 85, bill_rate: 170 },
      { id: 'rc-4', org_id: ORG_NS, project_id: null, role_label: 'Cloud Architect', internal_cost_rate: 110, bill_rate: 215 },
      { id: 'rc-5', org_id: ORG_NS, project_id: P_HELION, role_label: 'Staff Engineer', internal_cost_rate: 105, bill_rate: 195 },
      { id: 'rc-mr-1', org_id: ORG_MR, project_id: null, role_label: 'Senior Consultant', internal_cost_rate: 95, bill_rate: 210 },
    ],
    notifications: [
      {
        id: 'nt-1', org_id: ORG_NS, recipient_id: U_JORDAN, category: 'schedule_change',
        title: 'Capacity overallocation detected: Wes Carter (130%)',
        body: 'Helion Grid Portal and Veridian Telemetry API both book Wes Carter this week (52h / 40h available).',
        link_to: '/capacity', read: false, created_at: isoAt(thisMonday, '09:00:00.000Z'),
      },
      {
        id: 'nt-2', org_id: ORG_NS, recipient_id: U_MAYA, category: 'approval',
        title: 'Timesheet awaiting review: Elena Rostova',
        body: 'Elena submitted 15.5h for the week of ' + prevMonday + '.',
        link_to: '/timesheets', read: false, created_at: isoAt(thisMonday, '09:15:00.000Z'),
      },
      {
        id: 'nt-3', org_id: ORG_NS, recipient_id: U_JORDAN, category: 'blocker',
        title: 'Blocker flagged on Helion Grid Portal',
        body: 'Devon Brooks flagged VPC peering ticket #SEC-418 on PostgreSQL read replicas.',
        link_to: `/projects/${P_HELION}`, read: false, created_at: isoAt(thisMonday, '14:16:00.000Z'),
      },
      {
        id: 'nt-4', org_id: ORG_NS, recipient_id: U_WES, category: 'assignment',
        title: 'Assigned critical task on Helion Grid Portal',
        body: 'Live substation outage map & alert drawer is due Friday.',
        link_to: '/my-work', read: false, created_at: isoAt(thisMonday, '08:30:00.000Z'),
      },
    ],
    saved_views: [
      { id: 'sv-1', org_id: ORG_NS, user_id: U_JORDAN, scope: 'projects', name: 'At-Risk Client Projects', filters: { health: 'at_risk', status: 'active' }, created_at: isoAt(thisMonday) },
      { id: 'sv-2', org_id: ORG_NS, user_id: U_JORDAN, scope: 'reports', name: 'Helion Energy — Current Week', filters: { clientId: CLIENT_HELION, range: 'this_week' }, created_at: isoAt(thisMonday) },
    ],
    audit_logs: [
      { id: 'aud-1', org_id: ORG_NS, actor_id: U_PRIYA, actor_name: 'Priya Nair', action: 'invitation.created', entity_type: 'invitation', entity_id: 'inv-valid-1', details: 'Invited new.engineer@northstar.work as worker (Product Engineering)', created_at: isoAt(thisMonday, '08:00:00.000Z') },
      { id: 'aud-2', org_id: ORG_NS, actor_id: U_MAYA, actor_name: 'Maya Chen', action: 'timesheet.approved', entity_type: 'timesheet', entity_id: TS_WES_PREV, details: 'Approved Wes Carter timesheet for ' + prevMonday + ' (23.0h)', created_at: isoAt(thisMonday, '09:30:00.000Z') },
      { id: 'aud-3', org_id: ORG_NS, actor_id: U_MAYA, actor_name: 'Maya Chen', action: 'status_update.published_client', entity_type: 'project', entity_id: P_HELION, details: 'Published weekly status update to Helion Energy Client Portal', created_at: isoAt(addDaysIso(thisMonday, 1), '18:00:00.000Z') },
      { id: 'aud-mr-1', org_id: ORG_MR, actor_id: U_DIANA, actor_name: 'Diana Sterling', action: 'workspace.created', entity_type: 'workspace', entity_id: WS_MR, details: 'Initialized Meridian Advisory workspace', created_at: isoAt(prev2Monday) },
    ],
    integrations: [],
    automation_rules: [
      {
        id: 'auto-ts-submitted', org_id: ORG_NS, name: 'Tell reviewers when a timesheet is submitted', trigger: 'timesheet_submitted',
        conditions: [], actions: [{ type: 'notify_role', target: 'delivery_lead', message: '{{actor}} submitted a timesheet for {{subject}}.' }],
        enabled: true, run_count: 0, last_run_at: null, created_by: U_PRIYA, created_at: isoAt(prev2Monday), version: 1,
      },
      {
        id: 'auto-task-blocked', org_id: ORG_NS, name: 'Escalate blocked tasks to the project manager', trigger: 'task_blocked',
        conditions: [], actions: [{ type: 'notify_project_manager', target: '', message: '"{{subject}}" was marked blocked by {{actor}}.' }],
        enabled: true, run_count: 0, last_run_at: null, created_by: U_PRIYA, created_at: isoAt(prev2Monday), version: 1,
      },
    ],
    automation_runs: [],
    documents: [],
    subscriptions: [
      {
        id: 'sub-northstar', org_id: ORG_NS, plan: 'growth', status: 'active', billing_interval: 'year', seats: 15,
        trial_ends_at: null, current_period_end: addDaysIso(thisMonday, 200), provider: 'none', provider_customer_id: null, provider_mode: null,
        created_at: isoAt(prev2Monday), version: 1,
      },
      {
        id: 'sub-meridian', org_id: ORG_MR, plan: 'starter', status: 'trialing', billing_interval: 'month', seats: 3,
        trial_ends_at: addDaysIso(thisMonday, 12), current_period_end: null, provider: 'none', provider_customer_id: null, provider_mode: null,
        created_at: isoAt(prev2Monday), version: 1,
      },
    ],
    client_events: [],
  }
}
