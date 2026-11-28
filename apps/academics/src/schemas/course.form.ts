/**
 * Course Form Schema
 *
 * Frontend validation schemas for course creation/editing.
 * Derived from CreateCourseDto with user-friendly error messages.
 */

import { z } from 'zod'
import {
  ACADEMIC_SUBJECT_DESCRIPTORS,
  GRADE_LEVEL_OPTIONS,
  type AcademicSubjectDescriptor,
  type CourseSubjectArea,
} from '@aibrains/shared-types'
import { i18n } from '@edforge/i18n'

// ============================================================================
// OPTION CONSTANTS
// ============================================================================

// `subjectArea` is the Ed-Fi Core rollup. It is no longer operator-entered —
// the form derives it from the granular `academicSubject` (the Edge field)
// before submit (see deriveSubjectAreaFromAcademicSubject). These constants stay
// because read surfaces (the course detail page) still
// render the stored rollup + colours.
export const SUBJECT_AREA_OPTIONS = [
  { value: 'mathematics', label: 'Mathematics' },
  { value: 'english_language_arts', label: 'English Language Arts' },
  { value: 'science', label: 'Science' },
  { value: 'social_studies', label: 'Social Studies' },
  { value: 'world_languages', label: 'World Languages' },
  { value: 'arts', label: 'Arts' },
  { value: 'physical_education', label: 'Physical Education' },
  { value: 'technology', label: 'Technology' },
  { value: 'business', label: 'Business' },
  { value: 'vocational', label: 'Vocational' },
  { value: 'other', label: 'Other' },
] as const

// Subject values HQ approved for the pilot catalog: school-added subjects
// (general_knowledge, moral_education, computer_science), the pre-primary
// early_literacy and the Grades 1–3 our_surroundings. The backend adds them to
// `academicSubjectSchema` in @aibrains/shared-types; until the frontend pins
// that version they are added here. Once it is pinned, delete this tuple and
// use `AcademicSubjectDescriptor` / `ACADEMIC_SUBJECT_DESCRIPTORS` directly —
// the Set below already drops the duplicates, so nothing breaks in between.
export const PILOT_ACADEMIC_SUBJECTS = [
  'general_knowledge',
  'moral_education',
  'computer_science',
  'early_literacy',
  'our_surroundings',
] as const

/** Every subject the course form offers: the package enum plus the pilot values. */
export type CourseAcademicSubject = AcademicSubjectDescriptor | (typeof PILOT_ACADEMIC_SUBJECTS)[number]

export const COURSE_ACADEMIC_SUBJECTS: readonly [CourseAcademicSubject, ...CourseAcademicSubject[]] = [
  ...new Set<CourseAcademicSubject>([...ACADEMIC_SUBJECT_DESCRIPTORS, ...PILOT_ACADEMIC_SUBJECTS]),
] as [CourseAcademicSubject, ...CourseAcademicSubject[]]

// Granular curriculum subject (the Edge field). Operator-facing single source
// of subject identity; the coarse `subjectArea` rollup is derived from this
// server-side. `Record<CourseAcademicSubject, string>` is a compile-time
// drift guard — adding a descriptor in shared-types without a label fails tsc.
// English fallbacks; subjects with an `academics:academicSubjects.<value>`
// key are shown in the person's language (see getAcademicSubjectLabel).
const ACADEMIC_SUBJECT_LABELS: Record<CourseAcademicSubject, string> = {
  mathematics: 'Mathematics',
  science: 'Science',
  english: 'English',
  nepali: 'Nepali',
  social_studies: 'Social Studies',
  environment_population_health: 'Environment, Population & Health (EPH)',
  health_physical_creative_arts: 'Health, Physical & Creative Arts',
  local_subject: 'Local Subject',
  optional_mathematics: 'Optional Mathematics',
  optional_computer_science: 'Computer Science (Optional)',
  optional_economics: 'Economics (Optional)',
  accounting: 'Accounting',
  physics: 'Physics',
  chemistry: 'Chemistry',
  biology: 'Biology',
  general_knowledge: 'General Knowledge',
  moral_education: 'Moral Education',
  computer_science: 'Computer Science',
  early_literacy: 'Rhymes & Reading',
  our_surroundings: 'Our Surroundings (Hamro Serofero)',
}

