import test from 'node:test'
import assert from 'node:assert/strict'
import { WorkPulseEngine, type StorageLike } from '../src/lib/backend/workpulseStore'
import { createSeedDatabase, DEMO_PASSWORD } from '../src/lib/backend/seedData'
import {
  ConflictError,
  InvalidInvitationError,
  PermissionDeniedError,
  SaveFailureError,
  TenantIsolationError,
  ValidationError,
} from '../src/lib/domain/permissions'
import {
  addDaysIso,
  compareScenarioToPublished,
  computePersonWeekSummary,
  detectDependencyConflicts,
  generateWeekStarts,
  getMondayOfWeek,
} from '../src/lib/domain/capacity'
import { computeProjectFinancials } from '../src/lib/domain/financials'
import { computeTruthfulTaskCohorts, serializeToCsv } from '../src/lib/domain/reporting'
import { computeActiveTimerSeconds } from '../src/lib/domain/timesheets'

class TestStorage implements StorageLike {
  map = new Map<string, string>()
  getItem(k: string) { return this.map.get(k) ?? null }
  setItem(k: string, v: string) { this.map.set(k, v) }
  removeItem(k: string) { this.map.delete(k) }
}

function makeEngine(storage?: StorageLike) {
  return new WorkPulseEngine({
    storage: storage ?? new TestStorage(),
    initialDb: createSeedDatabase(new Date('2026-12-09T12:00:00Z')),
    enableBroadcast: false,
  })
}

test('1. Admin workspace provisioning, authorized invitations, and multi-tenant isolation', () => {
  const engine = makeEngine()

  // New org signup creates isolated organization as org_owner (no self-selected role into Northstar)
  const ownerCtx = engine.signupWorkspaceOwner({
    full_name: 'Taylor Admin',
    email: 'taylor@harbor.work',
    password: 'securePassword123',
    org_name: 'Harbor Delivery Co',
    workspace_name: 'Harbor Core Ops',
  })
  assert.equal(ownerCtx.member.role, 'org_owner')
  assert.equal(ownerCtx.organization.name, 'Harbor Delivery Co')

  const ownerData = engine.getWorkspaceData(ownerCtx.member)
  assert.equal(ownerData.projects.length, 0, 'New org must not see Northstar or Meridian projects')
  const coreTeamId = ownerData.teams[0].id

  // Admin invites a PM and a Worker
  const pmInvite = engine.createInvitation(ownerCtx.member, {
    email: 'pat.pm@harbor.work',
    role: 'project_manager',
    team_id: coreTeamId,
  })
  const workerInvite = engine.createInvitation(ownerCtx.member, {
    email: 'riley.dev@harbor.work',
    role: 'worker',
    team_id: coreTeamId,
  })

  const pmCtx = engine.acceptInvitation(pmInvite.token, { full_name: 'Pat PM', password: 'password123', job_title: 'Delivery PM' })
  const workerCtx = engine.acceptInvitation(workerInvite.token, { full_name: 'Riley Dev', password: 'password123', job_title: 'Engineer' })

  assert.equal(pmCtx.member.org_id, ownerCtx.organization.id)
  assert.equal(pmCtx.member.role, 'project_manager')
  assert.equal(workerCtx.member.role, 'worker')
  assert.equal(workerCtx.member.team_id, coreTeamId)

  // Separate organization (Meridian Advisory) cannot see Harbor or Northstar records
  const meridianCtx = engine.login('diana.owner@meridian.work', DEMO_PASSWORD)
  const meridianData = engine.getWorkspaceData(meridianCtx.member)
  assert.ok(meridianData.projects.every((p) => p.org_id === meridianCtx.organization.id))
  assert.ok(!meridianData.members.some((m) => m.email === 'taylor@harbor.work'))

  // Direct cross-org read/write is explicitly rejected with TenantIsolationError
  assert.throws(
    () => engine.getProjectById(meridianCtx.member, 'proj-helion-grid'),
    TenantIsolationError
  )
})

