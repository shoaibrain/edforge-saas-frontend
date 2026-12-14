import { describe, expect, it } from 'vitest'
import { sectionIssueText, sectionSaveRefusal, type SectionIssueContext } from './section-rule-messages'
import type { SectionRuleIssue } from '../types/wave1'

const t = (key: string, o?: Record<string, unknown>) => (o ? `${key} ${JSON.stringify(o)}` : key)
const ctx: SectionIssueContext = {
  identifier: '7B',
  courseName: 'Science 7',
  staffName: (id) => ({ 't-sharma': 'Sita Sharma' })[id] ?? '',
  dayName: (n) => ['Sun', 'Mon', 'Tue'][n] ?? '',
  periodName: (id) => ({ p1: 'Period 1' })[id] ?? '',
  classroomName: (id) => ({ 'eng-9b': '9B English' })[id] ?? '',
}
const issue = (over: Partial<SectionRuleIssue>) => ({ severity: 'error', message: 'server says', meta: {}, ...over }) as SectionRuleIssue
const err = (status: number, data: Record<string, unknown>) => ({ response: { status, data: { statusCode: status, ...data } } })

describe('sectionIssueText', () => {
  it('names the teacher, the other classroom and the time of a clash', () => {
    expect(
      sectionIssueText(issue({ code: 'SECTION_TEACHER_CLASH', meta: { dayOfWeek: 1, classPeriodId: 'p1', staffId: 't-sharma', sectionId: 'eng-9b' } }), t, ctx),
    ).toBe('classrooms.page.checks.teacherClash {"day":"Mon","period":"Period 1","teacher":"Sita Sharma","classroom":"9B English"}')
    expect(sectionIssueText(issue({ code: 'SECTION_ROOM_CLASH', meta: { dayOfWeek: 2, classPeriodId: 'p1', locationId: 'r', sectionId: 'eng-9b' } }), t, ctx)).toBe(
      'classrooms.page.checks.roomClash {"day":"Tue","period":"Period 1","classroom":"9B English"}',
    )
  })

  it('words every staff, meeting, date and course rule', () => {
    expect(sectionIssueText(issue({ code: 'SECTION_STAFF_DUPLICATE', meta: { staffIds: ['t-sharma'] } }), t, ctx)).toBe('classrooms.page.checks.staffDuplicate {"names":"Sita Sharma"}')
    expect(sectionIssueText(issue({ code: 'SECTION_TEACHER_OF_RECORD_REQUIRED', meta: { count: 0 } }), t, ctx)).toBe('classrooms.page.checks.teacherOfRecordRequired')
    expect(sectionIssueText(issue({ code: 'SECTION_STAFF_CONFLICT', meta: { fields: ['coTeacherIds'] } }), t, ctx)).toBe('classrooms.page.checks.staffConflict')
    expect(sectionIssueText(issue({ code: 'SECTION_MEETING_DUPLICATE', meta: { dayOfWeek: 0, classPeriodId: 'p1' } }), t, ctx)).toBe(
      'classrooms.page.checks.meetingDuplicate {"day":"Sun","period":"Period 1"}',
    )
    expect(sectionIssueText(issue({ code: 'SECTION_MEETING_NOT_SCHOOL_DAY', meta: { dayOfWeek: 2, classPeriodId: 'p1', schoolDays: [0, 1] } }), t, ctx)).toBe(
      'classrooms.page.checks.meetingNotSchoolDay {"day":"Tue","period":"Period 1"}',
    )
    expect(sectionIssueText(issue({ code: 'SECTION_EFFECTIVE_DATE_IN_FUTURE', meta: { effectiveDate: '2099-01-01' } }), t, ctx)).toBe('classrooms.page.checks.effectiveDateFuture')
    expect(sectionIssueText(issue({ code: 'SECTION_YEAR_CLOSED', meta: { academicYearId: 'y', status: 'not_found' } }), t, ctx)).toBe('classrooms.page.checks.yearNotFound')
    expect(sectionIssueText(issue({ code: 'COURSE_ARCHIVED', meta: { courseId: 'c' } }), t, ctx)).toBe('classrooms.page.checks.courseArchived {"course":"Science 7"}')
    expect(sectionIssueText(issue({ code: 'SECTION_IDENTIFIER_TAKEN', meta: { existingSectionId: 'x', suggestion: '7C' } }), t, ctx)).toBe(
      'classrooms.page.checks.identifierTaken {"identifier":"7B","suggestion":"7C"}',
    )
  })

  it('words the warnings', () => {
    expect(sectionIssueText(issue({ code: 'SECTION_MEETINGS_DIFFER_FROM_COURSE', severity: 'warning', meta: { placed: 2, periodsPerWeek: 6 } }), t, ctx)).toBe(
      'classrooms.page.checks.meetingsUnder {"placed":2,"target":6}',
    )
    expect(sectionIssueText(issue({ code: 'SECTION_TEACHER_OVERLOADED', severity: 'warning', meta: { staffId: 't-sharma', periods: 31, limit: 30 } }), t, ctx)).toBe(
      'classrooms.page.checks.loadOver {"teacher":"Sita Sharma","periods":31,"limit":30}',
    )
  })
})