const TRANSLATED_SUBJECTS: ReadonlySet<string> = new Set<string>(PILOT_ACADEMIC_SUBJECTS)

function academicSubjectLabel(value: CourseAcademicSubject): string {
  const fallback = ACADEMIC_SUBJECT_LABELS[value]
  if (!TRANSLATED_SUBJECTS.has(value)) return fallback
  return String(i18n.t(`academics:academicSubjects.${value}`, { defaultValue: fallback }))
}

export const ACADEMIC_SUBJECT_OPTIONS = COURSE_ACADEMIC_SUBJECTS.map((value) => ({
  value,
  get label() {
    return academicSubjectLabel(value)
  },
}))

// Granular Edge → coarse Ed-Fi Core rollup. MIRROR of the canonical map in
// server/application/microservices/academics/src/courses/subject-area-mapper.ts
// — the create contract requires `subjectArea`, the service stores it verbatim,
// so the form derives it here from the operator's single `academicSubject` pick.
// `Record<AcademicSubjectDescriptor, …>` makes a missing key a tsc error.
// Proper fix (fast-follow): lift this map into @aibrains/shared-types so both
// sides import one source instead of mirroring.
const ACADEMIC_SUBJECT_TO_SUBJECT_AREA: Record<CourseAcademicSubject, CourseSubjectArea> = {
  mathematics: 'mathematics',
  science: 'science',
  english: 'english_language_arts',
  nepali: 'world_languages',
  social_studies: 'social_studies',
  environment_population_health: 'physical_education',
  health_physical_creative_arts: 'physical_education',
  local_subject: 'other',
  optional_mathematics: 'mathematics',
  optional_computer_science: 'technology',
  optional_economics: 'business',
  accounting: 'business',
  physics: 'science',
  chemistry: 'science',
  biology: 'science',
  general_knowledge: 'other',
  moral_education: 'other',
  computer_science: 'technology',
  early_literacy: 'english_language_arts',
  our_surroundings: 'social_studies',
}

export function deriveSubjectAreaFromAcademicSubject(
  descriptor: CourseAcademicSubject,
): CourseSubjectArea {
  return ACADEMIC_SUBJECT_TO_SUBJECT_AREA[descriptor]
}

// ============================================================================
// GRADE ORDER
// ============================================================================

function gradeOrderIndex(code: string): number {
  const i = GRADE_LEVEL_OPTIONS.findIndex((o) => o.value === code)
  return i === -1 ? Number.MAX_SAFE_INTEGER : i
}

/**
 * Sort grade codes into canonical catalog order (PG → NUR → … → 10), deduped.
 * Unknown codes sink to the end. Shared by the code generator (Part 1) and the
 * table/detail grade chips (Part 4). Do NOT use gradeSort from
 * packages/types/src/academics-utils.ts — it only knows PK/K/1-12.
 */
export function sortGradeCodes(codes: string[]): string[] {
  return [...new Set(codes)].sort((a, b) => gradeOrderIndex(a) - gradeOrderIndex(b))
}

export const COURSE_TYPE_OPTIONS = [
  { value: 'required', label: 'Required' },
  { value: 'elective', label: 'Elective' },
  { value: 'enrichment', label: 'Enrichment' },
  { value: 'remedial', label: 'Remedial' },
  { value: 'honors', label: 'Honors' },
  { value: 'ap', label: 'AP' },
  { value: 'ib', label: 'IB' },
  { value: 'dual_enrollment', label: 'Dual Enrollment' },
  { value: 'vocational', label: 'Vocational' },
] as const

export const CURRICULUM_OPTIONS = [
  { value: 'CDC_NCF_2076', label: 'CDC National Curriculum Framework 2076' },
  { value: 'CAMBRIDGE_IGCSE', label: 'Cambridge IGCSE' },
  { value: 'IB_MYP', label: 'IB Middle Years Programme' },
  { value: 'TEKS', label: 'TEKS' },
  { value: 'CCSS', label: 'Common Core (CCSS)' },
] as const

export const CREDIT_TYPE_OPTIONS = [
  { value: 'academic', label: 'Academic' },
  { value: 'elective', label: 'Elective' },
  { value: 'honors', label: 'Honors' },
  { value: 'ap', label: 'AP' },
  { value: 'ib', label: 'IB' },
  { value: 'dual_enrollment', label: 'Dual Enrollment' },
] as const