test('2. Lead converts intake request into project, sets milestones, detects contention & dependency conflicts', () => {
  const engine = makeEngine()
  const leadCtx = engine.login('jordan.lead@northstar.work', DEMO_PASSWORD)
  const wsData = engine.getWorkspaceData(leadCtx.member)

  // Verify two existing projects compete for Wes Carter (>40h booked in current week)
  const thisMonday = getMondayOfWeek(new Date('2026-12-09T12:00:00Z'))
  const wes = wsData.members.find((m) => m.id === 'user-wes-eng')!
  const wesWeek = computePersonWeekSummary(wes, thisMonday, wsData.allocations, wsData.holidays, wsData.time_off)
  assert.equal(wesWeek.totalBookedHours, 52)
  assert.equal(wesWeek.overallocatedHours, 12)
  assert.equal(wesWeek.status, 'overallocated')

  // Convert approved intake request into active project with template milestones
  const conversion = engine.convertIntakeToProject(leadCtx.member, 'inq-1', {
    team_id: 'team-eng',
    assign_member_id: 'user-wes-eng',
    weekly_hours: 16,
  })
  assert.ok(conversion.project.id)
  assert.ok(conversion.milestones.length >= 2)
  assert.ok(conversion.workItems.length >= 2)

  // Add a custom milestone scheduled BEFORE its predecessor to verify dependency conflict detection
  const pred = conversion.milestones[0]
  const badMs = engine.createMilestone(leadCtx.member, {
    project_id: conversion.project.id,
    title: 'Premature Cutover Check',
    due_date: addDaysIso(pred.due_date, -5),
    depends_on_milestone_id: pred.id,
  })
  const refreshed = engine.getWorkspaceData(leadCtx.member)
  const conflicts = detectDependencyConflicts(refreshed.milestones, refreshed.work_items)
  assert.ok(conflicts.some((c) => c.itemId === badMs.id))
})

test('3. Draft staffing scenario stays isolated, computes delivery & cost deltas, and publishes atomically', () => {
  const engine = makeEngine()
  const leadCtx = engine.login('jordan.lead@northstar.work', DEMO_PASSWORD)
  const thisMonday = getMondayOfWeek(new Date('2026-12-09T12:00:00Z'))
  const weeks = generateWeekStarts(thisMonday, 4)

  // Create fresh draft scenario
  const scenario = engine.createScenario(leadCtx.member, {
    name: 'Test Rebalance Scenario',
    description: 'Shift Veridian hours from Wes to Elena',
  })

  // Reassign al-2, al-4, al-6 inside the draft scenario ONLY
  const liveBefore = engine.getWorkspaceData(leadCtx.member).allocations
  for (const allocId of ['al-2', 'al-4', 'al-6']) {
    const orig = scenario.allocations.find((a) => a.id === allocId)!
    engine.upsertAllocation(leadCtx.member, {
      ...orig,
      user_id: 'user-elena-eng',
      scenarioId: scenario.id,
    })
  }
  engine.updateScenarioProjectDate(leadCtx.member, scenario.id, 'proj-helion-grid', addDaysIso(thisMonday, 28))

  // Verify published live plan is completely untouched!
  const afterDraftData = engine.getWorkspaceData(leadCtx.member)
  const liveAl2 = afterDraftData.allocations.find((a) => a.id === 'al-2')!
  assert.equal(liveAl2.user_id, 'user-wes-eng', 'Draft edits must NOT mutate live allocations before publish')

  // Compare draft against published plan
  const latestScenario = afterDraftData.scenarios.find((s) => s.id === scenario.id)!
  const diff = compareScenarioToPublished({
    scenario: latestScenario,
    publishedAllocations: liveBefore,
    members: afterDraftData.members,
    projects: afterDraftData.projects,
    holidays: afterDraftData.holidays,
    timeOff: afterDraftData.time_off,
    weeks,
  })
  assert.ok(diff.overallocatedHoursDelta < 0, 'Rebalance must reduce overallocated hours')
  assert.ok(diff.totalCostDelta < 0, 'Moving hours from $105/h Staff Eng to $92/h Senior Eng reduces forecast cost')
  assert.ok(diff.assumptionsSummary.length >= 3)

  // Publish scenario atomically
  const published = engine.publishScenario(leadCtx.member, scenario.id, 'Approved in test review')
  assert.equal(published.status, 'published')
  assert.equal(published.publish_history.length, 1)

  // Worker Elena now sees her updated allocation in live data + inbox notification!
  const elenaCtx = engine.login('elena.eng@northstar.work', DEMO_PASSWORD)
  const elenaData = engine.getWorkspaceData(elenaCtx.member)
  assert.equal(elenaData.allocations.find((a) => a.id === 'al-2')?.user_id, 'user-elena-eng')
  assert.ok(elenaData.notifications.some((n) => n.category === 'schedule_change' && n.title.includes('Test Rebalance Scenario')))
})

