/**
 * Curriculum rules shared by the Courses, Grade levels and Standards tabs:
 * which subject group a course sits in, whether it is compulsory, optional or
 * school-added, the grade bands it covers, and the catalog checks (no subject,
 * grades the school does not run, duplicates, test courses). The grade map's
 * compulsory subjects per band come from the archetype; a school with no
 * archetype rules gets no "missing subject" marks. Pure, so pages and tests
 * share one implementation.
 */
import { isPrePrimary, isPrePrimaryCourse } from './policy'
import { isGradeInList, normalizeCourseName } from '../course-rules'

export interface CurriculumCourse {
  courseId: string
  courseName: string
  courseCode?: string
  academicSubject?: string | null
  subjectArea?: string | null
  courseType?: string | null
  gradeLevels?: readonly string[] | null
  credits?: number | null
  isActive?: boolean
  /** Stored by the server, or derived there for older rows; absent from older responses. */
  requirement?: Requirement
}

export type SubjectGroup =
  | 'mathematics'
  | 'nepali'
  | 'english'
  | 'social_studies'
  | 'science'
  | 'eph'
  | 'hpca'
  | 'local'
  | 'optional'
  | 'pre_primary'
  | 'unclassified'

const GROUP_OF_SUBJECT: Record<string, SubjectGroup> = {
  mathematics: 'mathematics',
  nepali: 'nepali',
  english: 'english',
  social_studies: 'social_studies',
  science: 'science',
  physics: 'science',
  chemistry: 'science',
  biology: 'science',
  environment_population_health: 'eph',
  health_physical_creative_arts: 'hpca',
  local_subject: 'local',
  optional_mathematics: 'optional',
  optional_computer_science: 'optional',
  optional_economics: 'optional',
  accounting: 'optional',
  // Grades 1–3 integrated subject; fills the Our Surroundings column (subjectColumn).
  our_surroundings: 'social_studies',
  early_literacy: 'pre_primary',
  general_knowledge: 'optional',
  moral_education: 'optional',
  computer_science: 'optional',
}

const OPTIONAL_SUBJECTS = new Set(['optional_mathematics', 'optional_computer_science', 'optional_economics', 'accounting'])

/** Subjects a school adds on its own, outside the CDC compulsory and optional lists. */
const SCHOOL_ADDED_SUBJECTS = new Set(['general_knowledge', 'moral_education', 'computer_science'])

export function subjectGroup(course: CurriculumCourse): SubjectGroup {
  if (isPrePrimaryCourse(course.gradeLevels)) return 'pre_primary'
  const subject = course.academicSubject ?? ''
  return GROUP_OF_SUBJECT[subject] ?? 'unclassified'
}

export type Requirement = 'compulsory' | 'optional' | 'school_added'

/**
 * The server's requirement when the response carries one. Otherwise:
 * school-added subjects (General Knowledge, Moral Education, Computer Science)
 * are school-added at every grade; optional
 * subjects are a choice in Grades 9 and up; taught below Grade 9 the school
 * adds them on its own. Elective course types are optional too.
 */
export function requirement(course: CurriculumCourse): Requirement {
  if (course.requirement) return course.requirement
  const subject = course.academicSubject ?? ''
  if (SCHOOL_ADDED_SUBJECTS.has(subject)) return 'school_added'
  const optionalSubject = OPTIONAL_SUBJECTS.has(subject)
  if (optionalSubject) {
    const grades = (course.gradeLevels ?? []).map(gradeNumber).filter((n): n is number => n !== null)
    return grades.length > 0 && grades.every((n) => n < 9) ? 'school_added' : 'optional'
  }
  if (course.courseType === 'elective' || course.courseType === 'enrichment') return 'optional'
  return 'compulsory'
}

/** The whole-number grade a code names (1–12), or null for pre-primary and other codes. */
export function gradeNumber(code: string): number | null {
  const trimmed = code.trim()
  if (!/^\d{1,2}$/.test(trimmed)) return null
  const n = Number(trimmed)
  return n >= 1 && n <= 12 ? n : null
}

export type GradeBand = 'pre' | 'p13' | 'primary' | 'lower' | 'sec' | 'higher'

export const GRADE_BANDS: readonly GradeBand[] = ['pre', 'p13', 'primary', 'lower', 'sec', 'higher']

export function gradeBand(code: string): GradeBand | null {
  if (isPrePrimary(code)) return 'pre'
  const n = gradeNumber(code)
  if (n === null) return null
  if (n <= 3) return 'p13'
  if (n <= 5) return 'primary'
  if (n <= 8) return 'lower'
  if (n <= 10) return 'sec'
  return 'higher'
}

/** Every band a course's grades touch, in band order; a course across bands counts in each. */
export function courseBands(course: CurriculumCourse): GradeBand[] {
  const bands = new Set((course.gradeLevels ?? []).map(gradeBand).filter((b): b is GradeBand => b !== null))
  return GRADE_BANDS.filter((b) => bands.has(b))
}

/**
 * Grade codes on a course the school does not run. A leading zero (06) is not
 * the school's Grade 6: the codes never match, so classrooms and reports miss it.
 */
