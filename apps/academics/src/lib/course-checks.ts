/**
 * The summary rail's check list for the course pages. The browser checks what
 * it can say at once (the code's format, the number ranges); the course rules
 * come from the server's dry run (POST /courses/validate) and the code check
 * (GET /courses/code-availability). Rows carry an i18n key under
 * `curriculumModule.coursePage.checks`, or the server issue to word, so the
 * list can be tested without translations.
 */
import type { CourseRuleIssue } from '../types/wave1'

export type CheckStatus = 'ok' | 'warn' | 'error' | 'pending'

export interface CourseCheck {
  id: string
  status: CheckStatus
  key?: string
  values?: Record<string, string>
  issue?: CourseRuleIssue
}

export interface CourseDraft {
  courseCode?: string
  gradeLevels?: string[]
  credits?: number | string
  periodsPerWeek?: number | string
}

/** Where the server's code check stands for the code in the field. */
export type CodeCheck = 'checking' | 'free' | 'taken' | 'failed'

export interface ServerRules {
  /** idle: nothing to check yet. */
  status: 'idle' | 'checking' | 'failed' | 'done'
  errors: readonly CourseRuleIssue[]
  warnings: readonly CourseRuleIssue[]
}

export interface CourseCheckInput {
  mode: 'create' | 'edit'
  draft: CourseDraft
  code?: CodeCheck
  server: ServerRules
}

export const COURSE_CODE_PATTERN = /^[A-Z0-9_-]{2,20}$/i

function inRange(value: number | string | undefined, min: number, max: number, optional: boolean): boolean {
  if (value === undefined || value === '') return optional
  const n = Number(value)
  return Number.isFinite(n) && n >= min && n <= max
}

function codeCheck(code: string, state: CodeCheck | undefined): CourseCheck {
  if (!code) return { id: 'code', status: 'pending', key: 'codePending' }
  if (!COURSE_CODE_PATTERN.test(code)) return { id: 'code', status: 'error', key: 'codeFormat' }
  if (state === 'taken') return { id: 'code', status: 'error', key: 'codeTaken', values: { code } }
  if (state === 'free') return { id: 'code', status: 'ok', key: 'codeFree', values: { code } }
  if (state === 'failed') return { id: 'code', status: 'warn', key: 'codeUnchecked', values: { code } }
  return { id: 'code', status: 'pending', key: 'codeChecking', values: { code } }
}

function serverChecks(server: ServerRules): CourseCheck[] {
  if (server.status === 'failed') return [{ id: 'server', status: 'warn', key: 'serverFailed' }]
  if (server.status === 'idle') return [{ id: 'server', status: 'pending', key: 'serverIdle' }]
  // The code row already answers the code rule.
  const issues: CourseCheck[] = [
    ...server.errors.filter((i) => i.code !== 'COURSE_CODE_TAKEN').map((issue) => ({ id: issue.code, status: 'error' as const, issue })),
    ...server.warnings.map((issue) => ({ id: issue.code, status: 'warn' as const, issue })),
  ]
  if (issues.length > 0) return issues
  if (server.status === 'checking') return [{ id: 'server', status: 'pending', key: 'serverChecking' }]
  return [{ id: 'server', status: 'ok', key: 'serverOk' }]
}

export function evaluateCourseChecks({ mode, draft, code, server }: CourseCheckInput): CourseCheck[] {
  const checks: CourseCheck[] = [
    mode === 'edit' ? { id: 'code', status: 'ok', key: 'codeFixed' } : codeCheck(draft.courseCode?.trim() ?? '', code),
  ]
  if ((draft.gradeLevels ?? []).length === 0) checks.push({ id: 'grades', status: 'pending', key: 'gradesPending' })
  checks.push(
    inRange(draft.credits, 0, 12, false) && inRange(draft.periodsPerWeek, 1, 20, true)
      ? { id: 'ranges', status: 'ok', key: 'rangesOk' }
      : { id: 'ranges', status: 'error', key: 'rangesBad' },
  )
  return [...checks, ...serverChecks(server)]
}
