/**
 * Curriculum (AC-14, sheet S-4): what each grade studies and who teaches it.
 * Pure, so each rule is unit-tested.
 *
 * - A course sits under every grade it serves; its teacher there is the
 *   teacher of record of the year's sections of that course in that grade.
 * - A grade is "used by" its classes: the section letters of the year's
 *   sections in it ("7 A and 7 B"), or the grade alone when it has one.
 * - Inactive courses sit together at the end.
 */
import { gradeBand, type GradeBand } from '../../../lib/school/curriculum'
import { sectionLetter } from '../../../lib/grade-sections'
import { canonicalGrade, gradeRank } from '../classes/classes-model'

export interface CurriculumCourseIn {
  courseId: string
  courseName: string
  courseCode?: string | null
  gradeLevels?: readonly string[] | null
  periodsPerWeek?: number | null
  isActive?: boolean
  curriculumRef?: string | null
}

export interface CurriculumSectionIn {
  courseId?: string | null
  courseName?: string | null
  gradeLevel?: string | null
  sectionNumber?: string | null
  primaryTeacherId?: string | null
  primaryTeacherName?: string | null
}

interface CourseTeacher {
  id: string | null
  name: string
}

export interface CourseRow {
  key: string
  courseId: string
  name: string
  code: string
  periods: number | null
  /** Every grade the course serves. */
  grades: readonly string[]
  teachers: CourseTeacher[]
}

export interface GradeGroup {
  /** The school's grade code; '' for courses that name no grade. */
  grade: string
  band: GradeBand | null
  /** The grade's section letters this year; [''] when it is one class without a letter. */
  letters: string[]
  rows: CourseRow[]
}

interface CurriculumFacts {
  courses: number
  grades: number
  withoutTeacher: number
  /** The framework every active course follows, when they name one and agree. */
  curriculumRef: string | null
}

export interface Curriculum {
  groups: GradeGroup[]
  inactive: CourseRow[]
  facts: CurriculumFacts
  bands: GradeBand[]
}

const sameGrade = (a: string | null | undefined, b: string) => !!a && canonicalGrade(a) === canonicalGrade(b)

function teachersOf(sections: readonly CurriculumSectionIn[]): CourseTeacher[] {
  const seen = new Map<string, CourseTeacher>()
  for (const s of sections) {
    const name = s.primaryTeacherName?.trim()
    if (!name) continue
    const key = s.primaryTeacherId || name
    if (!seen.has(key)) seen.set(key, { id: s.primaryTeacherId || null, name })
  }
  return [...seen.values()]
}

function row(course: CurriculumCourseIn, grade: string, sections: readonly CurriculumSectionIn[]): CourseRow {
  return {
    key: `${course.courseId}:${grade}`,
    courseId: course.courseId,
    name: course.courseName,
    code: course.courseCode ?? '',
    periods: course.periodsPerWeek ?? null,
    grades: course.gradeLevels ?? [],
    teachers: teachersOf(sections),
  }
}

export function buildCurriculum(courses: readonly CurriculumCourseIn[], sections: readonly CurriculumSectionIn[]): Curriculum {
  const byCourse = new Map<string, CurriculumSectionIn[]>()
  const gradeOfCourse = new Map(courses.map((c) => [c.courseId, c.gradeLevels ?? []]))
  for (const s of sections) {
    if (!s.courseId) continue
    const list = byCourse.get(s.courseId) ?? []
    list.push(s)
    byCourse.set(s.courseId, list)
  }

  const groups = new Map<string, GradeGroup>()
  const group = (grade: string) => {
    let g = groups.get(grade)
    if (!g) {
      g = { grade, band: grade ? gradeBand(grade) : null, letters: [], rows: [] }
      groups.set(grade, g)
    }
    return g
  }
  const active = courses.filter((c) => c.isActive !== false)
  for (const c of active) {
    const own = byCourse.get(c.courseId) ?? []
    const grades = [...new Set(c.gradeLevels ?? [])]
    if (grades.length === 0) group('').rows.push(row(c, '', own))
    for (const g of grades) group(g).rows.push(row(c, g, grades.length === 1 ? own : own.filter((s) => !s.gradeLevel || sameGrade(s.gradeLevel, g))))
  }

  for (const g of groups.values()) {
    if (!g.grade) continue
    const letters = new Set<string>()
    let any = false
    for (const s of sections) {
      const grades = s.gradeLevel ? [s.gradeLevel] : s.courseId ? gradeOfCourse.get(s.courseId) ?? [] : []
      if (grades.length !== 1 || !sameGrade(grades[0], g.grade)) continue
      any = true
      const letter = sectionLetter(s.sectionNumber ?? '', g.grade, s.courseName ?? '')
      if (letter) letters.add(letter)
    }
    g.letters = letters.size > 0 ? [...letters].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) : any ? [''] : []
  }

  const ordered = [...groups.values()].sort(
    (a, b) => (a.grade ? 0 : 1) - (b.grade ? 0 : 1) || gradeRank(a.grade) - gradeRank(b.grade) || a.grade.localeCompare(b.grade, undefined, { numeric: true }),
  )
  const inactive = courses.filter((c) => c.isActive === false).map((c) => row(c, '', byCourse.get(c.courseId) ?? []))
  const refs = new Set(active.map((c) => c.curriculumRef).filter((r): r is string => !!r))
  const lacking = new Set(ordered.flatMap((g) => g.rows.filter((r) => r.teachers.length === 0).map((r) => r.courseId)))

  return {
    groups: ordered,
    inactive,
    facts: {
      courses: active.length,
      grades: ordered.filter((g) => g.grade).length,
      withoutTeacher: lacking.size,
      curriculumRef: refs.size === 1 ? [...refs][0]! : null,
    },
    bands: [...new Set(ordered.map((g) => g.band).filter((b): b is GradeBand => !!b))],
  }
}

export interface CurriculumFilter {
  query?: string
  band?: GradeBand | null
}

const matches = (r: CourseRow, q: string) => !q || r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)

/** The groups and inactive rows a search and a band leave, empty groups dropped. */
export function filterCurriculum(c: Curriculum, f: CurriculumFilter): Pick<Curriculum, 'groups' | 'inactive'> {
  const q = (f.query ?? '').trim().toLowerCase()
  const groups = c.groups
    .filter((g) => !f.band || g.band === f.band)
    .map((g) => ({ ...g, rows: g.rows.filter((r) => matches(r, q)) }))
    .filter((g) => g.rows.length > 0)
  const inactive = c.inactive.filter((r) => matches(r, q) && (!f.band || r.grades.some((g) => gradeBand(g) === f.band)))
  return { groups, inactive }
}
