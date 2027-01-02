/**
 * Office staff's Today (design: shell/today/staff.html): which of their own
 * leave to show, and which days ahead change their week. Pure.
 */

import { addIsoDays, schoolDayOf } from '@edforge/date-utils'

export interface LeaveFacts {
  leaveId: string
  leaveType: string
  startDate: string
  endDate: string
  totalDays: number
  status: string
  approvedByName?: string
  approvedAt?: string
}

type LeaveState = 'waiting' | 'approved' | 'taken'

export interface LeaveRow extends LeaveFacts {
  state: LeaveState
}

const SHOWN = 3
const APPROVED = new Set(['approved', 'in_progress', 'completed'])

/** What is still ahead, soonest first, then the last one taken. A refused or withdrawn ask is left to My leave. */
export function ownLeaveRows(leave: readonly LeaveFacts[], today: string): LeaveRow[] {
  const day = (iso: string) => iso.slice(0, 10)
  const ahead = leave
    .filter((l) => day(l.endDate) >= today && (l.status === 'pending' || APPROVED.has(l.status)))
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
    .map((l): LeaveRow => ({ ...l, state: l.status === 'pending' ? 'waiting' : 'approved' }))
  const last = leave
    .filter((l) => day(l.endDate) < today && APPROVED.has(l.status))
    .sort((a, b) => b.startDate.localeCompare(a.startDate))[0]
  return [...ahead.slice(0, last ? SHOWN - 1 : SHOWN), ...(last ? [{ ...last, state: 'taken' as const }] : [])]
}

export interface DayFacts {
  date: string
  isHoliday: boolean
  events: readonly { eventType: string; description?: string; startTime?: string; endTime?: string }[]
}

export interface WeekRow {
  key: string
  date: string
  title: string
  from?: string
  until?: string
  noSchool: boolean
}

/** Days whose hours differ for someone who isn't teaching. A teachers' briefing or deadline changes nobody else's day. */
const CHANGES = new Set(['holiday', 'break', 'student_holiday', 'non_instructional_day', 'weather_day', 'teacher_only', 'in_service', 'conference_day', 'early_release', 'late_start'])
const NO_SCHOOL = new Set(['holiday', 'break', 'weather_day'])

/** An approval from the last six days is said with its weekday: "on Monday". */
export function approvedThisWeek(approvedAt: string | undefined, today: string, timeZone?: string): boolean {
  const day = schoolDayOf(approvedAt, timeZone)
  return !!day && day <= today && day >= addIsoDays(today, -6)
}

export function weekRows(days: readonly DayFacts[]): WeekRow[] {
  return days.flatMap((day) =>
    day.events
      .filter((e) => !!e.description && CHANGES.has(e.eventType))
      .map((e, i) => ({
        key: `${day.date}-${i}`,
        date: day.date,
        title: e.description ?? '',
        from: e.startTime,
        until: e.endTime,
        noSchool: day.isHoliday || NO_SCHOOL.has(e.eventType),
      })),
  )
}
