import { describe, it, expect } from 'vitest'
import { rosterPdfError, rosterRefusal, rosterRefusalOf } from '../roster-errors'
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

describe('rosterRefusal, with the rules the backend added', () => {
  const name = (id: string) => (id === 'ecd-b' ? 'UKG Section B' : undefined)

  it('names the other classroom for a course already taken or a clash (409s)', () => {
    expect(rosterRefusal(err('SECTION_COURSE_ALREADY_TAKEN', { meta: { sectionId: 'ecd-b' } }), t, undefined, { classroomName: name }).message).toBe(
      'classrooms.roster.courseTakenIn {"classroom":"UKG Section B"}',
    )
    expect(rosterRefusal(err('SECTION_STUDENT_CLASH', { meta: { sectionId: 'ecd-b', dayOfWeek: 1, classPeriodId: 'p2' } }), t, undefined, { classroomName: name }).message).toBe(
      'classrooms.roster.clashWith {"classroom":"UKG Section B"}',
    )
    expect(rosterRefusal(err('SECTION_COURSE_ALREADY_TAKEN', { meta: { sectionId: 'gone' } }), t).message).toBe('classrooms.roster.courseTaken')
  })

  it('words a closed classroom, scope and move refusals', () => {
    expect(rosterRefusal(err('SECTION_CLOSED', { meta: { sectionId: 's' } }), t).message).toBe('classrooms.roster.closed')
    expect(rosterRefusal(err('SECTION_OUT_OF_SCOPE'), t).message).toBe('classrooms.roster.outOfScope')
    expect(rosterRefusal(err('SECTION_MOVE_DIFFERENT_COURSE'), t).message).toBe('classrooms.roster.moveDifferentCourse')
    expect(rosterRefusal(err('SECTION_ENROLLMENT_CHANGED'), t)).toMatchObject({ reload: true, message: 'classrooms.roster.enrollmentChanged' })
  })

  it('reads a batch result, which has a code and message but no meta', () => {
    expect(rosterRefusalOf({ code: 'SECTION_STUDENT_ALREADY_ENROLLED', message: 'already' }, t).alreadyIn).toBe(true)
    expect(rosterRefusalOf({ code: 'STUDENT_NOT_ACTIVE', message: 'x' }, t).message).toBe('classrooms.roster.notActive')
    expect(rosterRefusalOf({ code: 'SECTION_AT_CAPACITY', message: 'x' }, t, { seats: 30 }).message).toBe('classrooms.roster.atCapacity {"seats":30}')
    expect(rosterRefusalOf({ code: 'SECTION_STUDENT_GRADE_NOT_IN_COURSE', message: 'x' }, t).message).toMatch(/^courses\.rule\.studentNoGrade /)
    expect(rosterRefusalOf({ code: 'ENROLL_FAILED', message: 'The student could not be enrolled; try again.' }, t).message).toBe(
      'The student could not be enrolled; try again.',
    )
  })

  it('words a class list that could not be made', () => {
    expect(rosterPdfError(err('SECTION_NOT_FOUND'), t)).toBe('classrooms.people.roster.notFound')
    expect(rosterPdfError(err('SECTION_OUT_OF_SCOPE'), t)).toBe('classrooms.people.roster.outOfScope')
    expect(rosterPdfError(new Error('Network Error'), t)).toBe('classrooms.people.roster.failed')
  })
})

describe('policyErrorMessage', () => {
  it('maps the default and field codes', () => {
    expect(policyErrorMessage(err('POLICY_DEFAULT_REQUIRED'), t)).toBe('school.policies.errors.defaultRequired')
    expect(policyErrorMessage(err('POLICY_DEFAULT_INACTIVE'), t)).toBe('school.policies.errors.defaultInactive')
    expect(policyErrorMessage(err('INVALID_GRADING_POLICY_FIELDS', { meta: { fields: ['gpaScale', 'divisions'] } }), t)).toBe('school.policies.errors.invalidFields {"fields":"gpaScale, divisions"}')
    expect(policyErrorMessage(err('INVALID_GRADING_POLICY_FIELDS', { meta: { fields: [{ field: 'divisions.0.label', message: 'Required' }] } }), t)).toBe('school.policies.errors.invalidFields {"fields":"divisions.0.label"}')
    expect(isPolicyDefaultConflict(err('POLICY_DEFAULT_CONFLICT'))).toBe(true)
    expect(policyErrorMessage(err('OTHER'), t)).toBe('server says')
  })
})
