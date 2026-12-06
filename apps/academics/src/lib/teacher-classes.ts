/**
 * A teacher's Classes and Students on an upright phone (#756 §6.2, P5,
 * boards A5 and A6). Pure, so each rule is unit-tested.
 *
 * Classes: "Today", the classes that meet today in timetable order, each with
 * what it still needs; then "Rest of the week", the others with their days.
 * The pill follows Today's (P3): "Taken" once anyone is marked; "Not taken"
 * once a class that is due has started with no marks, or at once when the
 * timetable cannot say when it starts. Nothing is said while the day is not
 * known.
 *
 * Students: a section per class they teach, their class-teacher section first,
 * each in roll order; "Absent today" once the class's marks for today say so.
 */
import { minutesOf } from '@edforge/date-utils'
import type { AttendanceMode } from './grade-sections'

export interface PeriodLike {
  periodId: string
  startTime: string
  endTime: string
}

export interface Meeting {
  dayOfWeek: number
  classPeriodId: string
}

export interface TeacherClassLike {
  id: string
  title: string
  /** Weekly meetings, 0 = Sunday; none means `classPeriodId` on every day. */
  meetings: readonly Meeting[]
  classPeriodId?: string
  meetsToday: boolean
  due: boolean
  /** Students marked today; null while the day is not known. */
  recorded: number | null
}

export type ClassPill = 'taken' | 'notTaken' | null

/** The periods a class meets in on a weekday. */
export function periodsOn(row: Pick<TeacherClassLike, 'meetings' | 'classPeriodId'>, weekday: number): string[] {
  if (row.meetings.length > 0) return row.meetings.filter((m) => m.dayOfWeek === weekday).map((m) => m.classPeriodId)
  return row.classPeriodId ? [row.classPeriodId] : []
}

/** Today's classes with when each starts (null when the timetable cannot say), earliest first. */
export function classesToday<R extends TeacherClassLike>(rows: readonly R[], periods: readonly PeriodLike[], weekday: number): Array<{ row: R; start: string | null }> {
  const byId = new Map(periods.map((p) => [p.periodId, p]))
  const startOf = (r: R) => {
    const starts = periodsOn(r, weekday)
      .map((id) => byId.get(id)?.startTime)
      .filter((s): s is string => !!s && !Number.isNaN(minutesOf(s)))
      .sort((a, b) => minutesOf(a) - minutesOf(b))
    return starts[0] ?? null
  }
  return rows
    .filter((r) => r.meetsToday)
    .map((row) => ({ row, start: startOf(row) }))
    .sort((a, b) => {
      if (a.start && b.start) return minutesOf(a.start) - minutesOf(b.start) || a.row.title.localeCompare(b.row.title, undefined, { numeric: true })
      if (a.start || b.start) return a.start ? -1 : 1
      return a.row.title.localeCompare(b.row.title, undefined, { numeric: true })
    })
}

/** The rest of the week: the classes that do not meet today, by name. */
export function classesLater<R extends TeacherClassLike>(rows: readonly R[]): R[] {
  return rows.filter((r) => !r.meetsToday).sort((a, b) => a.title.localeCompare(b.title, undefined, { numeric: true }))
}

/** What a class of today still needs. `now` is minutes since midnight in the school's zone. */
export function classPill(row: TeacherClassLike, start: string | null, now: number): ClassPill {
  if (row.recorded === null) return null
  if (row.recorded > 0) return 'taken'
  if (!row.due) return null
  return start === null || minutesOf(start) <= now ? 'notTaken' : null
}

/**
 * A class's pill when its own classroom says nothing (#777 T-2): its grade
 * section's day, from the same overview. Under a once-a-day policy the
 * server may expect the register in another classroom of the section, or in
 * none, while the classroom page still says "Not taken". So: "Taken" once
 * any classroom of the section has marks; "Not taken" for the section's
 * class teacher, whose register it is, once the class has started with the
 * section still unmarked. Nothing while the day is not known. Under
 * `per_section_granular` (the overview's `effectiveMode`) every classroom
 * keeps its own register, so the section never stands in for it.
 */
export function sectionPill(
  own: ClassPill,
  section: { recorded: number | null } | undefined,
  classTeacher: boolean,
  start: string | null,
  now: number,
  mode?: AttendanceMode,
): ClassPill {
  if (own !== null || !section || section.recorded === null || mode === 'per_section_granular') return own
  if (section.recorded > 0) return 'taken'
  return classTeacher && (start === null || minutesOf(start) <= now) ? 'notTaken' : null
}

/** Minutes since midnight now, in a time zone (the device's when the zone is unknown). */
export function clockMinutes(timeZone: string | null | undefined, at: Date = new Date()): number {
  const options: Intl.DateTimeFormatOptions = { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }
  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-GB', { ...options, timeZone: timeZone ?? undefined }).formatToParts(at)
  } catch {
    parts = new Intl.DateTimeFormat('en-GB', options).formatToParts(at)
  }
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return part('hour') * 60 + part('minute')
}

// ---------------------------------------------------------------------------
// Students (A6)
// ---------------------------------------------------------------------------

export interface TaughtClass {
  /** The classroom whose roster the section lists. */
  id: string
  /** The grade section it belongs to ("7|B"). */
  sectionKey: string
  /** The person is its grade section's class teacher. */
  classTeacher: boolean
}

/**
 * The classes a teacher's Students lists, one section each: the class-teacher
 * sections first, then the rest by the given order. A subject class of a
 * section they are class teacher of is left out: its students are listed
 * already.
 */
export function studentSections<C extends TaughtClass>(classes: readonly C[]): C[] {
  const leading = classes.filter((c) => c.classTeacher)
  const covered = new Set(leading.map((c) => c.sectionKey))
  const seen = new Set<string>()
  const keepLead = leading.filter((c) => !seen.has(c.sectionKey) && seen.add(c.sectionKey))
  return [...keepLead, ...classes.filter((c) => !c.classTeacher && !covered.has(c.sectionKey))]
}

export interface RosterStudentLike {
  studentId: string
  studentName?: string
  rollNumber?: string
}

/** A marks status that keeps a student out of the room today: absent, or absent with leave. */
const AWAY = new Set(['absent', 'excused'])

export interface TaughtStudent {
  /** Unique per class: a student can sit in two of the teacher's classes. */
  key: string
  classId: string
  studentId: string
  name: string
  roll: string | null
  /** Marked absent (or on leave) today in this class. */
  absent: boolean
}

/**
 * One class's students in roll order (those without a roll after, by name),
 * each "Absent today" when the class's marks for today say so. `marks` is
 * undefined while today's marks are not read, or the class has none yet.
 */
export function taughtStudents(
  classId: string,
  roster: readonly RosterStudentLike[],
  marks: ReadonlyArray<{ studentId: string; status: string }> | undefined,
): TaughtStudent[] {
  const away = new Set((marks ?? []).filter((m) => AWAY.has(m.status)).map((m) => m.studentId))
  const name = (s: RosterStudentLike) => (s.studentName ?? '').trim()
  return [...roster]
    .sort((a, b) => {
      const ra = a.rollNumber?.trim() || ''
      const rb = b.rollNumber?.trim() || ''
      if (ra && rb) return ra.localeCompare(rb, undefined, { numeric: true }) || name(a).localeCompare(name(b))
      if (ra || rb) return ra ? -1 : 1
      return name(a).localeCompare(name(b))
    })
    .map((s) => ({ key: `${classId}:${s.studentId}`, classId, studentId: s.studentId, name: name(s), roll: s.rollNumber?.trim() || null, absent: away.has(s.studentId) }))
}
