import { describe, expect, it } from 'vitest'
import type { PeopleAuditEventDto } from '@aibrains/shared-types'
import type { AcademicAuditEventDto } from '@/types/wave1'
import { academicRecordRefs, academicSubjectOf, peopleRecordRefs } from '../audit-subjects'

describe('academicSubjectOf', () => {
  it.each([
    [{ type: 'StudentSchoolAssociation', id: 'ENROLLMENT#school-hill#year-1#stu-1' }, { studentId: 'stu-1' }],
    [{ type: 'StudentSectionAssociation', id: 'SEC_ENROLL#school-hill#sec-7a#stu-1' }, { sectionId: 'sec-7a', studentId: 'stu-1' }],
    [{ type: 'Section', id: 'SECTION#school-hill#sec-7a' }, { sectionId: 'sec-7a' }],
    [{ type: 'Section', id: 'sec-7a' }, { sectionId: 'sec-7a' }],
    [{ type: 'COURSE', id: 'course-math' }, { courseId: 'course-math' }],
    [{ type: 'Course', id: 'course-math' }, { courseId: 'course-math' }],
    [{ type: 'Student', id: 'stu-1' }, { studentId: 'stu-1' }],
    [{ type: 'Grade', id: 'GRADE#stu-1#course-math#term-1' }, { studentId: 'stu-1', courseId: 'course-math' }],
    [{ type: 'GradebookEntry', id: 'GRADE#stu-1#course-math#term-1#hw-3' }, { studentId: 'stu-1', courseId: 'course-math' }],
    [{ type: 'StudentSchoolAttendanceEvent', id: 'SCH_ATTEND#2026-11-24#stu-1' }, { studentId: 'stu-1' }],
    [{ type: 'StudentSectionAttendanceEvent', id: 'SEC_ATTEND#2026-11-24#sec-7a#stu-1' }, { sectionId: 'sec-7a', studentId: 'stu-1' }],
    [{ type: 'MessageConsent', id: 'stu-1#guardian-1#sms' }, { studentId: 'stu-1' }],
  ])('reads %o', (target, subject) => {
    expect(academicSubjectOf(target)).toEqual(subject)
  })

  it('reads nothing from targets that name no student, classroom or course', () => {
    expect(academicSubjectOf({ type: 'GradingPolicy', id: 'GRADING_POLICY#school-hill#p1' })).toEqual({})
    expect(academicSubjectOf({ type: 'MessagingSettings', id: 'school-hill' })).toEqual({})
    expect(academicSubjectOf({ type: 'Grade', id: 'grade-key' })).toEqual({})
  })
})

describe('record refs', () => {
  it('asks for every student, classroom and course an academic page names, with its school', () => {
    const events = [
      { schoolId: 'school-hill', target: { type: 'StudentSectionAssociation', id: 'SEC_ENROLL#school-hill#sec-7a#stu-1' } },
      { schoolId: 'school-hill', target: { type: 'COURSE', id: 'course-math' } },
    ] as AcademicAuditEventDto[]
    expect(academicRecordRefs(events)).toEqual([
      { kind: 'student', id: 'stu-1', schoolId: 'school-hill' },
      { kind: 'section', id: 'sec-7a', schoolId: 'school-hill' },
      { kind: 'course', id: 'course-math', schoolId: 'school-hill' },
    ])
  })

  it('asks for staff and students on the people audit only when no account names them', () => {
    const events = [
      { subject: { staffId: 'staff-1' } },
      { subject: { staffId: 'staff-2', userId: 'user-2' } },
      { subject: { studentId: 'stu-1', schoolId: 'school-hill' } },
      { subject: { userId: 'user-3' } },
    ] as PeopleAuditEventDto[]
    expect(peopleRecordRefs(events)).toEqual([
      { kind: 'staff', id: 'staff-1' },
      { kind: 'student', id: 'stu-1', schoolId: 'school-hill' },
    ])
  })
})
