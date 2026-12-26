/**
 * Staff attendance by faces (screen people-attendance-staff-attendance-day):
 * who is on the roll, who is off it on leave, and what a Save sends. The
 * register lines come from `buildRegister`; `marks` holds only what the person
 * changed on the page, so a re-read of the day never drops it.
 */
import type { StaffAttendanceEntryDto, StaffAttendanceStatus } from '@aibrains/shared-types'
import { toEntries, type RegisterLine } from './attendance'

export interface DayMark {
  status: StaffAttendanceStatus
  checkIn?: string
}

export type DayMarks = ReadonlyMap<string, DayMark>

/** Approved leave keeps a person off the roll: a whole day away, or a half day taken as leave. */
export function isOffRoll(line: RegisterLine): boolean {
  return line.status === 'on_leave' || (line.status === 'half_day' && !!line.leave)
}

/** The line as the page shows it: the person's own mark over what is saved or proposed. */
export function markedLine(line: RegisterLine, marks: DayMarks): RegisterLine {
  const mark = isOffRoll(line) ? undefined : marks.get(line.row.id)
  return mark ? { ...line, status: mark.status, checkIn: mark.checkIn } : line
}

/** The people whose mark differs from what is saved or proposed. */
export function changedIds(lines: readonly RegisterLine[], marks: DayMarks): string[] {
  return lines
    .filter((l) => {
      const next = markedLine(l, marks)
      return next.status !== l.status || (next.status === 'late' && next.checkIn !== l.checkIn)
    })
    .map((l) => l.row.id)
}

export interface RollCounts {
  in: number
  late: number
  absent: number
  onLeave: number
}

export function rollCounts(lines: readonly RegisterLine[]): RollCounts {
  const out: RollCounts = { in: 0, late: 0, absent: 0, onLeave: 0 }
  for (const l of lines) {
    if (isOffRoll(l)) out.onLeave += 1
    else if (l.status === 'late') out.late += 1
    else if (l.status === 'absent') out.absent += 1
    else out.in += 1
  }
  return out
}

/** The entries of a Save: every line as the page shows it. A tap back to what was there keeps its saved time. */
export function dayEntries(lines: readonly RegisterLine[], marks: DayMarks): StaffAttendanceEntryDto[] {
  const changed = new Set(changedIds(lines, marks))
  return toEntries(lines.map((l) => (changed.has(l.row.id) ? markedLine(l, marks) : l)))
}

/**
 * The entries to send over the day as the server holds it now: the person's
 * own changes win, everyone they did not touch keeps what someone else saved.
 */
export function mergeDay(
  mine: readonly StaffAttendanceEntryDto[],
  changed: readonly string[],
  stored: readonly StaffAttendanceEntryDto[],
): StaffAttendanceEntryDto[] {
  const own = new Set(changed)
  const kept = new Map(stored.map((e) => [e.staffId, e]))
  return mine.map((e) => (own.has(e.staffId) ? e : (kept.get(e.staffId) ?? e)))
}
