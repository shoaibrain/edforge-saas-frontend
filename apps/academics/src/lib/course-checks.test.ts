import { describe, expect, it } from 'vitest'
import { evaluateCourseChecks, type CourseCheckInput } from './course-checks'
import type { CourseRuleIssue } from '../types/wave1'

const base: CourseCheckInput = {
  mode: 'create',
  draft: { courseCode: 'NCF-OCS-G68', gradeLevels: ['6', '7', '8'], credits: 1, periodsPerWeek: 4 },
  code: 'free',
  server: { status: 'done', errors: [], warnings: [] },
}
const byId = (input: CourseCheckInput) => Object.fromEntries(evaluateCourseChecks(input).map((c) => [c.id, c]))

const outside: CourseRuleIssue = {
  code: 'COURSE_GRADE_OUTSIDE_BAND',
  severity: 'warning',
  field: 'gradeLevels',
  message: 'outside',
  meta: { academicSubject: 'optional_mathematics', band: ['9', '10'], outside: ['7'] },
}
const notOffered: CourseRuleIssue = {
  code: 'COURSE_GRADE_NOT_OFFERED',
  severity: 'error',
  field: 'gradeLevels',
  message: 'not offered',
  meta: { grades: ['11'] },
}
const taken: CourseRuleIssue = {
  code: 'COURSE_CODE_TAKEN',
  severity: 'error',
  field: 'courseCode',
  message: 'taken',
  meta: { existingCourseId: '22222222-2222-2222-2222-222222222222', suggestion: 'NCF-OCS-G68-2' },
}

describe('evaluateCourseChecks', () => {
  it('passes a clean draft once the server has answered', () => {
    const checks = byId(base)
    expect(checks.code).toMatchObject({ status: 'ok', key: 'codeFree', values: { code: 'NCF-OCS-G68' } })
    expect(checks.ranges.status).toBe('ok')
    expect(checks.server).toMatchObject({ status: 'ok', key: 'serverOk' })
    expect(checks.grades).toBeUndefined()
  })

  it('reads the code from its format first, then the server', () => {
    expect(byId({ ...base, draft: { ...base.draft, courseCode: 'MATH 1' } }).code.key).toBe('codeFormat')
    expect(byId({ ...base, draft: { ...base.draft, courseCode: '' } }).code).toMatchObject({ status: 'pending', key: 'codePending' })
    expect(byId({ ...base, code: 'checking' }).code).toMatchObject({ status: 'pending', key: 'codeChecking' })
    expect(byId({ ...base, code: 'taken' }).code).toMatchObject({ status: 'error', key: 'codeTaken' })
    expect(byId({ ...base, code: 'failed' }).code).toMatchObject({ status: 'warn', key: 'codeUnchecked' })
  })

  it('lists server errors as errors and warnings as warnings, the code rule only once', () => {
    const checks = evaluateCourseChecks({ ...base, server: { status: 'done', errors: [taken, notOffered], warnings: [outside] } })
    expect(checks.map((c) => [c.id, c.status])).toEqual([
      ['code', 'ok'],
      ['ranges', 'ok'],
      ['COURSE_GRADE_NOT_OFFERED', 'error'],
      ['COURSE_GRADE_OUTSIDE_BAND', 'warn'],
    ])
    expect(checks[2].issue).toBe(notOffered)
  })

  it('keeps the last answer while checking again, and says when the check could not run', () => {
    expect(byId({ ...base, server: { status: 'checking', errors: [], warnings: [outside] } }).COURSE_GRADE_OUTSIDE_BAND.status).toBe('warn')
    expect(byId({ ...base, server: { status: 'checking', errors: [], warnings: [] } }).server.key).toBe('serverChecking')
    expect(byId({ ...base, server: { status: 'failed', errors: [], warnings: [] } }).server).toMatchObject({ status: 'warn', key: 'serverFailed' })
    expect(byId({ ...base, server: { status: 'idle', errors: [], warnings: [] } }).server.key).toBe('serverIdle')
  })

  it('asks for grades and refuses out-of-range numbers', () => {
    const checks = byId({ ...base, draft: { ...base.draft, gradeLevels: [], credits: 15 } })
    expect(checks.grades).toMatchObject({ status: 'pending', key: 'gradesPending' })
    expect(checks.ranges.status).toBe('error')
  })

  it('on edit: the code is fixed', () => {
    expect(byId({ ...base, mode: 'edit', code: undefined }).code).toMatchObject({ status: 'ok', key: 'codeFixed' })
  })
})
