/**
 * Classroom (Ed-Fi Section) rules the classroom pages can check in the
 * browser from data they already load, for an answer while the server's own
 * checks (`/sections/check`, the identifier and availability reads) load.
 *
 * A classroom saved before meetings existed stores one class period and no
 * day: it meets in that period on every school day (spec decision 7).
 */
import type { ClassroomPosition, SectionMeeting, SectionStaff } from '../types/wave1'

/** Day ids in JavaScript order (0 = Sunday), as the school configuration and `meetings[].dayOfWeek` number them. */
export const DAY_IDS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
export type DayId = (typeof DAY_IDS)[number]

export interface Meeting {
  dayId: string
  periodId: string
}

/** The fields of a stored classroom these rules read (a subset of SectionResponseDto). */
export interface SectionLike {
  sectionId: string
  /** Missing on a few legacy rows. */
  courseId?: string
  academicYearId: string
  termId?: string
  sectionNumber: string
  courseName?: string
  primaryTeacherId?: string
  coTeacherIds?: string[]
  classPeriodId?: string
  locationId?: string
  isActive?: boolean
  meetings?: SectionMeeting[]
}

export interface ClassroomDraft {
  /** Set on edit so the classroom never clashes with itself. */
  sectionId?: string
  courseId?: string
  academicYearId?: string
  termId?: string
  staffIds: string[]
  locationId?: string
  meetings: Meeting[]
}

export interface BusyCell extends Meeting {
  reason: 'teacher' | 'room'
  /** The other classroom, e.g. "7A Science". */
  label: string
  sectionId: string
  /** The busy teacher, for teacher cells. */
  staffId?: string
  /** The busy teacher is the other classroom's teacher of record (not a co-teacher or support teacher). */
  leads?: boolean
}

export const TEACHER_LOAD_LIMIT = 30

const norm = (value: string) => value.trim().toUpperCase()
const isLive = (s: SectionLike) => s.isActive !== false

export function sectionLabel(s: Pick<SectionLike, 'sectionNumber' | 'courseName'>): string {
  return [s.sectionNumber, s.courseName].filter(Boolean).join(' ')
}

export function staffOf(s: Pick<SectionLike, 'primaryTeacherId' | 'coTeacherIds'>): string[] {
  return [s.primaryTeacherId, ...(s.coTeacherIds ?? [])].filter((id): id is string => Boolean(id))
}

/** The weekly meetings of a stored classroom; a single period means every school day. */
export function meetingsOf(s: SectionLike, schoolDays: readonly string[]): Meeting[] {
  if (s.meetings?.length) return fromSectionMeetings(s.meetings)
  return s.classPeriodId ? schoolDays.map((dayId) => ({ dayId, periodId: s.classPeriodId as string })) : []
}

export function fromSectionMeetings(meetings: readonly SectionMeeting[]): Meeting[] {
  return meetings
    .filter((m) => DAY_IDS[m.dayOfWeek] !== undefined)
    .map((m) => ({ dayId: DAY_IDS[m.dayOfWeek], periodId: m.classPeriodId }))
}

export function toSectionMeetings(meetings: readonly Meeting[]): SectionMeeting[] {
  return meetings
    .map((m) => ({ dayOfWeek: DAY_IDS.indexOf(m.dayId as DayId), classPeriodId: m.periodId }))
    .filter((m) => m.dayOfWeek >= 0 && !!m.classPeriodId)
}

/** The classroom's staff: the teacher of record, then each co-teacher in their position. */
export function toSectionStaff(
  primaryTeacherId: string,
  coTeachers: ReadonlyArray<{ staffId: string; role: Exclude<ClassroomPosition, 'TeacherOfRecord'> }>,
): SectionStaff[] {
  return [
    { staffId: primaryTeacherId, classroomPosition: 'TeacherOfRecord' },
    ...coTeachers.filter((c) => !!c.staffId).map((c) => ({ staffId: c.staffId, classroomPosition: c.role })),
  ]
}

/** Two classrooms run at the same time of year: same year, and not in two different terms. */
export function overlaps(s: SectionLike, draft: Pick<ClassroomDraft, 'academicYearId' | 'termId'>): boolean {
  if (!draft.academicYearId || s.academicYearId !== draft.academicYearId) return false
  return !(s.termId && draft.termId && s.termId !== draft.termId)
}

const SEQUENCE_PATTERN = /^(.*?)([A-Z]+|\d+)$/i

function letters(n: number): string {
  let out = ''
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) out = String.fromCharCode(65 + ((i - 1) % 26)) + out
  return out
}

