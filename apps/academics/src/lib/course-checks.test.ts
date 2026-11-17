import { describe, expect, it } from 'vitest'
import { evaluateCourseChecks, type CourseCheckInput } from './course-checks'

const courses = [{ courseId: 'c1', courseCode: 'MATH-08476', courseName: 'Algebra I', gradeLevels: ['6', '7'] }]
const base: CourseCheckInput = {
  mode: 'create',
  draft: {
    courseCode: 'NCF-OCS-G68',
    courseName: 'Computer Science',
    academicSubject: 'optional_computer_science',
    gradeLevels: ['6', '7', '8'],
    courseType: 'elective',
    creditType: 'elective',
    credits: 1,
    periodsPerWeek: 4,
  },
  courses,
  schoolGrades: ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'],
  archetype: 'PABSON',
}
const byId = (input: CourseCheckInput) => Object.fromEntries(evaluateCourseChecks(input).map((c) => [c.id, c]))

describe('evaluateCourseChecks', () => {
  it('passes a clean draft and lists the server checks as pending', () => {
    const checks = byId(base)
    expect(checks.code).toMatchObject({ status: 'ok', key: 'codeFree', values: { code: 'NCF-OCS-G68' } })
    expect(checks.grades.status).toBe('ok')
    expect(checks.duplicate.status).toBe('ok')
    expect(checks.band.status).toBe('ok')
    expect(checks.credit.status).toBe('ok')
    expect(checks.ranges.status).toBe('ok')
    expect(checks.server).toMatchObject({ status: 'pending', key: 'serverPending' })
  })

  it('flags a code in use, a bad format, and an empty code', () => {
    expect(byId({ ...base, draft: { ...base.draft, courseCode: 'math-08476' } }).code).toMatchObject({ status: 'error', key: 'codeTaken' })
    expect(byId({ ...base, draft: { ...base.draft, courseCode: 'MATH 1' } }).code.key).toBe('codeFormat')
    expect(byId({ ...base, draft: { ...base.draft, courseCode: '' } }).code.status).toBe('pending')
  })

  it('warns about a look-alike and a grade outside the band', () => {
    const checks = byId({ ...base, draft: { ...base.draft, courseName: 'Algebra I', academicSubject: 'optional_mathematics', gradeLevels: ['7'] } })
    expect(checks.duplicate).toMatchObject({ status: 'warn', values: { codes: 'MATH-08476' } })
    expect(checks.band).toMatchObject({ status: 'warn', values: { grades: '7' } })
  })

  it('has no band row for a GENERIC school', () => {
    expect(byId({ ...base, archetype: 'GENERIC' }).band).toBeUndefined()
  })

  it('refuses a mismatched credit type and out-of-range numbers', () => {
    const checks = byId({ ...base, draft: { ...base.draft, courseType: 'ap', creditType: 'honors', credits: 15 } })
    expect(checks.credit.status).toBe('error')
    expect(checks.ranges.status).toBe('error')
  })

  it('on edit: the code is fixed and grade locks wait on the backend', () => {
    const checks = byId({ ...base, mode: 'edit', selfId: 'c1', draft: { ...base.draft, courseCode: 'MATH-08476' } })
    expect(checks.code).toMatchObject({ status: 'ok', key: 'codeFixed' })
    expect(checks.gradeLocks.status).toBe('pending')
  })
  it('on edit: grades already on the course are not re-checked, added ones are', () => {
    const legacy = { ...base, mode: 'edit' as const, selfId: 'c1', originalGrades: ['06', '07'] }
    expect(byId({ ...legacy, draft: { ...base.draft, gradeLevels: ['06', '07'] } }).grades).toMatchObject({ status: 'ok', key: 'gradesUnchanged' })
    expect(byId({ ...legacy, draft: { ...base.draft, gradeLevels: ['06', '07', '11'] } }).grades).toMatchObject({
      status: 'error',
      key: 'gradesNotOffered',
      values: { grades: '11' },
    })
  })
})