export const DURATION_OPTIONS = [
  { value: 'semester', label: 'Semester' },
  { value: 'year', label: 'Full Year' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'trimester', label: 'Trimester' },
] as const

// Re-exported from shared-types (canonical source of truth)
export { GRADE_LEVEL_OPTIONS }

export const MATERIAL_TYPE_OPTIONS = [
  { value: 'textbook', label: 'Textbook' },
  { value: 'workbook', label: 'Workbook' },
  { value: 'digital', label: 'Digital Resource' },
  { value: 'other', label: 'Other' },
] as const

// ============================================================================
// SUBJECT AREA COLOR MAP
// ============================================================================

export const SUBJECT_AREA_COLORS: Record<string, { bg: string; text: string }> = {
  mathematics: { bg: 'bg-[rgb(var(--state-info-bg)/0.18)]', text: 'text-[rgb(var(--state-info-fg))]' },
  english_language_arts: { bg: 'bg-[rgb(var(--state-info-bg)/0.18)]', text: 'text-[rgb(var(--state-info-fg))]' },
  science: { bg: 'bg-[rgb(var(--state-success-bg)/0.18)]', text: 'text-[rgb(var(--state-success-fg))]' },
  social_studies: { bg: 'bg-amber-50', text: 'text-amber-700' },
  world_languages: { bg: 'bg-[rgb(var(--state-danger-bg)/0.18)]', text: 'text-[rgb(var(--state-danger-fg))]' },
  arts: { bg: 'bg-[rgb(var(--state-danger-bg)/0.18)]', text: 'text-[rgb(var(--state-danger-fg))]' },
  physical_education: { bg: 'bg-[rgb(var(--state-warning-bg)/0.18)]', text: 'text-[rgb(var(--state-warning-fg))]' },
  technology: { bg: 'bg-[rgb(var(--state-info-bg)/0.18)]', text: 'text-[rgb(var(--state-info-fg))]' },
  business: { bg: 'bg-[rgb(var(--background-tertiary))]', text: 'text-[rgb(var(--text-secondary))]' },
  vocational: { bg: 'bg-[rgb(var(--state-info-bg)/0.18)]', text: 'text-[rgb(var(--state-info-fg))]' },
  other: { bg: 'bg-[rgb(var(--background-tertiary))]', text: 'text-[rgb(var(--text-secondary))]' },
}

export const COURSE_TYPE_COLORS: Record<string, { bg: string; text: string }> = {
  required: { bg: 'bg-[rgb(var(--state-info-bg)/0.18)]', text: 'text-[rgb(var(--state-info-fg))]' },
  elective: { bg: 'bg-[rgb(var(--state-success-bg)/0.18)]', text: 'text-[rgb(var(--state-success-fg))]' },
  enrichment: { bg: 'bg-violet-50', text: 'text-violet-700' },
  remedial: { bg: 'bg-[rgb(var(--state-warning-bg)/0.18)]', text: 'text-[rgb(var(--state-warning-fg))]' },
  honors: { bg: 'bg-sky-50', text: 'text-sky-700' },
  ap: { bg: 'bg-[rgb(var(--state-info-bg)/0.18)]', text: 'text-[rgb(var(--state-info-fg))]' },
  ib: { bg: 'bg-[rgb(var(--state-info-bg)/0.18)]', text: 'text-[rgb(var(--state-info-fg))]' },
  dual_enrollment: { bg: 'bg-fuchsia-50', text: 'text-fuchsia-700' },
  vocational: { bg: 'bg-[rgb(var(--state-info-bg)/0.18)]', text: 'text-[rgb(var(--state-info-fg))]' },
}

// ============================================================================
// FORM SCHEMA
// ============================================================================

