/**
 * Take attendance (place `take-attendance`, locked screen academics-classes-rollcall):
 * the bridge between the roll call's rows (`useRollCall`, statuses as the
 * service stores them) and the faces kit's rows (Ed-Fi
 * AttendanceEventCategoryDescriptor values).
 */
import { formatSchoolDate } from '@edforge/date-utils'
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

/** No status is no mark: the seat reads "Not marked", never present or absent. */
export function descriptorOf(status: RollStatus | null): AttendanceEventCategoryDescriptor | null {
  return status ? TO_DESCRIPTOR[status] : null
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
  /** An earlier school day ("2027-02-09"); today when left out. */
  day?: string
}

/** A real calendar day written YYYY-MM-DD: "2027-02-30" is not one. */
export function isDay(value: string): boolean {
  const at = new Date(`${value}T00:00:00Z`)
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value)
}

/** `?saved=1` is the saved page: the shell counts the unsaved roll as a task screen. */
export function parseTakeAttendanceSearch(search: Record<string, unknown>): TakeAttendanceSearch {
  return {
    ...(search.saved === 1 || search.saved === '1' ? { saved: 1 as const } : {}),
    ...(typeof search.day === 'string' && isDay(search.day) ? { day: search.day } : {}),
  }
}

/** A month ("2027-02") as the day picker draws it, the week from Monday. */
export function monthDays(month: string): { lead: number; first: string; last: string; dates: string[] } {
  const [y, m] = month.split('-').map(Number)
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const dates = Array.from({ length: count }, (_, i) => `${month}-${String(i + 1).padStart(2, '0')}`)
  return { lead: (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, first: dates[0], last: dates[count - 1], dates }
}

export function shiftMonth(month: string, by: number): string {
  const [y, m] = month.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + by, 1)).toISOString().slice(0, 7)
}

export function weekdayNames(locale: string): string[] {
  const format = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' })
  // 2027-02-01 is a Monday.
  return Array.from({ length: 7 }, (_, i) => format.format(new Date(Date.UTC(2027, 1, 1 + i))).slice(0, 2))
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

/** The minutes a zone is ahead of UTC at an instant. */
function zoneOffset(at: number, timeZone: string): number {
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(at))
      .map((x) => [x.type, x.value]),
  )
  return (Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour) % 24, Number(p.minute)) - at) / 60000
}

/** A saved check-in time ("09:36" on the school's day, in its zone) as the instant the faces kit takes. */
export function checkInInstant(day: string, clock: string | undefined, timeZone: string | undefined): string | null {
  const m = /^(\d{1,2}):(\d{2})/.exec(clock ?? '')
  const d = /^(\d{4})-(\d{2})-(\d{2})/.exec(day)
  if (!m || !d) return null
  const wall = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(m[1]), Number(m[2]))
  if (!timeZone) return new Date(wall).toISOString()
  try {
    return new Date(wall - zoneOffset(wall, timeZone) * 60000).toISOString()
  } catch {
    return new Date(wall).toISOString()
  }
}

/** The instant a student came in, as the check-in time the service stores: "09:36" in the school's zone. */
export function checkInClock(instant: string, timeZone: string | undefined): string | undefined {
  const at = new Date(instant)
  if (Number.isNaN(at.getTime())) return undefined
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(at)
  } catch {
    return undefined
  }
}

export interface LeaveLike {
  studentId: string
  fromDate: string
  toDate: string
  status: string
  category: string
}

/** Students with leave asked for or granted on the day: drawn apart from the seats, under the roll. */
export function onLeaveToday<L extends LeaveLike>(leave: readonly L[], day: string, roster: ReadonlySet<string>): L[] {
  return leave.filter((l) => roster.has(l.studentId) && (l.status === 'pending' || l.status === 'approved') && l.fromDate <= day && l.toDate >= day)
}

export interface LeaveGroup {
  asked: boolean
  category: string
  toDate: string
  ids: string[]
}

/** Leave drawn as lines: one per kind, end day and whether it is only asked, in the order asked. */
export function leaveGroups(leave: readonly LeaveLike[]): LeaveGroup[] {
  const groups: LeaveGroup[] = []
  for (const l of leave) {
    const asked = l.status === 'pending'
    const g = groups.find((x) => x.asked === asked && x.category === l.category && x.toDate === l.toDate)
    if (g) {
      if (!g.ids.includes(l.studentId)) g.ids.push(l.studentId)
    } else groups.push({ asked, category: l.category, toDate: l.toDate, ids: [l.studentId] })
  }
  return groups
}

/** The leave's last day as a reader says it: the weekday within the week, else the date. */
export function untilWords(toDate: string, today: string, locale: string, bs = false): string {
  const at = (d: string) => Date.parse(`${d.slice(0, 10)}T12:00:00Z`)
  const end = at(toDate)
  if (Number.isNaN(end)) return toDate
  const days = Math.round((end - at(today)) / 86400000)
  if (bs && !(days >= 0 && days < 7)) return formatSchoolDate(toDate.slice(0, 10), 'monthDay', { calendar: 'bikram_sambat' })
  const options: Intl.DateTimeFormatOptions = days >= 0 && days < 7 ? { weekday: 'long', timeZone: 'UTC' } : { month: 'short', day: 'numeric', timeZone: 'UTC' }
  return new Intl.DateTimeFormat(locale, options).format(new Date(end))
}
