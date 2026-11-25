/**
 * The server's checks for the course form: the course rules on the draft
 * (debounced), the code check on create, what an edit touches, and the
 * archetype's curriculum bands for the grade picker.
 */
import { useMemo } from 'react'
import { createCourseSchema } from '@aibrains/shared-types'
import { useDebounce } from '../../../hooks/useDebounce'
import {
  useCourseCodeAvailability,
  useCourseImpact,
  useCourseValidation,
  useGradeLevelRules,
} from '../../../hooks/useCourseRules'
import { COURSE_CODE_PATTERN, type CodeCheck, type ServerRules } from '../../../lib/course-checks'
import type { CourseFormData } from '../../../schemas/course.form'
import type {
  CourseImpactResponse,
  CourseRuleDraft,
  CourseRuleIssue,
  GradeLevelRulesResponse,
  ValidateCourseRequest,
} from '../../../types/wave1'

const SETTLE_MS = 400
const NONE: readonly CourseRuleIssue[] = []

const RULE_FIELDS = ['courseCode', 'courseName', 'gradeLevels', 'academicSubject', 'courseType', 'creditType', 'credits'] as const

/**
 * The fields the course rules read, keeping only values the course schema
 * accepts: the dry run refuses a body with any invalid field, so a half-typed
 * name must not stop the grade and code checks.
 */
export function ruleDraft(values: Partial<CourseFormData>, mode: 'create' | 'edit'): CourseRuleDraft {
  const credits = values.credits === undefined || `${values.credits}` === '' ? undefined : Number(values.credits)
  const raw: Record<(typeof RULE_FIELDS)[number], unknown> = {
    courseCode: mode === 'create' ? values.courseCode?.trim() : undefined,
    courseName: values.courseName?.trim(),
    gradeLevels: values.gradeLevels,
    academicSubject: values.academicSubject,
    courseType: values.courseType,
    creditType: values.creditType,
    credits,
  }
  const draft: Record<string, unknown> = {}
  for (const field of RULE_FIELDS) {
    const value = raw[field]
    if (value !== undefined && createCourseSchema.shape[field].safeParse(value).success) draft[field] = value
  }
  return draft as CourseRuleDraft
}

export type ImpactState =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'ready'; data: CourseImpactResponse }

export interface CourseServerChecks {
  rules: ServerRules
  /** Create only. */
  code?: CodeCheck
  /** A free code near a taken one. */
  codeSuggestion?: string
  codeTakenById?: string
  /** Edit only. */
  impact?: ImpactState
  curriculum?: GradeLevelRulesResponse
}

export function useCourseServerChecks({
  mode,
  schoolId,
  courseId,
  values,
}: {
  mode: 'create' | 'edit'
  schoolId: string
  courseId?: string
  values: Partial<CourseFormData>
}): CourseServerChecks {
  const draftKey = JSON.stringify(ruleDraft(values, mode))
  const settledKey = useDebounce(draftKey, SETTLE_MS)
  const body = useMemo<ValidateCourseRequest | null>(() => {
    const course = JSON.parse(settledKey) as CourseRuleDraft
    // Credits alone (the form's default) give the rules nothing to check yet.
    if (!schoolId || !(course.courseCode || course.courseName || course.gradeLevels || course.academicSubject)) return null
    if (mode === 'create') return { mode: 'create', schoolId, course }
    return courseId ? { mode: 'update', schoolId, courseId, course } : null
  }, [settledKey, schoolId, mode, courseId])
  const validation = useCourseValidation(body)
  // The last answer stays up while the next one loads, never once there is nothing to check or the check failed.
  const answer = body && !validation.isError ? validation.data : undefined
  const rules: ServerRules = {
    status: !body
      ? 'idle'
      : validation.isError
        ? 'failed'
        : answer && !validation.isFetching && draftKey === settledKey
          ? 'done'
          : 'checking',
    errors: answer?.errors ?? NONE,
    warnings: answer?.warnings ?? NONE,
  }

  const code = mode === 'create' ? (values.courseCode ?? '').trim() : ''
  const settledCode = useDebounce(code, SETTLE_MS)
  const availability = useCourseCodeAvailability(schoolId, settledCode, mode === 'create' && COURSE_CODE_PATTERN.test(settledCode))
  const codeState: CodeCheck | undefined =
    mode !== 'create'
      ? undefined
      : code !== settledCode || availability.isFetching
        ? 'checking'
        : availability.isError
          ? 'failed'
          : availability.data
            ? availability.data.available
              ? 'free'
              : 'taken'
            : 'checking'

  const impactQuery = useCourseImpact(courseId ?? '', schoolId, mode === 'edit')
  const impact: ImpactState | undefined =
    mode !== 'edit'
      ? undefined
      : impactQuery.data
        ? { status: 'ready', data: impactQuery.data }
        : impactQuery.isError
          ? { status: 'failed' }
          : { status: 'loading' }

  const curriculum = useGradeLevelRules(schoolId).data

  return {
    rules,
    code: codeState,
    codeSuggestion: codeState === 'taken' ? availability.data?.suggestion : undefined,
    codeTakenById: codeState === 'taken' ? availability.data?.existingCourseId : undefined,
    impact,
    curriculum,
  }
}
