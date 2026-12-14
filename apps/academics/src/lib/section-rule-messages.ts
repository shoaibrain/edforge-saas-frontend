/**
 * The classroom rules in plain words. The same wording serves the classroom
 * form's live checks (POST /sections/check) and a refused save, so the person
 * reads one sentence per rule wherever it comes up.
 */
import { readApiError } from '@edforge/api-client/errors'
import type { SectionRuleCode, SectionRuleField, SectionRuleIssue } from '../types/wave1'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface SectionIssueContext {
  identifier?: string
  courseName?: string
  staffName: (staffId: string) => string
  /** By the school's day number, 0 = Sunday. */
  dayName: (dayOfWeek: number) => string
  periodName: (classPeriodId: string) => string
  classroomName: (sectionId: string) => string
}

const RULE_CODES: ReadonlySet<string> = new Set<SectionRuleCode>([
  'SECTION_YEAR_CLOSED',
  'SECTION_COURSE_INACTIVE',
  'COURSE_ARCHIVED',
  'SECTION_IDENTIFIER_TAKEN',
  'SECTION_STAFF_DUPLICATE',
  'SECTION_TEACHER_OF_RECORD_REQUIRED',
  'SECTION_STAFF_CONFLICT',
  'SECTION_MEETING_DUPLICATE',
  'SECTION_MEETING_NOT_SCHOOL_DAY',
  'SECTION_PERIOD_OUTSIDE_BELL',
  'SECTION_TEACHER_CLASH',
  'SECTION_ROOM_CLASH',
  'SECTION_CAPACITY_BELOW_ENROLLMENT',
  'SECTION_EFFECTIVE_DATE_IN_FUTURE',
])

/** A refusal's envelope carries code, message and meta only; the field follows from the code. */
const FIELD_OF_CODE: Record<string, SectionRuleField> = {
  SECTION_YEAR_CLOSED: 'academicYearId',
  SECTION_COURSE_INACTIVE: 'courseId',
  COURSE_ARCHIVED: 'courseId',
  SECTION_IDENTIFIER_TAKEN: 'sectionNumber',
  SECTION_STAFF_DUPLICATE: 'staff',
  SECTION_TEACHER_OF_RECORD_REQUIRED: 'staff',
  SECTION_STAFF_CONFLICT: 'staff',
  SECTION_MEETING_DUPLICATE: 'meetings',
  SECTION_MEETING_NOT_SCHOOL_DAY: 'meetings',
  SECTION_PERIOD_OUTSIDE_BELL: 'meetings',
  SECTION_TEACHER_CLASH: 'meetings',
  SECTION_ROOM_CLASH: 'locationId',
  SECTION_CAPACITY_BELOW_ENROLLMENT: 'maxEnrollment',
  SECTION_EFFECTIVE_DATE_IN_FUTURE: 'effectiveDate',
}

export function sectionIssueText(issue: SectionRuleIssue, t: Translate, ctx: SectionIssueContext): string {
  const k = (rest: string, values?: Record<string, unknown>) => t(`classrooms.page.checks.${rest}`, values)
  const when = (m: { dayOfWeek: number; classPeriodId: string }) => ({ day: ctx.dayName(m.dayOfWeek), period: ctx.periodName(m.classPeriodId) })
  switch (issue.code) {
    case 'SECTION_YEAR_CLOSED':
      return issue.meta?.status === 'not_found' ? k('yearNotFound') : k('yearClosed', { status: issue.meta?.status ?? '' })
    case 'SECTION_COURSE_INACTIVE':
      return k('courseInactive', { course: ctx.courseName ?? '' })
    case 'COURSE_ARCHIVED':
      return k('courseArchived', { course: ctx.courseName ?? '' })
    case 'SECTION_IDENTIFIER_TAKEN':
      return k('identifierTaken', { identifier: ctx.identifier ?? '', suggestion: issue.meta?.suggestion ?? '' })
    case 'SECTION_STAFF_DUPLICATE':
      return k('staffDuplicate', { names: (issue.meta?.staffIds ?? []).map(ctx.staffName).join(', ') })
    case 'SECTION_TEACHER_OF_RECORD_REQUIRED':
      return k('teacherOfRecordRequired')
    case 'SECTION_STAFF_CONFLICT':
      return k('staffConflict')
    case 'SECTION_MEETING_DUPLICATE':
      return k('meetingDuplicate', when(issue.meta))
    case 'SECTION_MEETING_NOT_SCHOOL_DAY':
      return k('meetingNotSchoolDay', when(issue.meta))
    case 'SECTION_PERIOD_OUTSIDE_BELL':
      return k('periodOutsideBell', { bell: issue.meta?.bellScheduleName ?? '' })
    case 'SECTION_TEACHER_CLASH':
      return k('teacherClash', { ...when(issue.meta), teacher: ctx.staffName(issue.meta.staffId), classroom: ctx.classroomName(issue.meta.sectionId) })
    case 'SECTION_ROOM_CLASH':
      return k('roomClash', { ...when(issue.meta), classroom: ctx.classroomName(issue.meta.sectionId) })
    case 'SECTION_CAPACITY_BELOW_ENROLLMENT':
      return k('capacityBelowEnrollment', { enrolled: issue.meta?.enrolled ?? '' })
    case 'SECTION_EFFECTIVE_DATE_IN_FUTURE':
      return k('effectiveDateFuture')
    case 'SECTION_MEETINGS_DIFFER_FROM_COURSE':
      return k(issue.meta.placed < issue.meta.periodsPerWeek ? 'meetingsUnder' : 'meetingsOver', {
        placed: issue.meta.placed,
        target: issue.meta.periodsPerWeek,
      })
    case 'SECTION_TEACHER_OVERLOADED':
      return k('loadOver', { teacher: ctx.staffName(issue.meta.staffId), periods: issue.meta.periods, limit: issue.meta.limit })
    default:
      return (issue as { message?: string }).message ?? ''
  }
}

export type SectionSaveRefusal =
  | { kind: 'rule'; issue: SectionRuleIssue }
  | { kind: 'staffEnded'; staffId?: string; employmentStatus?: string; message: string }
  | { kind: 'closed' }
  | { kind: 'stale' }
  | { kind: 'other'; message: string }

/** Why a create or an edit was refused, read from the error envelope. */
export function sectionSaveRefusal(err: unknown): SectionSaveRefusal {
  const { status, code, message, payload } = readApiError(err)
  if (code === 'SECTION_CLOSED') return { kind: 'closed' }
  if (code === 'SECTION_VERSION_CONFLICT') return { kind: 'stale' }
  if (code === 'STAFF_EMPLOYMENT_ENDED') {
    const p = payload as { staffId?: string; employmentStatus?: string }
    return { kind: 'staffEnded', staffId: p.staffId, employmentStatus: p.employmentStatus, message }
  }
  // A 409 without a code is the identifier refusal from before the rules carried codes.
  const ruleCode = code && RULE_CODES.has(code) ? code : status === 409 && !code ? 'SECTION_IDENTIFIER_TAKEN' : undefined
  if (!ruleCode) return { kind: 'other', message }
  return {
    kind: 'rule',
    issue: {
      code: ruleCode,
      severity: 'error',
      field: FIELD_OF_CODE[ruleCode],
      message,
      meta: (payload.meta ?? {}) as never,
    } as SectionRuleIssue,
  }
}
