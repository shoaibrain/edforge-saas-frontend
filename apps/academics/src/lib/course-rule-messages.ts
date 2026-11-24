/**
 * The course rules in plain words. The same wording serves the course form's
 * live checks (POST /courses/validate), a refused save, Make inactive and a
 * refused classroom enrolment, so the person reads one sentence per rule
 * wherever it comes up.
 */
import { readApiError } from '@edforge/api-client/errors'
import { getCourseTypeLabel, getCreditTypeLabel, sortGradeCodes } from '../schemas/course.form'
import type { CourseRuleCode, CourseRuleField, CourseRuleIssue } from '../types/wave1'

type Translate = (key: string, values?: Record<string, unknown>) => string

const RULE_CODES: ReadonlySet<string> = new Set<CourseRuleCode>([
  'COURSE_CODE_TAKEN',
  'COURSE_GRADE_NOT_OFFERED',
  'COURSE_GRADE_HAS_SECTIONS',
  'COURSE_PREREQ_CYCLE',
  'COURSE_PREREQ_COREQ_OVERLAP',
  'COURSE_CREDIT_TYPE_MISMATCH',
  'COURSE_HAS_ACTIVE_SECTIONS',
  'SECTION_STUDENT_GRADE_NOT_IN_COURSE',
  'COURSE_POSSIBLE_DUPLICATE',
  'COURSE_GRADE_OUTSIDE_BAND',
  'COURSE_CREDITS_NOT_EXPECTED',
  'COURSE_CREDITS_DIFFER_FROM_DEFAULT',
])

/** A refusal's envelope carries code, message and meta only; the field follows from the code. */
const FIELD_OF_CODE: Partial<Record<CourseRuleCode, CourseRuleField>> = {
  COURSE_CODE_TAKEN: 'courseCode',
  COURSE_GRADE_NOT_OFFERED: 'gradeLevels',
  COURSE_GRADE_HAS_SECTIONS: 'gradeLevels',
  COURSE_PREREQ_CYCLE: 'prerequisites',
  COURSE_PREREQ_COREQ_OVERLAP: 'prerequisites',
  COURSE_CREDIT_TYPE_MISMATCH: 'creditType',
}

function grade(code: string, t: Translate): string {
  return /^\d+$/.test(code) ? t('school.grade.one', { grade: code }) : code
}

export function gradeList(codes: readonly string[], t: Translate): string {
  return codes.map((g) => grade(g, t)).join(', ')
}

/** "Grades 4–8", "Grade 9", "ECD–PPC": a band's canonical grades as a range. */
export function gradeRange(codes: readonly string[], t: Translate): string {
  const sorted = sortGradeCodes([...codes])
  if (sorted.length === 0) return ''
  const first = sorted[0]
  const last = sorted[sorted.length - 1]
  if (first === last) return grade(first, t)
  if (/^\d+$/.test(first) && /^\d+$/.test(last)) return t('school.grade.many', { grades: `${first}–${last}` })
  return `${first}–${last}`
}

export function courseIssueText(issue: CourseRuleIssue, t: Translate): string {
  const k = (rest: string, values?: Record<string, unknown>) => t(`courses.rule.${rest}`, values)
  switch (issue.code) {
    case 'COURSE_CODE_TAKEN':
      return issue.meta?.suggestion ? k('codeTakenTry', { code: issue.meta.suggestion }) : k('codeTaken')
    case 'COURSE_GRADE_NOT_OFFERED':
      return k('gradeNotOffered', { grades: gradeList(issue.meta?.grades ?? [], t) })
    case 'COURSE_GRADE_HAS_SECTIONS':
      return k('gradeHasSections', { grades: gradeList((issue.meta?.grades ?? []).map((g) => g.grade), t) })
    case 'COURSE_PREREQ_CYCLE':
      return k('prereqCycle', { cycle: (issue.meta?.cycle ?? []).join(' → ') })
    case 'COURSE_PREREQ_COREQ_OVERLAP':
      return k('prereqCoreqOverlap')
    case 'COURSE_CREDIT_TYPE_MISMATCH':
      return k('creditTypeMismatch', {
        creditType: getCreditTypeLabel(issue.meta?.creditType ?? ''),
        courseType: getCourseTypeLabel(issue.meta?.courseType ?? ''),
        allowed: (issue.meta?.allowed ?? []).map(getCreditTypeLabel).join(', '),
      })
    case 'COURSE_HAS_ACTIVE_SECTIONS':
      return t('courses.errors.hasActiveSections', { count: issue.meta?.sectionCount ?? '' })
    case 'SECTION_STUDENT_GRADE_NOT_IN_COURSE': {
      const grades = gradeList(issue.meta?.courseGrades ?? [], t)
      return issue.meta?.studentGrade
        ? k('studentGradeNotInCourse', { grade: grade(issue.meta.studentGrade, t), grades })
        : k('studentNoGrade', { grades })
    }
    case 'COURSE_POSSIBLE_DUPLICATE':
      return k('possibleDuplicate', { codes: (issue.meta?.matches ?? []).map((m) => m.courseCode).join(', ') })
    case 'COURSE_GRADE_OUTSIDE_BAND':
      return k('gradeOutsideBand', { band: gradeRange(issue.meta?.band ?? [], t), grades: gradeList(issue.meta?.outside ?? [], t) })
    case 'COURSE_CREDITS_NOT_EXPECTED':
      return k('creditsNotExpected', { credits: issue.meta?.credits ?? '' })
    case 'COURSE_CREDITS_DIFFER_FROM_DEFAULT':
      return k('creditsDifferFromDefault', {
        hours: [...new Set((issue.meta?.defaults ?? []).map((d) => d.creditHours))].join(' / '),
        credits: issue.meta?.credits ?? '',
      })
    default:
      return (issue as { message?: string }).message ?? ''
  }
}

/** The course rule a failed write was refused for, read from the error envelope; null for any other error. */
export function courseRefusal(err: unknown): CourseRuleIssue | null {
  const { code, message, payload } = readApiError(err)
  if (!code || !RULE_CODES.has(code)) return null
  return {
    code,
    severity: 'error',
    field: FIELD_OF_CODE[code as CourseRuleCode],
    message,
    meta: (payload.meta ?? {}) as never,
  } as CourseRuleIssue
}

/**
 * The refusal in plain words, or null when the error is not a course rule.
 * The archive refusals are worded whatever acadCourseArchive says here.
 */
export function courseRefusalText(err: unknown, t: Translate): string | null {
  const { code } = readApiError(err)
  if (code === 'COURSE_ARCHIVE_NOT_ENABLED') return t('courses.errors.archiveNotEnabled')
  if (code === 'COURSE_ARCHIVED') return t('courses.errors.archived')
  const issue = courseRefusal(err)
  return issue ? courseIssueText(issue, t) : null
}
