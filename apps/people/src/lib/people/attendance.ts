/**
 * The staff attendance register for one day: everyone on staff, what was
 * saved for them, and what is proposed when nothing was saved yet (on leave
 * when approved leave covers the day, present otherwise). Suspended people
 * are left out: they are not expected in.
 */
import type { LeaveRequestResponseDto, StaffAttendanceDayDto, StaffAttendanceEntryDto, StaffAttendanceStatus } from '@aibrains/shared-types'
import { covers, isHalfDay, isTaken } from './leave'
import type { PersonRow } from './roster'

/** The school's clock at `at`, HH:MM, as staff attendance keeps check-in times. A zone the browser doesn't know reads as the device's. */
export function clockIn(timeZone: string | undefined, at: Date = new Date()): string {
  const read = (zone: string | undefined) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zone }).format(at)
  try {
    return read(timeZone)
  } catch {
    return read(undefined)
  }
}

export const ATTENDANCE_STATUSES: StaffAttendanceStatus[] = ['present', 'late', 'half_day', 'absent', 'on_leave']

/** Exceptions stand out: late is a warning, absent a danger; present, half day and leave stay neutral. */
export const ATTENDANCE_TONE: Record<StaffAttendanceStatus, 'neutral' | 'warning' | 'danger'> = { present: 'neutral', late: 'warning', half_day: 'neutral', absent: 'danger', on_leave: 'neutral' }

export interface RegisterLine {
  row: PersonRow
  status: StaffAttendanceStatus
  checkIn?: string
  note?: string
  /** The status came from the saved day, not a proposal. */
  saved: boolean
  /** Approved leave covering the day. */
  leave?: LeaveRequestResponseDto
}

export function buildRegister(rows: readonly PersonRow[], leaves: readonly LeaveRequestResponseDto[], day: StaffAttendanceDayDto | undefined, date: string): RegisterLine[] {
  const saved = new Map((day?.entries ?? []).map((e) => [e.staffId, e]))
  return rows
    .filter((r) => r.onStaff && r.today.kind !== 'suspended' && (!r.staff.hireDate || r.staff.hireDate.slice(0, 10) <= date))
    .map((row) => {
      const leave = leaves.find((l) => l.staffId === row.id && isTaken(l.status) && covers(l, date))
      const entry = saved.get(row.id)
      if (entry) return { row, status: entry.status, checkIn: entry.checkIn, note: entry.note, saved: true, leave }
      const proposed: StaffAttendanceStatus = leave ? (isHalfDay(leave.durationType) ? 'half_day' : 'on_leave') : 'present'
      return { row, status: proposed, saved: false, leave }
    })
    .sort((a, b) => a.row.name.localeCompare(b.row.name))
}

export function registerCounts(lines: readonly RegisterLine[]): Record<StaffAttendanceStatus, number> {
  const out = Object.fromEntries(ATTENDANCE_STATUSES.map((s) => [s, 0])) as Record<StaffAttendanceStatus, number>
  for (const l of lines) out[l.status] += 1
  return out
}

/** Saved statuses only: the day line's late, half day, absent and on leave, never a proposal. */
export function markedCounts(lines: readonly RegisterLine[]): Record<StaffAttendanceStatus, number> {
  return registerCounts(lines.filter((l) => l.saved))
}

/**
 * Where a line stands on the day list (#756 §6.5 Staff attendance, D6): in
 * (present, late, half day), not in (absent) or on leave, as saved. Before
 * the day is saved only approved full-day leave is known; everyone else is
 * not marked yet, never assumed in.
 */
export type DayStatus = 'in' | 'notIn' | 'leave' | 'unmarked'

export function dayStatusOf(line: RegisterLine): DayStatus {
  if (line.saved) return line.status === 'absent' ? 'notIn' : line.status === 'on_leave' ? 'leave' : 'in'
  return line.status === 'on_leave' ? 'leave' : 'unmarked'
}

/**
 * "21 of 24": the people marked in, of everyone on the day's register. One
 * rule and one denominator, the register, on the overview (upright and on its
 * side) and the day list alike (W2-E2); null
 * until the day is saved, so nothing reads as a count no one took.
 */
export function inToday(lines: readonly RegisterLine[], day: StaffAttendanceDayDto | undefined): { in: number; of: number } | null {
  if (!day) return null
  return { in: lines.filter((l) => dayStatusOf(l) === 'in').length, of: lines.length }
}

/** The PUT body for the day: one entry per line, times only for present and late. */
export function toEntries(lines: readonly RegisterLine[]): StaffAttendanceEntryDto[] {
  return lines.map((l) => ({
    staffId: l.row.id,
    status: l.status,
    ...(l.checkIn && (l.status === 'present' || l.status === 'late') && { checkIn: l.checkIn }),
    ...(l.note?.trim() && { note: l.note.trim() }),
  }))
}
