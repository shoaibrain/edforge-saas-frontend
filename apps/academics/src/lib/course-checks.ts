/**
 * The summary rail's check list for the course pages, worked out in the
 * browser from the draft and the school's loaded courses. Returns i18n keys
 * under `curriculumModule.coursePage.checks` so it can be tested without
 * translations. Checks only the server can make are listed as pending.
 */
import type { AcademicSubjectDescriptor } from '@aibrains/shared-types'
import {
  allowedCreditTypes,
  findPossibleDuplicates,
  gradesOutsideBand,
  isGradeInList,
  subjectGradeBand,
  type CourseLike,
} from './course-rules'

export type CheckStatus = 'ok' | 'warn' | 'error' | 'pending'

export interface CourseCheck {
  id: string
  status: CheckStatus
  key: string
  values?: Record<string, string>
}

export interface CourseDraft {
  courseCode?: string
  courseName?: string
  academicSubject?: AcademicSubjectDescriptor
  gradeLevels?: string[]
  courseType?: string
  creditType?: string
  credits?: number | string
  periodsPerWeek?: number | string
}

export interface CourseCheckInput {
  mode: 'create' | 'edit'
  draft: CourseDraft
  /** The school's courses as loaded (best effort; the server check comes later). */
  courses: readonly CourseLike[]
  /** Grades the school offers. Empty means unknown, and the grade check is skipped. */
  schoolGrades: readonly string[]
  archetype?: string
  selfId?: string
  /** The grades the course had before this edit; only grades added since are checked. */
  originalGrades?: readonly string[]
}

const CODE_PATTERN = /^[A-Z0-9_-]{2,20}$/i

function inRange(value: number | string | undefined, min: number, max: number, optional: boolean): boolean {
  if (value === undefined || value === '') return optional
  const n = Number(value)
  return Number.isFinite(n) && n >= min && n <= max
}

export function courseTakingCode(code: string, courses: readonly CourseLike[], selfId?: string): CourseLike | undefined {
  const wanted = code.trim().toUpperCase()
  if (!wanted) return undefined
  return courses.find((c) => c.courseId !== selfId && c.courseCode.trim().toUpperCase() === wanted)
}

export function evaluateCourseChecks(input: CourseCheckInput): CourseCheck[] {
  const { mode, draft, courses, schoolGrades, archetype, selfId, originalGrades = [] } = input
  const grades = draft.gradeLevels ?? []
  const checks: CourseCheck[] = []

  if (mode === 'edit') {
    checks.push({ id: 'code', status: 'ok', key: 'codeFixed' })
  } else {
    const code = draft.courseCode?.trim() ?? ''
    const taken = code ? courseTakingCode(code, courses) : undefined
    if (!code) checks.push({ id: 'code', status: 'pending', key: 'codePending' })
    else if (!CODE_PATTERN.test(code)) checks.push({ id: 'code', status: 'error', key: 'codeFormat' })
    else if (taken) checks.push({ id: 'code', status: 'error', key: 'codeTaken', values: { code } })
    else checks.push({ id: 'code', status: 'ok', key: 'codeFree', values: { code } })
  }

  if (grades.length === 0) {
    checks.push({ id: 'grades', status: 'pending', key: 'gradesPending' })
  } else if (schoolGrades.length > 0) {
    // On edit only grades added since the last save are checked, so older courses stay editable.
    const toCheck = mode === 'edit' ? grades.filter((g) => !isGradeInList(g, originalGrades)) : grades
    const notOffered = toCheck.filter((g) => !isGradeInList(g, schoolGrades))
    checks.push(
      toCheck.length === 0
        ? { id: 'grades', status: 'ok', key: 'gradesUnchanged' }
        : notOffered.length > 0
          ? { id: 'grades', status: 'error', key: 'gradesNotOffered', values: { grades: notOffered.join(', ') } }
          : { id: 'grades', status: 'ok', key: 'gradesOffered', values: { grades: toCheck.join(', ') } },
    )
  }

  const name = draft.courseName?.trim() ?? ''
  if (!name || grades.length === 0) {
    checks.push({ id: 'duplicate', status: 'pending', key: 'duplicatePending' })
  } else {
    const matches = findPossibleDuplicates(name, grades, courses, selfId)
    checks.push(
      matches.length > 0
        ? { id: 'duplicate', status: 'warn', key: 'duplicateFound', values: { codes: matches.map((m) => m.courseCode).join(', ') } }
        : { id: 'duplicate', status: 'ok', key: 'duplicateNone' },
    )
  }

  const band = draft.academicSubject ? subjectGradeBand(draft.academicSubject, archetype) : null
  if (band && grades.length > 0) {
    const outside = gradesOutsideBand(grades, band)
    checks.push(
      outside.length > 0
        ? { id: 'band', status: 'warn', key: 'bandOutside', values: { grades: outside.join(', ') } }
        : { id: 'band', status: 'ok', key: 'bandFits' },
    )
  }

  if (draft.courseType && draft.creditType) {
    const allowed = allowedCreditTypes(draft.courseType as Parameters<typeof allowedCreditTypes>[0])
    checks.push(
      allowed.includes(draft.creditType as (typeof allowed)[number])
        ? { id: 'credit', status: 'ok', key: 'creditOk' }
        : { id: 'credit', status: 'error', key: 'creditMismatch', values: { creditType: draft.creditType } },
    )
  }

  checks.push(
    inRange(draft.credits, 0, 12, false) && inRange(draft.periodsPerWeek, 1, 20, true)
      ? { id: 'ranges', status: 'ok', key: 'rangesOk' }
      : { id: 'ranges', status: 'error', key: 'rangesBad' },
  )

  if (mode === 'edit') checks.push({ id: 'gradeLocks', status: 'pending', key: 'gradeLocksPending' })
  checks.push({ id: 'server', status: 'pending', key: 'serverPending' })
  return checks
}