test('4. Persistent timer survives reload, blocks concurrent timers, supports manual entry & idempotent save', () => {
  const sharedStorage = new TestStorage()
  const engineBeforeReload = makeEngine(sharedStorage)
  const wesCtx = engineBeforeReload.login('wes.eng@northstar.work', DEMO_PASSWORD)

  const timer = engineBeforeReload.startTimer(wesCtx.member, {
    project_id: 'proj-helion-grid',
    task_id: 'wi-2',
    billable_code_id: 'bc-std',
    notes: 'Building alert drawer',
  })
  assert.equal(timer.status, 'running')

  // Concurrent second timer blocked
  assert.throws(
    () => engineBeforeReload.startTimer(wesCtx.member, { project_id: 'proj-veridian-api', task_id: null, billable_code_id: 'bc-std' }),
    ValidationError
  )

  // Simulate full browser reload by constructing a brand new WorkPulseEngine over the same storage
  const engineAfterReload = new WorkPulseEngine({ storage: sharedStorage, enableBroadcast: false })
  const reloadedSession = engineAfterReload.getPersistedSession()
  assert.ok(reloadedSession)
  const reloadedData = engineAfterReload.getWorkspaceData(reloadedSession.member)
  assert.ok(reloadedData.active_timer, 'Active timer must survive reload')
  assert.equal(reloadedData.active_timer.id, timer.id)

  // Pause & resume elapsed calculation
  engineAfterReload.pauseTimer(reloadedSession.member)
  engineAfterReload.resumeTimer(reloadedSession.member)
  const elapsedFuture = computeActiveTimerSeconds(
    engineAfterReload.getWorkspaceData(reloadedSession.member).active_timer,
    Date.now() + 3600 * 1000
  )
  assert.ok(elapsedFuture >= 3599)

  // Stop & save timer
  const savedEntry = engineAfterReload.stopTimerAndSave(reloadedSession.member, { minimumSecondsOverride: 1800 })
  assert.equal(savedEntry.duration_seconds, 1800)
  assert.equal(engineAfterReload.getWorkspaceData(reloadedSession.member).active_timer, null)

  // Add missed entry manually + test idempotency key prevents duplicate
  const thisMonday = getMondayOfWeek(new Date('2026-12-09T12:00:00Z'))
  const m1 = engineAfterReload.addManualTimeEntry(reloadedSession.member, {
    project_id: 'proj-helion-grid',
    task_id: 'wi-2',
    billable_code_id: 'bc-std',
    entry_date: addDaysIso(thisMonday, 2),
    duration_minutes: 120,
    notes: 'Missed architecture pairing session',
    idempotency_key: 'idem-key-123',
  })
  const m2 = engineAfterReload.addManualTimeEntry(reloadedSession.member, {
    project_id: 'proj-helion-grid',
    task_id: 'wi-2',
    billable_code_id: 'bc-std',
    entry_date: addDaysIso(thisMonday, 2),
    duration_minutes: 120,
    notes: 'Missed architecture pairing session',
    idempotency_key: 'idem-key-123',
  })
  assert.equal(m1.id, m2.id, 'Duplicate submission with same idempotency key must return existing entry')

  // Submit weekly timesheet
  const ts = engineAfterReload.submitTimesheet(reloadedSession.member, thisMonday)
  assert.equal(ts.status, 'submitted')
})

