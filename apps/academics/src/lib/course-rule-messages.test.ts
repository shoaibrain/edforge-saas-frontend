import { describe, expect, it } from 'vitest'
import { courseIssueText, courseRefusal, courseRefusalText, gradeRange } from './course-rule-messages'
import type { CourseRuleIssue } from '../types/wave1'

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key)
const envelope = (status: number, code: string, meta?: Record<string, unknown>) => ({
  response: { status, data: { statusCode: status, errorCode: status === 409 ? 'CONFLICT' : 'BAD_REQUEST', code, message: 'server says', ...(meta ? { meta } : {}) } },
})

describe('course rule messages', () => {
  it('reads a refused write from the envelope and names its field', () => {
    expect(courseRefusal(envelope(409, 'COURSE_CODE_TAKEN', { existingCourseId: 'c-1', suggestion: 'MATH-2' }))).toMatchObject({
      code: 'COURSE_CODE_TAKEN',
      field: 'courseCode',
      meta: { suggestion: 'MATH-2' },
    })
    expect(courseRefusal(envelope(400, 'COURSE_GRADE_HAS_SECTIONS', { grades: [{ grade: '7', sectionCount: 2 }] }))?.field).toBe('gradeLevels')
    expect(courseRefusal(envelope(400, 'COURSE_CREDIT_TYPE_MISMATCH', {}))?.field).toBe('creditType')
    expect(courseRefusal(envelope(409, 'VERSION_CONFLICT'))).toBeNull()
    expect(courseRefusal(new Error('network'))).toBeNull()
  })

  it('words every refusal the course rules flags can raise', () => {
    expect(courseRefusalText(envelope(409, 'COURSE_CODE_TAKEN', { existingCourseId: 'c-1', suggestion: 'MATH-2' }), t)).toBe('courses.rule.codeTakenTry {"code":"MATH-2"}')
    expect(courseRefusalText(envelope(400, 'COURSE_GRADE_NOT_OFFERED', { grades: ['11', 'PG'] }), t)).toContain('"grades":"school.grade.one {\\"grade\\":\\"11\\"}, PG"')
    expect(courseRefusalText(envelope(400, 'COURSE_PREREQ_CYCLE', { cycle: ['A', 'B', 'A'] }), t)).toBe('courses.rule.prereqCycle {"cycle":"A → B → A"}')
    expect(courseRefusalText(envelope(400, 'COURSE_PREREQ_COREQ_OVERLAP', { courseIds: ['c'] }), t)).toBe('courses.rule.prereqCoreqOverlap')
    expect(courseRefusalText(envelope(400, 'COURSE_CREDIT_TYPE_MISMATCH', { courseType: 'ap', creditType: 'honors', allowed: ['ap'] }), t)).toBe(
      'courses.rule.creditTypeMismatch {"creditType":"Honors","courseType":"AP","allowed":"AP"}',
    )
    expect(courseRefusalText(envelope(400, 'COURSE_HAS_ACTIVE_SECTIONS', { sectionCount: 3 }), t)).toBe('courses.errors.hasActiveSections {"count":3}')
    expect(courseRefusalText(envelope(400, 'SECTION_STUDENT_GRADE_NOT_IN_COURSE', { studentGrade: '5', courseGrades: ['6', '7'] }), t)).toContain(
      'courses.rule.studentGradeNotInCourse',
    )
    expect(courseRefusalText(envelope(400, 'SECTION_STUDENT_GRADE_NOT_IN_COURSE', { courseGrades: ['6'] }), t)).toContain('courses.rule.studentNoGrade')
    expect(courseRefusalText(envelope(400, 'SOMETHING_ELSE'), t)).toBeNull()
  })

  it('words the warnings', () => {
    const credits: CourseRuleIssue = {
      code: 'COURSE_CREDITS_DIFFER_FROM_DEFAULT',
      severity: 'warning',
      message: 'm',
      meta: { credits: 2, academicSubject: 'mathematics', defaults: [{ grade: '6', creditHours: 5 }, { grade: '7', creditHours: 5 }] },
    }
    expect(courseIssueText(credits, t)).toBe('courses.rule.creditsDifferFromDefault {"hours":"5","credits":2}')
    expect(courseIssueText({ code: 'COURSE_CREDITS_NOT_EXPECTED', severity: 'warning', message: 'm', meta: { credits: 1 } }, t)).toBe(
      'courses.rule.creditsNotExpected {"credits":1}',
    )
  })

  it('writes a band as a range', () => {
    expect(gradeRange(['6', '4', '5'], t)).toBe('school.grade.many {"grades":"4–6"}')
    expect(gradeRange(['9'], t)).toBe('school.grade.one {"grade":"9"}')
    expect(gradeRange(['PPC', 'ECD'], t)).toBe('ECD–PPC')
  })
})
