/**
 * Take attendance (place `take-attendance`, locked screen academics-classes-rollcall):
 * the bridge between the roll call's rows (`useRollCall`, statuses as the
 * service stores them) and the faces kit's rows (Ed-Fi
 * AttendanceEventCategoryDescriptor values).
 */
import type { AttendanceEventCategoryDescriptor, AttendanceRollEntry } from '@edforge/ui'
import type { RollEntry, RollStatus } from './progress-steps'

export interface TakeAttendanceStudent {
  studentId: string
  name: string
  number: string
  roll?: string | null
}

const TO_DESCRIPTOR: Record<RollStatus, AttendanceEventCategoryDescriptor> = {
  present: 'In Attendance',
  remote: 'In Attendance',
  late: 'Tardy',
  half_day: 'Tardy',
  early_departure: 'Tardy',
  absent: 'Unexcused Absence',
  excused: 'Excused Absence',
}

const TO_STATUS: Record<AttendanceEventCategoryDescriptor, RollStatus> = {
  'In Attendance': 'present',
  Tardy: 'late',
  'Unexcused Absence': 'absent',
  'Excused Absence': 'excused',
}

export function descriptorOf(status: RollStatus | null): AttendanceEventCategoryDescriptor {
  return status ? TO_DESCRIPTOR[status] : 'In Attendance'
}

export function statusOf(descriptor: AttendanceEventCategoryDescriptor | null): RollStatus {
  return descriptor ? TO_STATUS[descriptor] : 'present'
}

/** A seat shows the first name; two students who share it both show their full name (the kit decides). */
export function rollEntries(
  students: readonly TakeAttendanceStudent[],
  entries: Readonly<Record<string, RollEntry>>,
  arrivals: Readonly<Record<string, string>>,
  onLeave: ReadonlySet<string> = new Set(),
): AttendanceRollEntry[] {
  return students
    .filter((s) => !onLeave.has(s.studentId))
    .map((s) => ({
      personId: s.studentId,
      name: s.name,
      firstName: s.name.split(/\s+/)[0] ?? s.name,
      uniqueId: s.number || undefined,
      rollNumber: s.roll ?? undefined,
      personKind: 'student',
      attendanceEventCategoryDescriptor: descriptorOf(entries[s.studentId]?.status ?? null),
      arrivalTime: arrivals[s.studentId] ?? null,
    }))
}

/** "Grade 8 B" -> "8 B", for the phone's short title "Attendance · 8 B" and the back label's partner. */
export function classCode(title: string, gradeWord: string): string {
  const prefix = `${gradeWord} `
  return title.startsWith(prefix) ? title.slice(prefix.length) : title
}

export interface TakeAttendanceSearch {
  saved?: 1
}

/** `?saved=1` is the saved page: the shell counts the unsaved roll as a task screen. */
export function parseTakeAttendanceSearch(search: Record<string, unknown>): TakeAttendanceSearch {
  return search.saved === 1 || search.saved === '1' ? { saved: 1 } : {}
}

export interface LostMark {
  name: string
  status: RollStatus
}

/**
 * The marks Cancel would throw away (Academics 22, T-2). On a day with nothing
 * saved everyone starts here, so a student still marked here loses nothing.
 */
export function lostMarks(
  students: readonly TakeAttendanceStudent[],
  changedIds: readonly string[],
  entries: Readonly<Record<string, RollEntry>>,
  nothingSaved: boolean,
): LostMark[] {
  const changed = new Set(changedIds)
  return students
    .filter((s) => changed.has(s.studentId))
    .map((s) => ({ name: s.name, status: entries[s.studentId]?.status ?? 'present' }))
    .filter((m) => !(nothingSaved && m.status === 'present'))
}
