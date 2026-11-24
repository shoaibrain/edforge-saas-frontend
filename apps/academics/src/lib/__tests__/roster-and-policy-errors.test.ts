import { describe, it, expect } from 'vitest'
import { rosterRefusal } from '../roster-errors'
import { policyErrorMessage, isPolicyDefaultConflict } from '../school/policy-errors'

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key)
const err = (code: string, extra: Record<string, unknown> = {}) => ({ response: { status: 409, data: { code, message: 'server says', ...extra } } })

describe('rosterRefusal', () => {
  it('handles each roster code', () => {
    expect(rosterRefusal(err('SECTION_STUDENT_ALREADY_ENROLLED'), t).alreadyIn).toBe(true)
    expect(rosterRefusal(err('STUDENT_NOT_ENROLLED_FOR_YEAR'), t).message).toBe('classrooms.roster.notEnrolledForYear')
    expect(rosterRefusal(err('ENROLLMENT_CHANGED'), t)).toMatchObject({ reload: true, message: 'classrooms.roster.enrollmentChanged' })
    expect(rosterRefusal(err('SECTION_AT_CAPACITY'), t, 30).message).toBe('classrooms.roster.atCapacity {"seats":30}')
    expect(rosterRefusal(err('OTHER'), t)).toEqual({ alreadyIn: false, reload: false, message: 'server says' })
  })

  it('words a student whose grade the course does not take', () => {
    const refusal = rosterRefusal(err('SECTION_STUDENT_GRADE_NOT_IN_COURSE', { meta: { studentGrade: '5', courseGrades: ['6', '7'] } }), t)
    expect(refusal).toMatchObject({ alreadyIn: false, reload: false })
    expect(refusal.message).toMatch(/^courses\.rule\.studentGradeNotInCourse /)
    expect(rosterRefusal(err('SECTION_STUDENT_GRADE_NOT_IN_COURSE', { meta: { courseGrades: ['6'] } }), t).message).toMatch(/^courses\.rule\.studentNoGrade /)
  })
})

describe('policyErrorMessage', () => {
  it('maps the default and field codes', () => {
    expect(policyErrorMessage(err('POLICY_DEFAULT_REQUIRED'), t)).toBe('school.policies.errors.defaultRequired')
    expect(policyErrorMessage(err('POLICY_DEFAULT_INACTIVE'), t)).toBe('school.policies.errors.defaultInactive')
    expect(policyErrorMessage(err('INVALID_GRADING_POLICY_FIELDS', { meta: { fields: ['gpaScale', 'divisions'] } }), t)).toBe('school.policies.errors.invalidFields {"fields":"gpaScale, divisions"}')
    expect(isPolicyDefaultConflict(err('POLICY_DEFAULT_CONFLICT'))).toBe(true)
    expect(policyErrorMessage(err('OTHER'), t)).toBe('server says')
  })
})
