/**
 * Course rules the pages need in the browser, at once: credit types per course
 * type (to offer only the ones that fit), grade matching, and a suggested
 * course code. The course rules themselves come from the server
 * (POST /courses/validate).
 *
 * Mirrors the shared contract in `@aibrains/shared-types` course-rules, which
 * is not published yet; once 0.106.0 is, import from there and delete the
 * copies marked MIRROR.
 */
import { resolveDescriptorEntry } from '@aibrains/shared-types'
import type { CourseAcademicSubject } from '../schemas/course.form'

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

const GRADE_ORDER = ['ECD', 'PPC', 'PK', 'K', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12']
const byGradeOrder = (a: string, b: string) =>
  (GRADE_ORDER.indexOf(a) + 1 || 99) - (GRADE_ORDER.indexOf(b) + 1 || 99)

// MIRROR: suggestCourseCode (the catalog's NCF-<SUBJ>-G<band> form)
const SUBJECT_MNEMONIC: Record<CourseAcademicSubject, string> = {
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
  general_knowledge: 'GK',
  moral_education: 'MORAL',
  computer_science: 'COMP',
  early_literacy: 'LIT',
  our_surroundings: 'SUR',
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
  academicSubject?: CourseAcademicSubject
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

export function normalizeCourseName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase()
}
