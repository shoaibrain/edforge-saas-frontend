/**
 * Course rules the course pages can check in the browser today.
 *
 * Mirrors the shared contract in `@aibrains/shared-types` course-rules
 * (edforge#1164), which is not published yet; once it is, import from there
 * and delete the copies marked MIRROR. Rules that need the server (sections
 * by grade, the authoritative code check, cycles) wait on the backend; see
 * `backend-pending.ts`.
 */
import {
  PABSON_COURSE_CATALOG,
  resolveDescriptorEntry,
  type AcademicSubjectDescriptor,
} from '@aibrains/shared-types'

type CourseType =
  | 'required'
  | 'elective'
  | 'enrichment'
  | 'remedial'
  | 'honors'
  | 'ap'
  | 'ib'
  | 'dual_enrollment'
  | 'vocational'
type CreditType = 'academic' | 'elective' | 'honors' | 'ap' | 'ib' | 'dual_enrollment'
type CurriculumRef = 'CDC_NCF_2076' | 'CAMBRIDGE_IGCSE' | 'IB_MYP' | 'TEKS' | 'CCSS'

// MIRROR: allowedCreditTypes / defaultCreditType
const ALLOWED_CREDIT_TYPES: Record<CourseType, readonly CreditType[]> = {
  honors: ['honors', 'academic'],
  ap: ['ap'],
  ib: ['ib'],
  dual_enrollment: ['dual_enrollment'],
  elective: ['elective', 'academic'],
  required: ['academic', 'elective'],
  enrichment: ['academic', 'elective'],
  remedial: ['academic', 'elective'],
  vocational: ['academic', 'elective'],
}

export function allowedCreditTypes(courseType: CourseType): readonly CreditType[] {
  return ALLOWED_CREDIT_TYPES[courseType]
}

export function defaultCreditType(courseType: CourseType): CreditType {
  return ALLOWED_CREDIT_TYPES[courseType][0]
}

// MIRROR: grade matching
const MULTI_GRADE_BANDS = new Set(['ECD', 'PPC'])

function canonicalGrade(label: string): string | null {
  // Older courses store zero-padded grades ("06"); read them as the grade they name.
  const trimmed = label.trim()
  const unpadded = /^0+\d+$/.test(trimmed) ? String(Number(trimmed)) : trimmed
  return resolveDescriptorEntry('GradeLevelDescriptor', unpadded)?.codeShort ?? null
}

export function isSameGrade(a: string, b: string): boolean {
  if (a.trim().toLowerCase() === b.trim().toLowerCase()) return true
  const canonicalA = canonicalGrade(a)
  if (canonicalA === null || MULTI_GRADE_BANDS.has(canonicalA)) return false
  return canonicalA === canonicalGrade(b)
}

export function isGradeInList(grade: string, grades: readonly string[]): boolean {
  return grades.some((g) => isSameGrade(grade, g))
}

// MIRROR: subjectGradeBand / gradesOutsideBand
const GRADE_ORDER = ['ECD', 'PPC', 'PK', 'K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']
const byGradeOrder = (a: string, b: string) =>
  (GRADE_ORDER.indexOf(a) + 1 || 99) - (GRADE_ORDER.indexOf(b) + 1 || 99)

const NEB_SECONDARY_BAND: Partial<Record<AcademicSubjectDescriptor, readonly string[]>> = {
  physics: ['11', '12'],
  chemistry: ['11', '12'],
  biology: ['11', '12'],
  accounting: ['11', '12'],
  optional_economics: ['11', '12'],
}

export function subjectGradeBand(
  academicSubject: AcademicSubjectDescriptor,
  archetype: string | undefined,
): string[] | null {
  if (archetype !== 'PABSON') return null
  const grades = new Set<string>(NEB_SECONDARY_BAND[academicSubject] ?? [])
  for (const template of PABSON_COURSE_CATALOG) {
    if (template.academicSubject === academicSubject) template.gradeLevels.forEach((g) => grades.add(g))
  }
  return grades.size > 0 ? [...grades].sort(byGradeOrder) : null
}

