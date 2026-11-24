import { describe, expect, it } from 'vitest'
import { clearMarkRefusal, gradeRefusal } from '../grade-refusals'

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key)
const envelope = (status: number, body: Record<string, unknown>) => ({
  response: { status, data: { statusCode: status, errorCode: status === 409 ? 'CONFLICT' : status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST', timestamp: '2026-11-24T00:00:00Z', requestId: 'r', path: '/academics/grades', ...body } },
})
const names: Record<string, string> = { s1: 'Asha', s2: 'Bina' }
const nameOf = (id: string) => names[id] ?? id

describe('gradeRefusal', () => {
  it('words the term and course locks whatever their flag', () => {
    expect(gradeRefusal(envelope(409, { code: 'TERM_FINALIZED', message: 'x', meta: { sectionId: 's', courseId: 'c', termId: 't' } }), t).text).toBe('classrooms.progress.refusal.termFinalized')
    expect(gradeRefusal(envelope(409, { code: 'COURSE_ARCHIVED', message: 'x', meta: { courseId: 'c' } }), t).text).toBe('classrooms.progress.refusal.courseArchived')
    expect(gradeRefusal(envelope(409, { code: 'SECTION_CLOSED', message: 'x', meta: { sectionId: 's' } }), t).text).toBe('classrooms.progress.refusal.sectionClosed')
  })

  it('names the students a finalized grade or a mark above the new points belongs to', () => {
    expect(gradeRefusal(envelope(409, { code: 'GRADE_FINALIZED', message: 'x', meta: { assignmentId: 'q1', studentIds: ['s1', 's2'] } }), t, nameOf).text).toBe('classrooms.progress.refusal.gradeFinalizedNames {"names":"Asha, Bina"}')
    const below = gradeRefusal(envelope(400, { code: 'ASSESSMENT_POINTS_BELOW_MARK', message: 'x', meta: { assignmentId: 'q1', studentIds: ['s2'] } }), t, nameOf)
    expect(below).toEqual({ code: 'ASSESSMENT_POINTS_BELOW_MARK', text: 'classrooms.progress.refusal.pointsBelowMarkNames {"names":"Bina"}', reload: false })
  })

  it('words the classroom-staff refusals whatever the flag, naming the student', () => {
    const other = envelope(403, { errorCode: 'FORBIDDEN', code: 'GRADE_OTHER_SECTION', message: 'This grade belongs to another classroom; staff on a classroom grade only its own', meta: { sectionId: 'sec-1', gradeSectionId: 'sec-2', studentId: 's1' } })
    expect(gradeRefusal(other, t, nameOf)).toEqual({ code: 'GRADE_OTHER_SECTION', text: 'classrooms.progress.refusal.otherSectionName {"name":"Asha"}', reload: false })
    expect(gradeRefusal(envelope(403, { code: 'GRADE_OTHER_SECTION', message: 'x' }), t).text).toBe('classrooms.progress.refusal.otherSection')
    const outside = envelope(403, { errorCode: 'FORBIDDEN', code: 'SECTION_STUDENT_NOT_ENROLLED', message: 'Staff on a classroom may grade only the students enrolled in it', meta: { sectionId: 'sec-1', studentIds: ['s1', 's2'] } })
    expect(gradeRefusal(outside, t, nameOf).text).toBe('classrooms.progress.refusal.notEnrolledNames {"names":"Asha, Bina"}')
    expect(gradeRefusal(envelope(403, { code: 'SECTION_STUDENT_NOT_ENROLLED', message: 'x' }), t).text).toBe('classrooms.progress.refusal.notEnrolled')
  })

  it('reloads when the assessment is gone, and keeps the server message for anything else', () => {
    expect(gradeRefusal(envelope(404, { code: 'ASSESSMENT_NOT_FOUND', message: 'x', meta: { assignmentId: 'q1' } }), t)).toMatchObject({ reload: true, text: 'classrooms.progress.refusal.assessmentGone' })
    expect(gradeRefusal(envelope(403, { message: 'You do not have access to grade this section' }), t)).toEqual({ code: undefined, text: 'You do not have access to grade this section', reload: false })
  })
})

describe('clearMarkRefusal', () => {
  it('treats a mark already gone as cleared, and words a closed classroom or a changed mark', () => {
    expect(clearMarkRefusal(envelope(404, { code: 'SECTION_ATTENDANCE_NOT_FOUND', message: 'Section attendance record not found' }), t).gone).toBe(true)
    expect(clearMarkRefusal(envelope(409, { code: 'SECTION_CLOSED', message: 'x', meta: { sectionId: 's' } }), t)).toEqual({ gone: false, text: 'classrooms.progress.refusal.sectionClosed' })
    expect(clearMarkRefusal(envelope(409, { message: 'Record was modified by another user. Refresh and try again.' }), t)).toEqual({ gone: false, text: 'classrooms.progress.refusal.markChanged' })
  })
})