test('5. Timesheet review return -> correction with history -> approval lock -> finance totals update', () => {
  const engine = makeEngine()
  const elenaCtx = engine.login('elena.eng@northstar.work', DEMO_PASSWORD)
  const mayaCtx = engine.login('maya.pm@northstar.work', DEMO_PASSWORD)
  const sophiaCtx = engine.login('sophia.fin@northstar.work', DEMO_PASSWORD)

  // Finance before approval on Cobalt
  const beforeData = engine.getWorkspaceData(sophiaCtx.member)
  const cobalt = beforeData.projects.find((p) => p.id === 'proj-cobalt-risk')!
  const finBefore = computeProjectFinancials({
    project: cobalt,
    workItems: beforeData.work_items,
    allocations: beforeData.allocations,
    timeEntries: beforeData.time_entries,
    members: beforeData.members,
    rateCards: beforeData.rate_cards,
    billableCodes: beforeData.billable_codes,
  })
  assert.equal(finBefore.approvedHours, 0)
  assert.equal(finBefore.loggedHours, 15.5)

  // Reviewer returns Elena's submitted timesheet (requires comment)
  assert.throws(
    () => engine.reviewTimesheet(mayaCtx.member, 'ts-elena-prev', 'return', ''),
    ValidationError
  )
  const returned = engine.reviewTimesheet(mayaCtx.member, 'ts-elena-prev', 'return', 'Please verify Thursday audit export hours.')
  assert.equal(returned.status, 'returned')

  // Worker corrects entry with audit reason and resubmits
  const corrected = engine.correctTimeEntry(elenaCtx.member, 'te-7', {
    duration_minutes: 480, // 8.0h instead of 7.5h
    notes: 'Audit export schema & streaming CSV endpoint (verified)',
    reason: 'Added 30 min debugging missed from Thursday session',
  })
  assert.equal(corrected.revisions.length, 1)
  assert.equal(corrected.revisions[0].previous_duration_seconds, 7.5 * 3600)
  assert.equal(corrected.revisions[0].new_duration_seconds, 8 * 3600)

  engine.submitTimesheet(elenaCtx.member, returned.week_start)

  // Reviewer approves and locks timesheet
  const approved = engine.reviewTimesheet(mayaCtx.member, 'ts-elena-prev', 'approve', 'Verified and approved.')
  assert.equal(approved.status, 'approved')

  // Approved entries are protected against silent mutation!
  assert.throws(
    () => engine.correctTimeEntry(elenaCtx.member, 'te-7', { duration_minutes: 60, notes: 'Silent tamper', reason: 'Attempt' }),
    ValidationError
  )

  // Finance report immediately reflects the approved 16.0h!
  const afterData = engine.getWorkspaceData(sophiaCtx.member)
  const finAfter = computeProjectFinancials({
    project: cobalt,
    workItems: afterData.work_items,
    allocations: afterData.allocations,
    timeEntries: afterData.time_entries,
    members: afterData.members,
    rateCards: afterData.rate_cards,
    billableCodes: afterData.billable_codes,
  })
  assert.equal(finAfter.approvedHours, 16)
  assert.ok(finAfter.billableApprovedAmount > 0)
  assert.ok(finAfter.actualApprovedCost > 0)

  // Finance reviewer can explicitly reopen with audit log
  const reopened = engine.reviewTimesheet(sophiaCtx.member, 'ts-elena-prev', 'reopen', 'Client requested code split.')
  assert.equal(reopened.status, 'reopened')
})

