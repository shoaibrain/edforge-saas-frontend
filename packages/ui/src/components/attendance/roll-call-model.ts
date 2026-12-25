/**
 * The attendance roll's data (RollCall RC-1..RC-8), in Ed-Fi terms.
 *
 * A mark is an Ed-Fi AttendanceEventCategoryDescriptor value; `null` is a
 * head not counted yet on a safety roll (RC-4), which never reads as present.
 */

export type AttendanceEventCategoryDescriptor = 'In Attendance' | 'Excused Absence' | 'Unexcused Absence' | 'Tardy'

/** `everyday`: class and staff attendance, starts answered. `safety`: night and trip attendance, counted head by head. */
export type AttendanceRollKind = 'everyday' | 'safety'

/** How a seat reads: the descriptor seen through the roll's kind. */
export type AttendanceSeatState = 'here' | 'absent' | 'late' | 'uncounted' | 'away'

export interface AttendanceRollEntry {
  /** The person's UUID (studentId or staffId): seeds their picture and keys the seat. */
  personId: string
  /** Full name, as the school writes it. */
  name: string
  /** Shown under the face; the full name is shown when two share it. */
  firstName: string
  /** Ed-Fi StudentUniqueId or StaffUniqueId, shown in the list view. */
  uniqueId?: string
  /** Roll number, shown in the list view. */
  rollNumber?: number | string
  photoUrl?: string | null
  schoolPhotoUrl?: string | null
  /** @default 'student' */
  personKind?: 'student' | 'staff'
  attendanceEventCategoryDescriptor: AttendanceEventCategoryDescriptor | null
  /** ISO time a Tardy person came in. */
  arrivalTime?: string | null
  /** Off the roll tonight, with why ("Out till Sun 4 PM"): the seat is shown but cannot be marked. */
  away?: string
  /** Under the face while marked here: "Absent yesterday", "Family note" (T-5). The full sentence goes in `notes`. */
  note?: string
  /** Once saved, the reason given for the mark: "Sick · excused" (T-3). */
  reason?: string
}

export interface AttendanceMarkChange {
  personId: string
  attendanceEventCategoryDescriptor: AttendanceEventCategoryDescriptor | null
  arrivalTime?: string
}

export function seatStateOf(entry: AttendanceRollEntry): AttendanceSeatState {
  if (entry.away) return 'away'
  switch (entry.attendanceEventCategoryDescriptor) {
    case null:
      return 'uncounted'
    case 'In Attendance':
      return 'here'
    case 'Tardy':
      return 'late'
    default:
      return 'absent'
  }
}

/** What a tap does (RC-2, RC-4): everyday toggles Absent; safety fills an empty seat and taps back. */
export function nextOnTap(kind: AttendanceRollKind, state: AttendanceSeatState): AttendanceEventCategoryDescriptor | null {
  if (kind === 'safety') return state === 'here' ? null : 'In Attendance'
  return state === 'here' ? 'Unexcused Absence' : 'In Attendance'
}

export interface AttendanceRollCount {
  total: number
  here: number
  absent: number
  late: number
  uncounted: number
}

export function countRoll(roll: readonly AttendanceRollEntry[]): AttendanceRollCount {
  const c: AttendanceRollCount = { total: 0, here: 0, absent: 0, late: 0, uncounted: 0 }
  for (const entry of roll) {
    const state = seatStateOf(entry)
    if (state === 'away') continue
    c.total++
    c[state]++
  }
  return c
}

/** First names under the faces, or the full name where two share a first name (RC-1). */
export function seatNames(roll: readonly AttendanceRollEntry[]): Map<string, string> {
  const seen = new Map<string, number>()
  for (const e of roll) seen.set(e.firstName, (seen.get(e.firstName) ?? 0) + 1)
  return new Map(roll.map((e) => [e.personId, (seen.get(e.firstName) ?? 0) > 1 ? e.name : e.firstName]))
}