export function gradesOutsideBand(gradeLevels: readonly string[], band: readonly string[]): string[] {
  const inBand = new Set(band)
  return gradeLevels.filter((label) => {
    const canonical = canonicalGrade(label)
    return canonical !== null && !inBand.has(canonical)
  })
}

// MIRROR: suggestCourseCode (the catalog's NCF-<SUBJ>-G<band> form)
const SUBJECT_MNEMONIC: Record<AcademicSubjectDescriptor, string> = {
  mathematics: 'MATH',
  science: 'SCI',
  english: 'ENG',
  nepali: 'NEP',
  social_studies: 'SOC',
  environment_population_health: 'EPH',
  health_physical_creative_arts: 'HPE',
  local_subject: 'LOC',
  optional_mathematics: 'OPMATH',
  optional_computer_science: 'OCS',
  optional_economics: 'OPECO',
  accounting: 'ACC',
  physics: 'PHY',
  chemistry: 'CHEM',
  biology: 'BIO',
}

const CURRICULUM_PREFIX: Record<CurriculumRef, string> = {
  CDC_NCF_2076: 'NCF',
  CAMBRIDGE_IGCSE: 'IGCSE',
  IB_MYP: 'MYP',
  TEKS: 'TEKS',
  CCSS: 'CCSS',
}

export const COURSE_CODE_MAX = 20

export function suggestCourseCode(input: {
  academicSubject?: AcademicSubjectDescriptor
  gradeLevels?: readonly string[]
  curriculumRef?: CurriculumRef
}): string {
  if (!input.academicSubject) return ''
  const subject = SUBJECT_MNEMONIC[input.academicSubject]
  const tokens = [
    ...new Set(
      (input.gradeLevels ?? [])
        .map((g) => canonicalGrade(g) ?? g.replace(/[^A-Za-z0-9]/g, '').toUpperCase())
        .filter((t) => t.length > 0),
    ),
  ].sort(byGradeOrder)
  const grades = tokens.length === 0 ? '' : `G${tokens[0] === tokens[tokens.length - 1] ? tokens[0] : `${tokens[0]}${tokens[tokens.length - 1]}`}`
  const prefix = input.curriculumRef ? CURRICULUM_PREFIX[input.curriculumRef] : undefined
  const join = (parts: Array<string | undefined>) => parts.filter(Boolean).join('-')
  const full = join([prefix, subject, grades])
  if (full.length <= COURSE_CODE_MAX) return full
  const withoutPrefix = join([subject, grades])
  return withoutPrefix.length <= COURSE_CODE_MAX ? withoutPrefix : withoutPrefix.slice(0, COURSE_CODE_MAX).replace(/-+$/, '')
}

/** The first of CODE-2 … CODE-99 not in use (case-insensitive), kept within 20 characters. */
export function freeCourseCode(code: string, taken: Iterable<string>): string {
  if (!code) return code
  const used = new Set([...taken].map((c) => c.trim().toUpperCase()))
  if (!used.has(code.toUpperCase())) return code
  for (let n = 2; n < 100; n++) {
    const suffix = `-${n}`
    const candidate = `${code.slice(0, COURSE_CODE_MAX - suffix.length).replace(/-+$/, '')}${suffix}`
    if (!used.has(candidate.toUpperCase())) return candidate
  }
  return code
}

// MIRROR: possible duplicate (rule 6)
export function normalizeCourseName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}

export interface CourseLike {
  courseId: string
  courseCode: string
  courseName: string
  gradeLevels: string[]
  isActive?: boolean
}

export function findPossibleDuplicates(
  courseName: string,
  gradeLevels: readonly string[],
  courses: readonly CourseLike[],
  selfId?: string,
): CourseLike[] {
  const target = normalizeCourseName(courseName)
  if (!target || gradeLevels.length === 0) return []
  return courses.filter(
    (c) =>
      c.isActive !== false &&
      c.courseId !== selfId &&
      normalizeCourseName(c.courseName) === target &&
      (c.gradeLevels ?? []).some((g) => isGradeInList(g, gradeLevels)),
  )
}