test('6. Truthful reporting cohorts, CSV export, and Client Guest strict published-only access', () => {
  const engine = makeEngine()
  const leadCtx = engine.login('jordan.lead@northstar.work', DEMO_PASSWORD)
  const leadData = engine.getWorkspaceData(leadCtx.member)
  const thisMonday = getMondayOfWeek(new Date('2026-12-09T12:00:00Z'))

  // wi-1 was created 2 weeks ago and completed THIS week; wi-6 was created THIS week and completed THIS week
  const cohort = computeTruthfulTaskCohorts(leadData.work_items, {
    from: thisMonday,
    to: addDaysIso(thisMonday, 6),
    label: 'This week',
  })
  assert.equal(cohort.completedInPeriod.length, 2, 'Both wi-1 and wi-6 were completed in this period')
  assert.equal(cohort.createdCohortCompleted.length, 1, 'Only wi-6 was both created AND completed in this period')
  assert.notEqual(
    cohort.completedInPeriod.length,
    cohort.createdCohortCompleted.length,
    'Truthful cohorts must distinguish completed-in-period from created-cohort completed'
  )
  assert.ok(cohort.outstandingAsOfEndDate.length >= 6)
  assert.ok(cohort.overdueAsOfEndDate.some((w) => w.id === 'wi-11'))

  // CSV serialization escapes commas and quotes cleanly
  const csv = serializeToCsv(['Project', 'Notes'], [['HLN-201', 'Phase 1, "verified"']])
  assert.equal(csv, 'Project,Notes\nHLN-201,"Phase 1, ""verified"""')

  // Client Guest (Claire Vance - Helion Energy) sees ONLY explicitly published Helion records
  const clientCtx = engine.login('claire.client@helion.example', DEMO_PASSWORD)
  const clientData = engine.getWorkspaceData(clientCtx.member)

  assert.equal(clientData.projects.length, 1)
  assert.equal(clientData.projects[0].id, 'proj-helion-grid')
  assert.ok(!clientData.projects.some((p) => p.id === 'proj-helion-internal'), 'Unpublished Helion internal project must be hidden')
  assert.ok(!clientData.projects.some((p) => p.id === 'proj-veridian-api'), 'Other clients projects must be hidden')
  assert.ok(clientData.milestones.every((m) => m.client_published))
  assert.ok(!clientData.milestones.some((m) => m.id === 'ms-hln-3'), 'Internal margin milestone must be hidden')
  assert.ok(clientData.status_updates.every((u) => u.published_to_client))
  assert.ok(!clientData.status_updates.some((u) => u.id === 'su-2'), 'Internal margin status update must be hidden')
  assert.equal(clientData.rate_cards.length, 0, 'Client guest must never receive rate cards')
  assert.equal(clientData.allocations.length, 0, 'Client guest must never receive internal staffing grid')
})