/**
 * The next free identifier after the ones a course already uses this year:
 * 6A, 6B → 6C; 1, 2 → 3; none → A (or the prefix + A). The prefix is the one
 * most used, unless the page passes one (e.g. the course's only grade).
 */
export function nextIdentifier(used: readonly string[], prefix?: string): string {
  const taken = new Set(used.map(norm))
  const parsed = used.map((u) => u.trim().match(SEQUENCE_PATTERN)).filter((m): m is RegExpMatchArray => !!m)
  let base = prefix
  if (base === undefined) {
    const counts = new Map<string, number>()
    for (const m of parsed) counts.set(m[1], (counts.get(m[1]) ?? 0) + 1)
    base = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  }
  const group = parsed.filter((m) => m[1] === base)
  const numeric = group.length > 0 && group.every((m) => /^\d+$/.test(m[2]))
  for (let n = 1; n < 10_000; n++) {
    const candidate = `${base}${numeric ? n : letters(n)}`
    if (!taken.has(norm(candidate))) return candidate
  }
  return `${base}${used.length + 1}`
}

/** Identifiers live classrooms of this course already use in this year. */
export function identifiersInUse(
  sections: readonly SectionLike[],
  courseId: string | undefined,
  academicYearId: string | undefined,
  selfId?: string,
): string[] {
  if (!courseId || !academicYearId) return []
  return sections
    .filter((s) => isLive(s) && s.sectionId !== selfId && s.courseId === courseId && s.academicYearId === academicYearId)
    .map((s) => s.sectionNumber)
}

/** The live classroom of the same course and year that already uses this identifier (exact match). */
export function classroomTakingIdentifier(
  identifier: string,
  sections: readonly SectionLike[],
  courseId: string | undefined,
  academicYearId: string | undefined,
  selfId?: string,
): SectionLike | undefined {
  const wanted = norm(identifier)
  if (!wanted || !courseId || !academicYearId) return undefined
  return sections.find(
    (s) =>
      isLive(s) &&
      s.sectionId !== selfId &&
      s.courseId === courseId &&
      s.academicYearId === academicYearId &&
      norm(s.sectionNumber) === wanted,
  )
}

/**
 * Every cell in the week where one of the draft's teachers or its room is
 * already taken by another live classroom running at the same time of year.
 */
export function busyCells(draft: ClassroomDraft, sections: readonly SectionLike[], schoolDays: readonly string[]): BusyCell[] {
  const staff = new Set(draft.staffIds.filter(Boolean))
  const cells: BusyCell[] = []
  for (const s of sections) {
    if (!isLive(s) || s.sectionId === draft.sectionId || !overlaps(s, draft)) continue
    const label = sectionLabel(s)
    const sharedStaff = staffOf(s).filter((id) => staff.has(id))
    const sharedRoom = !!draft.locationId && s.locationId === draft.locationId
    if (sharedStaff.length === 0 && !sharedRoom) continue
    for (const m of meetingsOf(s, schoolDays)) {
      for (const staffId of sharedStaff) cells.push({ ...m, reason: 'teacher', label, sectionId: s.sectionId, staffId, leads: staffId === s.primaryTeacherId })
      if (sharedRoom) cells.push({ ...m, reason: 'room', label, sectionId: s.sectionId })
    }
  }
  return cells
}

/** The busy cells the draft has placed a meeting in. */
export function clashesIn(meetings: readonly Meeting[], busy: readonly BusyCell[]): BusyCell[] {
  const placed = new Set(meetings.map((m) => `${m.dayId}|${m.periodId}`))
  return busy.filter((b) => placed.has(`${b.dayId}|${b.periodId}`))
}

export interface CapacityIssues {
  /** Blocking: fewer seats than students already in the classroom. */
  belowEnrollment: boolean
  /** Warning: more seats than the room holds. */
  overRoomSeats: boolean
}

export function capacityIssues(capacity: number, enrolled = 0, roomSeats?: number): CapacityIssues {
  return {
    belowEnrollment: capacity < enrolled,
    overRoomSeats: roomSeats !== undefined && roomSeats > 0 && capacity > roomSeats,
  }
}

/** How the placed meetings compare with the course's periods a week, or null when the course sets none. */
export function meetingsVsCourse(placed: number, periodsPerWeek?: number): 'match' | 'under' | 'over' | null {
  if (!periodsPerWeek) return null
  return placed === periodsPerWeek ? 'match' : placed < periodsPerWeek ? 'under' : 'over'
}

