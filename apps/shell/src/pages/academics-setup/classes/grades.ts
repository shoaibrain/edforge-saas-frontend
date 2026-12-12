/**
 * Grades and classes, worked out from the reads: each grade's classrooms
 * (a classroom belongs to the grades of its course), students, shift and
 * what to check. Pure, so the figures are tested from fixtures.
 */
import { GRADE_LEVEL_OPTIONS } from '@aibrains/shared-types'
import type { ShiftBellDto } from '@aibrains/shared-types'
import type { ShiftProfileResponseDto } from '@edforge/types/scheduling'

export interface SummaryClassroom {
  sectionId: string
  sectionName?: string
  sectionNumber?: string
  courseId?: string
  primaryTeacherId?: string
  primaryTeacherName?: string
  studentCount: number
}

export interface CourseGrades {
  courseId: string
  gradeLevels?: string[]
}

export interface Classroom {
  sectionId: string
  /** The short name on the bubble: the classroom's number, else its name. */
  short: string
  /** The full name in lists and the check. */
  name: string
  students: number
  hasTeacher: boolean
  teacherName: string | null
}

export interface Shift {
  bellScheduleId: string | null
  name: string
  start: string | null
  end: string | null
  /** Starts before every other shift today: the sunrise icon. */
  early: boolean
}

export interface GradeRow {
  code: string
  name: string
  /** Null when the classrooms could not be read (no current year). */
  classrooms: Classroom[] | null
  students: number | null
  shift: Shift | null
}

export type CheckItem =
  | { kind: 'noTeacher'; code: string; classroom: Classroom }
  | { kind: 'noClassroom'; code: string; gradeName: string }

/** The school's own name for a grade in this language, as saved; undefined when it has none. */
export function ownGradeName(labels: Record<string, Record<string, string>>, code: string, language: string): string | undefined {
  const key = labelKey(labels[code], language)
  const saved = key ? labels[code]?.[key]?.trim() : ''
  return saved || undefined
}

/** The saved locale key a name in `language` lives under: the exact tag, else one with the same base. */
export function labelKey(byLocale: Record<string, string> | undefined, language: string): string | undefined {
  if (!byLocale) return undefined
  const base = language.split('-')[0]
  return Object.keys(byLocale).find((k) => k === language) ?? Object.keys(byLocale).find((k) => k.split('-')[0] === base)
}

/** Codes in catalog order; the server stores the array as sent. */
export function orderByCatalog(codes: Iterable<string>): string[] {
  const set = new Set(codes)
  return GRADE_LEVEL_OPTIONS.filter((o) => set.has(o.value)).map((o) => o.value)
}

const short = (c: SummaryClassroom): string => {
  const number = c.sectionNumber?.trim()
  if (number && number.length <= 3) return number
  const name = c.sectionName?.trim() || number || ''
  return name.split(/\s+/).pop()?.slice(0, 3) ?? ''
}

/** Each grade's open classrooms, in the order the server lists them. */
export function classroomsByGrade(items: readonly SummaryClassroom[], courses: readonly CourseGrades[]): Map<string, Classroom[]> {
  const gradesOf = new Map(courses.map((c) => [c.courseId, c.gradeLevels ?? []]))
  const byGrade = new Map<string, Classroom[]>()
  for (const item of items) {
    const grades = item.courseId ? (gradesOf.get(item.courseId) ?? []) : []
    const classroom: Classroom = {
      sectionId: item.sectionId,
      short: short(item),
      name: item.sectionName?.trim() || item.sectionNumber?.trim() || '',
      students: item.studentCount,
      hasTeacher: !!item.primaryTeacherId,
      teacherName: item.primaryTeacherName?.trim() || null,
    }
    for (const code of new Set(grades)) byGrade.set(code, [...(byGrade.get(code) ?? []), classroom])
  }
  return byGrade
}

const bellHours = (bell: ShiftBellDto): { start: string | null; end: string | null } => {
  const periods = [...bell.periods].sort((a, b) => a.startTime.localeCompare(b.startTime))
  return { start: periods[0]?.startTime ?? null, end: periods.reduce<string | null>((end, p) => (end && end > p.endTime ? end : p.endTime), null) }
}

/**
 * The day's shifts by grade, as the shift profile gives them: a grade in
 * `gradeBells` follows that bell, every other grade the school-wide one. No
 * `gradeBells` (one bell for the whole school, or a day without classes)
 * gives no shifts.
 */
export function shiftsByGrade(profile: ShiftProfileResponseDto | null | undefined): { shifts: Shift[]; byGrade: Map<string, Shift>; rest: Shift | null } {
  const graded = profile?.gradeBells ?? []
  if (graded.length === 0) return { shifts: [], byGrade: new Map(), rest: null }
  const toShift = (bell: ShiftBellDto, fallbackName: string): Shift => ({
    bellScheduleId: bell.bellScheduleId,
    name: bell.name?.trim() || fallbackName,
    ...bellHours(bell),
    early: false,
  })
  const shifts = graded.map((g) => toShift(g.bell, ''))
  const rest = profile?.bell ? toShift(profile.bell, profile.bellScheduleName ?? '') : null
  const all = rest ? [...shifts, rest] : shifts
  const starts = all.map((s) => s.start).filter((s): s is string => !!s)
  const earliest = starts.length > 1 ? [...starts].sort()[0] : null
  for (const s of all) s.early = !!earliest && s.start === earliest && starts.filter((x) => x === earliest).length === 1
  const byGrade = new Map<string, Shift>()
  graded.forEach((g, i) => g.gradeLevels.forEach((code) => byGrade.set(code, shifts[i]!)))
  return { shifts: all, byGrade, rest }
}

export function buildGradeRows({
  codes,
  nameOf,
  classrooms,
  shifts,
}: {
  codes: readonly string[]
  nameOf: (code: string) => string
  classrooms: Map<string, Classroom[]> | null
  shifts: ReturnType<typeof shiftsByGrade>
}): GradeRow[] {
  return codes.map((code) => {
    const rooms = classrooms ? (classrooms.get(code) ?? []) : null
    return {
      code,
      name: nameOf(code),
      classrooms: rooms,
      students: rooms ? rooms.reduce((n, r) => n + r.students, 0) : null,
      shift: shifts.shifts.length ? (shifts.byGrade.get(code) ?? shifts.rest) : null,
    }
  })
}

/** A classroom without a class teacher, then a grade without a classroom. */
export function checksFor(rows: readonly GradeRow[]): CheckItem[] {
  const noTeacher = rows.flatMap((r) => (r.classrooms ?? []).filter((c) => !c.hasTeacher).map((c) => ({ kind: 'noTeacher' as const, code: r.code, classroom: c })))
  const seen = new Set<string>()
  const unique = noTeacher.filter((c) => !seen.has(c.classroom.sectionId) && seen.add(c.classroom.sectionId))
  const noClassroom = rows.filter((r) => r.classrooms?.length === 0).map((r) => ({ kind: 'noClassroom' as const, code: r.code, gradeName: r.name }))
  return [...unique, ...noClassroom]
}

/** The distinct open classrooms and their students; a classroom of two grades counts once. */
export function totals(rows: readonly GradeRow[]): { classrooms: number; students: number } | null {
  if (rows.some((r) => r.classrooms === null)) return null
  const byId = new Map(rows.flatMap((r) => r.classrooms!).map((c) => [c.sectionId, c.students]))
  return { classrooms: byId.size, students: [...byId.values()].reduce((n, s) => n + s, 0) }
}
