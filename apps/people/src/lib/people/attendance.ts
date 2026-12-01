/**
 * The staff attendance register for one day: everyone on staff, what was
 * saved for them, and what is proposed when nothing was saved yet (on leave
 * when approved leave covers the day, present otherwise). Suspended people
 * are left out: they are not expected in.
 */
import type { LeaveRequestResponseDto } from '@aibrains/shared-types'
import { covers, isHalfDay, isTaken } from './leave'
import type { PersonRow } from './roster'
import type { StaffAttendanceDay, StaffAttendanceEntry, StaffAttendanceStatus } from './types'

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

export function buildRegister(rows: readonly PersonRow[], leaves: readonly LeaveRequestResponseDto[], day: StaffAttendanceDay | undefined, date: string): RegisterLine[] {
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

/** The PUT body for the day: one entry per line, times only for present and late. */
export function toEntries(lines: readonly RegisterLine[]): StaffAttendanceEntry[] {
  return lines.map((l) => ({
    staffId: l.row.id,
    status: l.status,
    ...(l.checkIn && (l.status === 'present' || l.status === 'late') && { checkIn: l.checkIn }),
    ...(l.note?.trim() && { note: l.note.trim() }),
  }))
}