/** Periods a week a teacher would teach: their other live classrooms this year, plus the draft if they are on it. */
export function teacherLoad(
  staffId: string,
  draft: ClassroomDraft,
  sections: readonly SectionLike[],
  schoolDays: readonly string[],
): number {
  let total = draft.staffIds.includes(staffId) ? draft.meetings.length : 0
  for (const s of sections) {
    if (!isLive(s) || s.sectionId === draft.sectionId || !overlaps(s, draft)) continue
    if (staffOf(s).includes(staffId)) total += meetingsOf(s, schoolDays).length
  }
  return total
}

/** People listed twice: the teacher of record as a co-teacher, or a co-teacher repeated. */
export function duplicateStaff(primaryId: string | undefined, coTeacherIds: readonly string[]): string[] {
  const seen = new Set<string>(primaryId ? [primaryId] : [])
  const dupes = new Set<string>()
  for (const id of coTeacherIds) {
    if (!id) continue
    if (seen.has(id)) dupes.add(id)
    seen.add(id)
  }
  return [...dupes]
}

/** Whether a year still takes new classrooms (the server accepts planning and active). */
export function yearTakesClassrooms(status: string | undefined): boolean {
  return status === undefined || status === 'planning' || status === 'active'
}

/**
 * The period, when the meetings are that one period on every school day:
 * exactly what today's single stored class period means, so it saves in full.
 */
export function singlePeriodEveryDay(meetings: readonly Meeting[], schoolDays: readonly string[]): string | undefined {
  const period = meetings[0]?.periodId
  if (!period || meetings.length !== schoolDays.length || meetings.some((m) => m.periodId !== period)) return undefined
  return schoolDays.every((d) => meetings.some((m) => m.dayId === d)) ? period : undefined
}

/**
 * Free cells added to the placed meetings until the course's periods a week
 * are met: one a day first, earliest period first, so the classroom tends to
 * meet at the same time each day. Busy cells are never chosen.
 */
export function suggestMeetings(
  placed: readonly Meeting[],
  target: number,
  schoolDays: readonly string[],
  periodIds: readonly string[],
  busy: readonly Meeting[],
): Meeting[] {
  const key = (m: Meeting) => `${m.dayId}|${m.periodId}`
  const blocked = new Set([...busy, ...placed].map(key))
  const usedDays = new Set(placed.map((m) => m.dayId))
  const out = [...placed]
  for (const oneADay of [true, false]) {
    for (const periodId of periodIds) {
      for (const dayId of schoolDays) {
        if (out.length >= target) return out
        const cell = { dayId, periodId }
        if (blocked.has(key(cell)) || (oneADay && usedDays.has(dayId))) continue
        out.push(cell)
        blocked.add(key(cell))
        usedDays.add(dayId)
      }
    }
  }
  return out
}

/** Ed-Fi SectionIdentifier length the server accepts. */
export const IDENTIFIER_MAX_LENGTH = 20

const gradeLabel = (grade: string) => (/^\d+$/.test(grade) ? `Grade ${grade}` : grade)

/**
 * The start of a first classroom's identifier, so it is recognisable on its own in reports and
 * timetables ("Grade 7 Science A", not "A"): the most descriptive form that still fits the limit
 * once a letter is added.
 */
export function identifierPrefix(courseName: string | undefined, grades: readonly string[]): string {
  const name = courseName?.trim() ?? ''
  // A name that already carries the grade ("Science 7") is not given it twice.
  const nameHasGrade = grades.length === 1 && new RegExp(`(^|\\s)${grades[0]}($|\\s)`).test(name)
  const candidates =
    grades.length === 1
      ? nameHasGrade
        ? [`${name} `, `${gradeLabel(grades[0])} `]
        : [`${gradeLabel(grades[0])} ${name} `, `${gradeLabel(grades[0])} `]
      : [`${name} `, grades.length > 1 ? `${gradeLabel(grades[0])}–${grades[grades.length - 1]} ` : '']
  return candidates.find((c) => c.trim() && c.length + 1 <= IDENTIFIER_MAX_LENGTH) ?? ''
}

/** An identifier too short or generic to recognise on a report: "A", "7", "Class 5", "Section B". */
export function isVagueIdentifier(identifier: string): boolean {
  const id = identifier.trim()
  return /^[A-Za-z0-9]{1,2}$/.test(id) || /^(class|section|grade|division)\s*[A-Za-z0-9]{1,2}$/i.test(id)
}

/**
 * The identifier to suggest: the next one in the course's own pattern when that reads clearly,
 * otherwise a descriptive one ("Grade 7 Science A") that is not taken.
 */
export function suggestIdentifier(used: readonly string[], courseName: string | undefined, grades: readonly string[]): string {
  const fromPattern = used.length > 0 ? nextIdentifier(used) : ''
  if (fromPattern && !isVagueIdentifier(fromPattern)) return fromPattern
  return nextIdentifier(used, identifierPrefix(courseName, grades))
}