export function outsideGrades(course: CurriculumCourse, schoolGrades: readonly string[]): string[] {
  const known = new Set(schoolGrades.map((g) => g.trim().toUpperCase()))
  return (course.gradeLevels ?? []).filter((g) => !known.has(g.trim().toUpperCase()))
}

/** Course ids that share a name and at least one grade with another course, the course form's rule. */
export function duplicateIds(courses: readonly CurriculumCourse[]): Set<string> {
  const byName = new Map<string, CurriculumCourse[]>()
  for (const c of courses) {
    const key = normalizeCourseName(c.courseName)
    byName.set(key, [...(byName.get(key) ?? []), c])
  }
  const dup = new Set<string>()
  for (const group of byName.values()) {
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const grades = group[i].gradeLevels ?? []
        if ((group[j].gradeLevels ?? []).some((g) => isGradeInList(g, grades))) {
          dup.add(group[i].courseId)
          dup.add(group[j].courseId)
        }
      }
    }
  }
  return dup
}

const TEST_WORDS = /\b(test|smoke|demo|delete me|dummy)\b/i

export function looksLikeTest(course: CurriculumCourse): boolean {
  return TEST_WORDS.test(course.courseName) || TEST_WORDS.test(course.courseCode ?? '')
}

/** Pre-primary is not credit-bearing; otherwise the course's credit hours, or null when unset. */
export function creditHours(course: CurriculumCourse): number | null {
  if (isPrePrimaryCourse(course.gradeLevels)) return null
  return typeof course.credits === 'number' ? course.credits : null
}

export type CourseCheck = 'no_subject' | 'outside_grades' | 'duplicate' | 'test'

export interface CourseFacts<C extends CurriculumCourse = CurriculumCourse> {
  course: C
  group: SubjectGroup
  requirement: Requirement
  bands: GradeBand[]
  outside: string[]
  checks: CourseCheck[]
  credits: number | null
}

/** Every course with its group, requirement, bands and catalog checks. */
export function courseFacts<C extends CurriculumCourse>(courses: readonly C[], schoolGrades: readonly string[]): CourseFacts<C>[] {
  const dup = duplicateIds(courses)
  return courses.map((course) => {
    const outside = schoolGrades.length > 0 ? outsideGrades(course, schoolGrades) : []
    const checks: CourseCheck[] = []
    if (!course.academicSubject && !isPrePrimaryCourse(course.gradeLevels)) checks.push('no_subject')
    if (outside.length > 0) checks.push('outside_grades')
    if (dup.has(course.courseId)) checks.push('duplicate')
    if (looksLikeTest(course)) checks.push('test')
    return {
      course,
      group: subjectGroup(course),
      requirement: requirement(course),
      bands: courseBands(course),
      outside,
      checks,
      credits: creditHours(course),
    }
  })
}

// ---------------------------------------------------------------------------
// Grade map
// ---------------------------------------------------------------------------

export type SubjectColumn = 'math' | 'nep' | 'eng' | 'sci' | 'surr' | 'soc' | 'hl' | 'loc' | 'opt'

export const SUBJECT_COLUMNS: readonly SubjectColumn[] = ['math', 'nep', 'eng', 'sci', 'surr', 'soc', 'hl', 'loc', 'opt']

/**
 * The grade-map column a course fills for one grade. In Grades 1–3 the
 * integrated Our Surroundings subject takes social studies and EPH courses.
 */
export function subjectColumn(course: CurriculumCourse, grade: string): SubjectColumn | null {
  if (course.academicSubject === 'our_surroundings') return 'surr'
  const group = subjectGroup(course)
  const band = gradeBand(grade)
  switch (group) {
    case 'mathematics':
      return 'math'
    case 'nepali':
      return 'nep'
    case 'english':
      return 'eng'
    case 'science':
      return 'sci'
    case 'social_studies':
      return band === 'p13' ? 'surr' : 'soc'
    case 'eph':
      return band === 'p13' ? 'surr' : 'hl'
    case 'hpca':
      return 'hl'
    case 'local':
      return 'loc'
    case 'optional':
      return 'opt'
    default:
      return null
  }
}

type CoreRules = Record<GradeBand, readonly SubjectColumn[]>

// PABSON schools follow CDC NCF 2076: Grades 1–3 integrated, Grades 11–12 by
// stream with only Nepali and English common to all.
const CORE_BY_ARCHETYPE: Record<string, CoreRules> = {
  PABSON: {
    pre: [],
    p13: ['math', 'nep', 'eng', 'surr', 'loc'],
    primary: ['math', 'nep', 'eng', 'sci', 'soc', 'hl', 'loc'],
    lower: ['math', 'nep', 'eng', 'sci', 'soc', 'hl', 'loc'],
    sec: ['math', 'nep', 'eng', 'sci', 'soc'],
    higher: ['nep', 'eng'],
  },
}

/** Compulsory subjects for a grade under the school's archetype; empty with no rules. */
export function compulsoryColumns(archetype: string | null | undefined, grade: string): readonly SubjectColumn[] {
  const rules = archetype ? CORE_BY_ARCHETYPE[archetype] : undefined
  const band = gradeBand(grade)
  return rules && band ? rules[band] : []
}