describe('sectionSaveRefusal', () => {
  it('reads a rule refusal with its field', () => {
    const refusal = sectionSaveRefusal(
      err(400, { code: 'SECTION_TEACHER_CLASH', message: 'A teacher already teaches 9B English at this time.', meta: { dayOfWeek: 1, classPeriodId: 'p1', staffId: 't-sharma', sectionId: 'eng-9b' } }),
    )
    expect(refusal).toMatchObject({ kind: 'rule', issue: { code: 'SECTION_TEACHER_CLASH', field: 'meetings', meta: { staffId: 't-sharma' } } })
    expect(sectionSaveRefusal(err(400, { code: 'SECTION_PERIOD_OUTSIDE_BELL', message: 'x', meta: { bellScheduleName: 'Morning' } }))).toMatchObject({ kind: 'rule', issue: { field: 'meetings' } })
    expect(sectionIssueText(issue({ code: 'SECTION_PERIOD_OUTSIDE_BELL', meta: { bellScheduleName: 'Morning' } }), t, ctx)).toBe('classrooms.page.checks.periodOutsideBell {"bell":"Morning"}')
    expect(sectionSaveRefusal(err(400, { code: 'SECTION_ROOM_CLASH', message: 'x', meta: {} }))).toMatchObject({ kind: 'rule', issue: { field: 'locationId' } })
    expect(sectionSaveRefusal(err(400, { code: 'SECTION_EFFECTIVE_DATE_IN_FUTURE', message: 'x', meta: {} }))).toMatchObject({ kind: 'rule', issue: { field: 'effectiveDate' } })
  })

  it('reads the identifier refusal, with or without a code', () => {
    expect(sectionSaveRefusal(err(409, { code: 'SECTION_IDENTIFIER_TAKEN', message: 'x', meta: { suggestion: '7C' } }))).toMatchObject({
      kind: 'rule',
      issue: { code: 'SECTION_IDENTIFIER_TAKEN', field: 'sectionNumber' },
    })
    expect(sectionSaveRefusal(err(409, { message: "Section number '7B' already exists" }))).toMatchObject({ kind: 'rule', issue: { field: 'sectionNumber' } })
  })

  it('tells a closed classroom apart from anything else', () => {
    expect(sectionSaveRefusal(err(409, { code: 'SECTION_CLOSED', message: 'closed', meta: { sectionId: 's' } }))).toEqual({ kind: 'closed' })
    expect(sectionSaveRefusal(err(500, { message: 'boom' }))).toEqual({ kind: 'other', message: 'boom' })
  })
})
