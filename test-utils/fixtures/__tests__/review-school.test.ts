/**
 * Self-check for the review school: the invariants the approved Academics
 * design and plan state, and every API row parsed by the matching
 * @aibrains/shared-types schema, so a fixture that drifts from the contract fails here.
 */

import { describe, expect, it } from 'vitest'
import {
  courseListResponseSchema,
  enrollmentListResponseSchema,
  examCourseListResponseSchema,
  examListResponseSchema,
  examScoreListResponseSchema,
  locationResponseSchema,
  resultCardResponseSchema,
  sectionAttendanceListResponseSchema,
  sectionListResponseSchema,
  sectionRosterResponseSchema,
  sectionsSummaryResponseSchema,
  studentListResponseSchema,
  studentResponseSchema,
  attendanceOverviewResponseSchema,
  dailyAttendanceSummarySchema,
} from '@aibrains/shared-types'
import {
  className,
  classTitle,
  groupClasses,
  groupLine,
  REVIEW_COURSES,
  REVIEW_EXAMS,
  REVIEW_EXAMS_BIG,
  REVIEW_FACTS,
  REVIEW_GRADES,
  REVIEW_PERSONAS,
  REVIEW_SCHOOL,
  REVIEW_SCHOOL_BIG,
  SECOND_TERMINAL_PAPERS,
  sectionByClass,
  studentsOf,
  teachingOf,
  TEACHER_CLASSES,
  UNIT_TEST_2_PAPERS,
} from '../review-school'
import {
  attendanceOverview,
  courseDto,
  dailySummary,
  enrollmentDto,
  examCourseDto,
  examDto,
  examScoreDtos,
  locationDto,
  resultCardDtos,
  rosterDto,
  sectionAttendanceDto,
  sectionDto,
  sectionsSummary,
  studentDto,
  studentListItem,
  subjectSectionDtos,
} from '../review-school-api'

const sum = (xs: readonly number[]) => xs.reduce((a, b) => a + b, 0)
const S = REVIEW_SCHOOL
const cls = (g: string, s: string) => sectionByClass(S, g, s)

