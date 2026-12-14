/**
 * Grades and classes, worked out from the reads: each grade's classrooms
 * (a classroom belongs to one grade of its course), students, shift and
 * what to check. Pure, so the figures are tested from fixtures.
 */
import { GRADE_LEVEL_OPTIONS } from '@aibrains/shared-types'
import { sectionGrade } from '@edforge/types'
import type { GradeShift, ShiftsByGrade } from '@/lib/scheduling/shifts'
import type { CourseGrades } from '@/lib/school/course-grades'

export type { CourseGrades } from '@/lib/school/course-grades'

export interface SummaryClassroom {
  sectionId: string
  sectionName?: string
  sectionNumber?: string
  courseId?: string
  primaryTeacherId?: string
  primaryTeacherName?: string
  studentCount: number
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

export type Shift = GradeShift

/**
 * One class of a grade (A, B, C), however many subject classrooms it has
 * (#1069). Its size is the count most of its subject classrooms share (ties
 * go to the larger): one subject classroom holding extra students, such as a
 * student placed in two classes, does not make the whole class look bigger.
 */
export interface ClassGroup {
  key: string
  short: string
  students: number
  /** Every subject classroom of the class has a class teacher. */
  hasTeacher: boolean
  sectionIds: string[]
  /** Its subject classrooms do not all have the same students count. */
  uneven: boolean
}

/** The count most often seen, the larger on a tie. */
function usualCount(counts: readonly number[]): number {
  const seen = new Map<number, number>()
  for (const c of counts) seen.set(c, (seen.get(c) ?? 0) + 1)
  return [...seen.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 0
}

export interface GradeRow {
  code: string
  name: string
  /** Null when the classrooms could not be read (no current year). */
  classrooms: Classroom[] | null
  /** The grade's classes, one per group of subject classrooms. */
  groups: ClassGroup[] | null
  /** Students enrolled in the grade, each counted once. */
  students: number | null
  shift: Shift | null
}

/** A grade's subject classrooms gathered into its classes, in the order they first appear. */
export function classGroups(classrooms: readonly Classroom[]): ClassGroup[] {
  const byKey = new Map<string, { group: ClassGroup; counts: number[] }>()
  for (const c of classrooms) {
    const key = c.short.replace(/['"‘’“”]/g, '').trim().toUpperCase() || c.sectionId
    const entry = byKey.get(key)
    if (!entry) {
      byKey.set(key, { group: { key, short: c.short.replace(/['"‘’“”]/g, '').trim() || c.short, students: 0, hasTeacher: c.hasTeacher, sectionIds: [c.sectionId], uneven: false }, counts: [c.students] })
      continue
    }
    entry.group.hasTeacher &&= c.hasTeacher
    entry.group.sectionIds.push(c.sectionId)
    entry.counts.push(c.students)
  }
  return [...byKey.values()].map(({ group, counts }) => ({ ...group, students: usualCount(counts), uneven: new Set(counts).size > 1 }))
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

/** Each grade's open classrooms, in the order the server lists them; a classroom sits under one grade only. */
export function classroomsByGrade(
  items: readonly SummaryClassroom[],
  courses: readonly CourseGrades[],
  labelOf?: (code: string) => string | undefined,
): Map<string, Classroom[]> {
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
    const code = sectionGrade(item.sectionName ?? item.sectionNumber, grades, labelOf)
    if (code) byGrade.set(code, [...(byGrade.get(code) ?? []), classroom])
  }
  return byGrade
}

/**
 * Each grade's row. Students come from the year's enrolments by grade (the
 * Students page's count); without them, the sum of the grade's class rosters,
 * never of its subject classrooms, which counts a student once per subject (#1069).
 */
export function buildGradeRows({
  codes,
  nameOf,
  classrooms,
  shifts,
  enrolled = null,
}: {
  codes: readonly string[]
  nameOf: (code: string) => string
  classrooms: Map<string, Classroom[]> | null
  shifts: ShiftsByGrade
  enrolled?: Record<string, number> | null
}): GradeRow[] {
  return codes.map((code) => {
    const rooms = classrooms ? (classrooms.get(code) ?? []) : null
    const groups = rooms ? classGroups(rooms) : null
    return {
      code,
      name: nameOf(code),
      classrooms: rooms,
      groups,
      students: groups ? (enrolled?.[code] ?? groups.reduce((n, g) => n + g.students, 0)) : null,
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

/**
 * The school's classes (A, B, C of each grade) and students. Students are the
 * year's enrolled total when known, else the grades' rosters added once (#1069).
 */
export function totals(rows: readonly GradeRow[], enrolledTotal: number | null = null): { classrooms: number; students: number } | null {
  if (rows.some((r) => r.groups === null)) return null
  return {
    classrooms: rows.reduce((n, r) => n + r.groups!.length, 0),
    students: enrolledTotal ?? rows.reduce((n, r) => n + (r.students ?? 0), 0),
  }
}