export const courseFormSchema = z.object({
  // Identity
  courseCode: z
    .string({ required_error: 'Course code is required' })
    .min(2, 'Course code must be at least 2 characters')
    .max(20, 'Course code must not exceed 20 characters')
    .regex(
      /^[A-Z0-9_-]+$/i,
      'Only letters, numbers, hyphens, and underscores allowed'
    ),
  courseName: z
    .string({ required_error: 'Course name is required' })
    .min(2, 'Course name must be at least 2 characters')
    .max(200, 'Course name must not exceed 200 characters'),

  // Classification — operator picks the granular Edge subject; the form derives
  // the required Ed-Fi `subjectArea` rollup from it before submit (the create
  // contract still requires subjectArea and the service stores it verbatim).
  academicSubject: z.enum(
    COURSE_ACADEMIC_SUBJECTS,
    { required_error: 'Academic subject is required' }
  ),
  courseType: z.enum(
    ['required', 'elective', 'enrichment', 'remedial', 'honors', 'ap', 'ib', 'dual_enrollment', 'vocational'],
    { required_error: 'Course type is required' }
  ),
  creditType: z
    .enum(['academic', 'elective', 'honors', 'ap', 'ib', 'dual_enrollment'])
    .optional(),
  credits: z.coerce
    .number({ required_error: 'Credits are required' })
    .min(0, 'Credits must be at least 0')
    .max(12, 'Credits cannot exceed 12'),
  typicalDuration: z.enum(['semester', 'year', 'quarter', 'trimester'], {
    required_error: 'Duration is required',
  }),

  // Grade Levels
  gradeLevels: z
    .array(z.string())
    .min(1, 'At least one grade level is required')
    .max(15),

  // Description
  description: z.string().max(2000, 'Description must not exceed 2000 characters').optional().or(z.literal('')),
  objectives: z.array(z.string().max(500)).max(20).optional(),

  // Curriculum and the CDC/NEB code (optional; the curriculum defaults from the archetype)
  curriculumRef: z.enum(['CDC_NCF_2076', 'CAMBRIDGE_IGCSE', 'IB_MYP', 'TEKS', 'CCSS']).optional(),
  stateSubjectCode: z.string().max(20, 'Use at most 20 characters').optional().or(z.literal('')),

  // Materials
  textbooks: z
    .array(
      z.object({
        type: z.enum(['textbook', 'workbook', 'digital', 'other']),
        title: z.string().min(1, 'Give the material a title').max(255),
        author: z.string().max(255).optional(),
        isbn: z.string().max(17, 'An ISBN has at most 17 characters').optional(),
        isRequired: z.boolean().default(true),
      }),
    )
    .max(20)
    .optional(),

  // Scheduling
  periodsPerWeek: z
    .union([z.literal(''), z.coerce.number().int().min(1, 'Must be at least 1').max(20, 'Cannot exceed 20')])
    .optional()
    .transform((val) => (val === '' || val === undefined ? undefined : val)),
})

export type CourseFormData = z.infer<typeof courseFormSchema>

// ============================================================================
// DEFAULTS
// ============================================================================

export const defaultCourseFormData: Partial<CourseFormData> = {
  courseCode: '',
  courseName: '',
  academicSubject: undefined,
  courseType: undefined,
  creditType: undefined,
  credits: 1,
  typicalDuration: undefined,
  gradeLevels: [],
  description: '',
  objectives: [],
  curriculumRef: undefined,
  stateSubjectCode: '',
  textbooks: [],
  periodsPerWeek: undefined,
}

// ============================================================================
// LABEL HELPERS
// ============================================================================

export function getSubjectAreaLabel(value: string): string {
  const option = SUBJECT_AREA_OPTIONS.find((o) => o.value === value)
  return option?.label ?? value
}

export function getAcademicSubjectLabel(value: string): string {
  return (COURSE_ACADEMIC_SUBJECTS as readonly string[]).includes(value)
    ? academicSubjectLabel(value as CourseAcademicSubject)
    : value
}

export function getCourseTypeLabel(value: string): string {
  const option = COURSE_TYPE_OPTIONS.find((o) => o.value === value)
  return option?.label ?? value
}

export function getCreditTypeLabel(value: string): string {
  const option = CREDIT_TYPE_OPTIONS.find((o) => o.value === value)
  return option?.label ?? value
}

export function getDurationLabel(value: string): string {
  const option = DURATION_OPTIONS.find((o) => o.value === value)
  return option?.label ?? value
}

// Re-exported from shared-types (canonical source of truth)
export { getGradeLevelLabel } from '@aibrains/shared-types'
