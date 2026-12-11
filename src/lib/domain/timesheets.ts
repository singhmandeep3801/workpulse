import type { ActiveTimer, TimeEntry, Timesheet, TimesheetStatus } from '../../types'
import { ValidationError } from './permissions'

export function computeActiveTimerSeconds(timer: ActiveTimer | null, nowMs = Date.now()): number {
  if (!timer) return 0
  if (timer.status === 'paused' || !timer.last_resumed_at) {
    return Math.max(0, Math.floor(timer.accumulated_seconds))
  }
  const segmentSeconds = Math.max(0, (nowMs - new Date(timer.last_resumed_at).getTime()) / 1000)
  return Math.max(0, Math.floor(timer.accumulated_seconds + segmentSeconds))
}

const VALID_TRANSITIONS: Record<TimesheetStatus, TimesheetStatus[]> = {
  draft: ['submitted'],
  submitted: ['approved', 'returned'],
  returned: ['submitted'],
  approved: ['reopened'],
  reopened: ['submitted', 'approved'],
}

export function assertValidTimesheetTransition(current: TimesheetStatus, next: TimesheetStatus): void {
  if (!VALID_TRANSITIONS[current].includes(next)) {
    throw new ValidationError(`Invalid timesheet transition from "${current}" to "${next}".`)
  }
}

export function assertTimeEntryEditable(entry: TimeEntry, timesheet?: Timesheet): void {
  if (entry.approval_status === 'approved' || timesheet?.status === 'approved') {
    throw new ValidationError(
      'This time entry belongs to an approved timesheet and is locked against silent edits. Ask a reviewer to reopen the timesheet first.'
    )
  }
  if (entry.approval_status === 'submitted' || timesheet?.status === 'submitted') {
    throw new ValidationError(
      'This time entry is currently submitted for review. Wait for reviewer feedback or have it returned before editing.'
    )
  }
}