test('7. Failure cases: expired/invalid invites, simulated save failure, optimistic concurrency conflicts, RBAC denials', () => {
  const engine = makeEngine()
  const priyaCtx = engine.login('priya.admin@northstar.work', DEMO_PASSWORD)
  const wesCtx = engine.login('wes.eng@northstar.work', DEMO_PASSWORD)

  // Invalid invite token
  assert.throws(() => engine.inspectInvitation('nonexistent-token-xyz'), InvalidInvitationError)

  // Expired invite token
  const expiredInfo = engine.inspectInvitation('ns-invite-expired-001')
  assert.equal(expiredInfo.valid, false)
  assert.throws(
    () => engine.acceptInvitation('ns-invite-expired-001', { full_name: 'Late User', password: 'password123' }),
    InvalidInvitationError
  )

  // Controlled transient 503 save failure preserves existing state & allows retry
  engine.setSimulatedSaveFailure(true)
  assert.throws(
    () => engine.createTeam(priyaCtx.member, { name: 'Resilience Team', workspace_id: 'ws-northstar-ops', lead_id: priyaCtx.member.id }),
    SaveFailureError
  )
  // Retry immediately succeeds
  const createdTeam = engine.createTeam(priyaCtx.member, { name: 'Resilience Team', workspace_id: 'ws-northstar-ops', lead_id: priyaCtx.member.id })
  assert.equal(createdTeam.name, 'Resilience Team')

  // Optimistic concurrency conflict (two planners editing same project concurrently)
  const pBefore = engine.getProjectById(priyaCtx.member, 'proj-helion-grid')
  const staleVersion = pBefore.version
  engine.updateProject(priyaCtx.member, 'proj-helion-grid', { description: 'Updated first' }, staleVersion)
  assert.throws(
    () => engine.updateProject(priyaCtx.member, 'proj-helion-grid', { description: 'Stale overwrite' }, staleVersion),
    ConflictError
  )

  // RBAC denials for worker attempting privileged actions
  assert.throws(
    () => engine.createInvitation(wesCtx.member, { email: 'hacker@test.com', role: 'admin', team_id: null }),
    PermissionDeniedError
  )
  assert.throws(
    () => engine.publishScenario(wesCtx.member, 'scn-q1-rebalance'),
    PermissionDeniedError
  )
  assert.throws(
    () => engine.upsertRateCard(wesCtx.member, { project_id: null, role_label: 'Eng', internal_cost_rate: 1, bill_rate: 1 }),
    PermissionDeniedError
  )
  // Worker editing another worker's assigned task is denied
  assert.throws(
    () => engine.updateWorkItem(wesCtx.member, 'wi-6', { title: 'Unauthorized edit' }),
    PermissionDeniedError
  )
})

test('8. Representative data volume benchmark (50 projects, 600 tasks, 800 allocations, 1200 time entries)', () => {
  const seed = createSeedDatabase(new Date('2026-12-09T12:00:00Z'))
  const thisMonday = getMondayOfWeek(new Date('2026-12-09T12:00:00Z'))
  const weeks = generateWeekStarts(thisMonday, 8)
  const baseProject = seed.projects[0]
  const baseTask = seed.work_items[0]
  const baseEntry = seed.time_entries[0]

  for (let i = 0; i < 45; i++) {
    seed.projects.push({ ...baseProject, id: `load-proj-${i}`, code: `LD-${i}`, name: `Load Project ${i}` })
  }
  for (let i = 0; i < 600; i++) {
    seed.work_items.push({ ...baseTask, id: `load-wi-${i}`, project_id: `load-proj-${i % 45}`, title: `Load Task ${i}` })
  }
  for (let i = 0; i < 800; i++) {
    seed.allocations.push({
      ...seed.allocations[0],
      id: `load-al-${i}`,
      project_id: `load-proj-${i % 45}`,
      user_id: i % 5 === 0 ? null : 'user-wes-eng',
      placeholder_role: i % 5 === 0 ? 'Engineer' : null,
      week_start: weeks[i % weeks.length],
      hours: 4,
    })
  }
  for (let i = 0; i < 1200; i++) {
    seed.time_entries.push({ ...baseEntry, id: `load-te-${i}`, project_id: `load-proj-${i % 45}`, idempotency_key: `load-ik-${i}` })
  }

  const start = performance.now()
  const cohort = computeTruthfulTaskCohorts(seed.work_items, { from: thisMonday, to: addDaysIso(thisMonday, 6), label: 'Load week' })
  const fin = seed.projects.slice(0, 50).map((project) =>
    computeProjectFinancials({
      project,
      workItems: seed.work_items,
      allocations: seed.allocations,
      timeEntries: seed.time_entries,
      members: seed.members,
      rateCards: seed.rate_cards,
      billableCodes: seed.billable_codes,
    })
  )
  const elapsedMs = performance.now() - start

  assert.ok(cohort.completedInPeriod.length > 0)
  assert.equal(fin.length, 50)
  assert.ok(elapsedMs < 250, `Expected <250ms at commercial load, got ${elapsedMs.toFixed(1)}ms`)
})