export interface GradeRow {
  code: string
  band: GradeBand | null
  students: number
  courses: CurriculumCourse[]
  cells: Record<SubjectColumn, number>
  missing: SubjectColumn[]
  noCourse: boolean
}

/**
 * One row per school grade: courses that teach it, course counts per subject
 * column, and the compulsory subjects with no course. A grade with no
 * students is never marked missing; there is nobody to teach.
 */
export function gradeRows(
  schoolGrades: readonly string[],
  courses: readonly CurriculumCourse[],
  studentsByGrade: Readonly<Record<string, number>>,
  archetype: string | null | undefined,
): GradeRow[] {
  return schoolGrades.map((code) => {
    const key = code.trim().toUpperCase()
    const teaching = courses.filter((c) => (c.gradeLevels ?? []).some((g) => g.trim().toUpperCase() === key))
    const cells = Object.fromEntries(SUBJECT_COLUMNS.map((s) => [s, 0])) as Record<SubjectColumn, number>
    for (const c of teaching) {
      const col = subjectColumn(c, code)
      if (col) cells[col]++
    }
    const students = studentsByGrade[code] ?? studentsByGrade[key] ?? 0
    const missing = students > 0 ? compulsoryColumns(archetype, code).filter((s) => cells[s] === 0) : []
    return { code, band: gradeBand(code), students, courses: teaching, cells, missing, noCourse: students > 0 && teaching.length === 0 }
  })
}

// ---------------------------------------------------------------------------
// Reporting lines
// ---------------------------------------------------------------------------

export type ReportingLine = 'reporting_band' | 'as_ecd' | 'as_ppc' | 'basic' | 'secondary'

const REPORTS_AS: Record<string, ReportingLine> = {
  ECD: 'reporting_band',
  PPC: 'reporting_band',
  PG: 'as_ecd',
  NUR: 'as_ecd',
  LKG: 'as_ppc',
  UKG: 'as_ppc',
  PK: 'as_ppc',
  K: 'as_ppc',
  KG: 'as_ppc',
}

/** How a PABSON grade reports to the reporting body; null for other archetypes. */
export function reportingLine(code: string, archetype: string | null | undefined): ReportingLine | null {
  if (archetype !== 'PABSON') return null
  const key = code.trim().toUpperCase()
  if (REPORTS_AS[key]) return REPORTS_AS[key]
  const n = gradeNumber(key)
  if (n === null) return null
  return n <= 8 ? 'basic' : 'secondary'
}

/** True when the school runs a reporting band beside the everyday codes that report as it. */
export function doubleCountsPrePrimary(schoolGrades: readonly string[], archetype: string | null | undefined): boolean {
  const lines = new Set(schoolGrades.map((g) => reportingLine(g, archetype)))
  return lines.has('reporting_band') && (lines.has('as_ecd') || lines.has('as_ppc'))
}

export type GradeFocus = 'nocourse' | 'gap' | 'empty'

export interface GradeMapSummary {
  withStudents: number
  total: number
  students: number
  withCourse: number
  /** Grades 1–12 with students that have every compulsory subject, and how many such grades there are; null with no rules. */
  coreCovered: { full: number; of: number } | null
  /** The compulsory subject missing in the most grades, and in how many. */
  mostMissing: { column: SubjectColumn; grades: number } | null
  focus: Record<GradeFocus, number>
}

export function gradeMapSummary(rows: readonly GradeRow[], archetype: string | null | undefined): GradeMapSummary {
  const withRules = rows.filter((r) => r.students > 0 && r.band !== 'pre' && r.band !== null && compulsoryColumns(archetype, r.code).length > 0)
  const misses = new Map<SubjectColumn, number>()
  for (const r of rows) for (const m of r.missing) misses.set(m, (misses.get(m) ?? 0) + 1)
  const top = [...misses.entries()].sort((a, b) => b[1] - a[1] || SUBJECT_COLUMNS.indexOf(a[0]) - SUBJECT_COLUMNS.indexOf(b[0]))[0]
  return {
    withStudents: rows.filter((r) => r.students > 0).length,
    total: rows.length,
    students: rows.reduce((n, r) => n + r.students, 0),
    withCourse: rows.filter((r) => r.courses.length > 0).length,
    coreCovered: withRules.length ? { full: withRules.filter((r) => r.missing.length === 0).length, of: withRules.length } : null,
    mostMissing: top ? { column: top[0], grades: top[1] } : null,
    focus: {
      nocourse: rows.filter((r) => r.noCourse).length,
      gap: rows.filter((r) => r.missing.length > 0 && !r.noCourse).length,
      empty: rows.filter((r) => r.students === 0).length,
    },
  }
}

export function matchesGradeFocus(row: GradeRow, focus: GradeFocus | null | undefined): boolean {
  if (focus === 'nocourse') return row.noCourse
  if (focus === 'gap') return row.missing.length > 0 && !row.noCourse
  if (focus === 'empty') return row.students === 0
  return true
}