describe('review school: grades, sections, students', () => {
  it('has 13 grades, 18 sections and 438 students that add up', () => {
    expect(REVIEW_GRADES).toHaveLength(REVIEW_FACTS.grades)
    expect(S.sections).toHaveLength(REVIEW_FACTS.sections)
    expect(S.students).toHaveLength(REVIEW_FACTS.students)
    expect(sum(S.sections.map((s) => s.students))).toBe(438)
    expect(new Set(S.students.map((s) => s.id)).size).toBe(438)
    expect(new Set(S.students.map((s) => s.studentNumber)).size).toBe(438)
    for (const s of S.sections) expect(studentsOf(S, s)).toHaveLength(s.students)
  })

  it('names a class by grade and section, never a flat label', () => {
    expect(className(cls('9', 'A'))).toBe('Grade 9')
    expect(className(cls('LKG', 'A'))).toBe('LKG')
    expect(className(cls('7', 'B'))).toBe('7 B')
    expect(classTitle(cls('7', 'B'))).toBe('Grade 7 B')
    expect(className(cls('7', 'B'), 'ne')).toBe('७ ख')
    expect(className(cls('9', 'A'), 'ne')).toBe('कक्षा ९')
    const multi = S.sections.filter((s) => !s.single).map((s) => s.grade.key)
    expect([...new Set(multi)]).toEqual(['1', '2', '3', '4', '7'])
    expect(new Set(S.sections.map((s) => className(s))).size).toBe(18)
  })

  it('groups Nursery, LKG and UKG as Pre-primary and counts per grade', () => {
    const groups = groupClasses(S.sections)
    expect(groups.map((g) => g.key)).toEqual(['pre', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10'])
    expect(groups[0].sections.map((s) => s.grade.key)).toEqual(['Nursery', 'LKG', 'UKG'])
    expect(sum(groups.map((g) => g.students))).toBe(438)
    expect(groupLine(groups.find((g) => g.key === '4')!)).toBe('Grade 4 · 2 sections · 53 students · 1 not marked')
  })

  it('has the named facts: 4 B and 7 B unmarked, Grade 9 without a class teacher, Sita Gurung in 7 B', () => {
    expect(S.sections.filter((s) => !s.marked).map((s) => className(s))).toEqual(['4 B', '7 B'])
    expect(S.sections.filter((s) => s.marked)).toHaveLength(REVIEW_FACTS.sectionsMarkedToday)
    expect(cls('4', 'B').teacher?.en).toBe('Nabin Rai')
    expect(S.sections.filter((s) => !s.teacher).map((s) => className(s))).toEqual(['Grade 9'])
    const b7 = cls('7', 'B')
    expect(b7.teacher?.en).toBe('Sita Gurung')
    expect([b7.room.en, b7.students, b7.capacity]).toEqual(['Room 207', 36, 40])
    expect(S.sections.every((s) => s.students <= s.capacity)).toBe(true)
  })

  it('has Sita Gurung teaching Science in 7 A, 7 B and Grade 8, and nothing else', () => {
    const sita = teachingOf(S.sections).filter((t) => t.teacher.key === 'sita')
    expect(sita.map((t) => `${t.gradeKey}${t.section}:${t.subject}`)).toEqual(['7A:Science', '7B:Science', '8A:Science'])
    const mine = TEACHER_CLASSES.map(([g, s]) => cls(g, s).students)
    expect(sum(mine)).toBe(REVIEW_FACTS.teacherStudents)
  })

  it('names students from the design pools, with the two long names, and the preset counts', () => {
    const first = studentsOf(S, cls('7', 'A'))
    expect(first[3].fullName).toBe('Purna Bahadur Gurung Tamang')
    expect(first[8].fullName).toBe('Shreya Laxmi Shrestha Bajracharya')
    expect(S.students.filter((s) => s.state === 'review')).toHaveLength(4)
    expect(S.students.filter((s) => s.state === 'left')).toHaveLength(3)
    expect(S.students.filter((s) => s.attendancePct < 80)).toHaveLength(REVIEW_FACTS.absent5Plus)
    expect(studentsOf(S, cls('7', 'B'))[0].guardian.name).toBe('Mina Thapa')
    expect(studentsOf(S, cls('7', 'B'))[0].fullName).toBe('Aarav Thapa')
    expect(S.students.every((s) => s.guardian.name && s.dateOfBirth)).toBe(true)
  })

  it('has the personas of the review', () => {
    expect(Object.keys(REVIEW_PERSONAS)).toHaveLength(10)
    expect(REVIEW_PERSONAS.teacher.en).toBe('Sita Gurung')
    expect(REVIEW_PERSONAS.principal.en).toBe('Ramesh Koirala')
  })

  it('scales to the big variant at 2,412 students without losing a section', () => {
    expect(REVIEW_SCHOOL_BIG.students).toHaveLength(REVIEW_FACTS.studentsBig)
    expect(REVIEW_SCHOOL_BIG.sections).toHaveLength(18)
    expect(sum(REVIEW_SCHOOL_BIG.sections.map((s) => s.students))).toBe(2412)
    expect(REVIEW_SCHOOL_BIG.sections.every((s) => s.students <= s.capacity)).toBe(true)
    expect(REVIEW_SCHOOL_BIG.students.filter((s) => s.attendancePct < 80)).toHaveLength(REVIEW_FACTS.absent5PlusBig)
    expect(REVIEW_SCHOOL_BIG.sections.filter((s) => !s.marked)).toHaveLength(2)
  })

  it('splits the design shifts: Grades 1 to 5 are 228 in 9 rooms, Grades 6 to 9 are 143 in 5', () => {
    const band = (from: number, to: number) => S.sections.filter((s) => +s.grade.key >= from && +s.grade.key <= to)
    expect([sum(band(1, 5).map((s) => s.students)), band(1, 5).length]).toEqual([228, 9])
    expect([sum(band(6, 9).map((s) => s.students)), band(6, 9).length]).toEqual([143, 5])
  })
})

describe('review school: curriculum and exams', () => {
  it('has 42 courses, 3 without a teacher', () => {
    expect(REVIEW_COURSES).toHaveLength(REVIEW_FACTS.courses)
    expect(REVIEW_COURSES.filter((c) => !c.teacher)).toHaveLength(REVIEW_FACTS.coursesWithoutTeacher)
  })

  it('has the Second terminal exam: 31 papers over 9 grades, 27 with a setter, the four overview names without', () => {
    expect(SECOND_TERMINAL_PAPERS).toHaveLength(31)
    expect(new Set(SECOND_TERMINAL_PAPERS.map((p) => p.gradeKey)).size).toBe(9)
    expect(SECOND_TERMINAL_PAPERS.filter((p) => p.setter)).toHaveLength(REVIEW_FACTS.papersWithSetter)
    expect(SECOND_TERMINAL_PAPERS.filter((p) => !p.setter).map((p) => `${p.gradeKey} ${p.subject}`)).toEqual(['6 Science', '7 Mathematics', '8 Nepali', '8 Science'])
  })

  it('keeps the exam off 8 Poush (Wednesday), 10 Poush (Christmas) and 11 Poush (Saturday)', () => {
    const dates = new Set(SECOND_TERMINAL_PAPERS.map((p) => p.date))
    expect([...dates].sort()).toEqual(['2026-12-20', '2026-12-21', '2026-12-22', '2026-12-24', '2026-12-27'])
    for (const d of ['2026-12-23', '2026-12-25', '2026-12-26']) expect(dates.has(d)).toBe(false)
    expect(new Date('2026-12-23T00:00:00Z').getUTCDay()).toBe(3)
  })

  it('lists 6 exams, and 17 in the big list', () => {
    expect(REVIEW_EXAMS).toHaveLength(6)
    expect(REVIEW_EXAMS_BIG).toHaveLength(17)
    expect(UNIT_TEST_2_PAPERS).toHaveLength(18)
  })
})

describe('review school: every API row parses with its shared-types schema', () => {
  it('students, sections, locations, enrollments', () => {
    expect(() => S.students.slice(0, 80).forEach((s) => studentResponseSchema.parse(studentDto(s)))).not.toThrow()
    studentListResponseSchema.parse({ items: S.students.map((s) => studentListItem(S, s)), hasMore: false })
    sectionListResponseSchema.parse({ items: S.sections.map((s) => sectionDto(s)), hasMore: false })
    sectionListResponseSchema.parse({ items: subjectSectionDtos(S), hasMore: false })
    S.sections.forEach((s) => locationResponseSchema.parse(locationDto(s)))
    enrollmentListResponseSchema.parse({ items: S.students.map((s) => enrollmentDto(s)), hasMore: false })
  })

  it('sections carry grade, section, capacity, room and teacher', () => {
    const b7 = sectionDto(cls('7', 'B'))
    expect(b7).toMatchObject({ gradeLevel: '7', sectionName: 'B', maxEnrollment: 40, currentEnrollment: 36, locationRoomNumber: 'Room 207', primaryTeacherId: S.sections[14].teacher?.id, coTeacherIds: [] })
    expect(locationDto(cls('7', 'B')).buildingName).toBe('Block 2')
    expect(sectionDto(cls('9', 'A')).primaryTeacherId).toBeUndefined()
  })

  it('rosters, attendance and summaries', () => {
    S.sections.forEach((s) => {
      sectionRosterResponseSchema.parse(rosterDto(S, s))
      sectionAttendanceListResponseSchema.parse(sectionAttendanceDto(S, s))
    })
    expect(sectionAttendanceDto(S, cls('7', 'B')).items).toHaveLength(0)
    expect(sectionAttendanceDto(S, cls('8', 'A')).items.filter((r) => r.status === 'absent')).toHaveLength(2)
    sectionsSummaryResponseSchema.parse(sectionsSummary(S))
    dailyAttendanceSummarySchema.parse(dailySummary(S))
    attendanceOverviewResponseSchema.parse(attendanceOverview(S))
    const today = dailySummary(S)
    expect(today.totalRecorded).toBe(438 - 26 - 36)
    expect((today.present ?? 0) + (today.absent ?? 0)).toBe(today.totalRecorded)
  })

  it('courses, exams, papers, scores and result cards', () => {
    courseListResponseSchema.parse({ items: REVIEW_COURSES.map(courseDto), hasMore: false })
    examListResponseSchema.parse({ items: REVIEW_EXAMS_BIG.map((e) => examDto(e)), hasMore: false })
    examCourseListResponseSchema.parse({ items: SECOND_TERMINAL_PAPERS.map((p) => examCourseDto(p, S)), hasMore: false })
    const science8 = UNIT_TEST_2_PAPERS.find((p) => p.gradeKey === '8' && p.subject === 'Science')!
    const scores = examScoreDtos(S, science8, cls('8', 'A'), 12)
    examScoreListResponseSchema.parse({ items: scores, hasMore: false })
    expect(scores).toHaveLength(12)
    const cards = resultCardDtos(S, 'draft')
    expect(cards).toHaveLength(36)
    cards.forEach((c) => resultCardResponseSchema.parse(c))
    expect(sum(cards.map((c) => c.courseScores.length))).toBe(179)
  })
})
