import { describe, expect, it } from 'vitest'
import {
  asPercentSeries,
  buildPeopleRows,
  classroomName,
  DEFAULT_THRESHOLDS,
  filterPeople,
  firstName,
  gradeCounts,
  latestByStudent,
  primaryGuardian,
  sortPeople,
  sparkPoints,
  summarizePeople,
  type PeopleRosterEntry,
} from './people-insights'

const roster: PeopleRosterEntry[] = [
  { studentId: 'a', studentName: 'Aafrin Khatun', studentNumber: 'DPPSW-2026-00019', currentGradeLevel: '1', enrolledAt: '2026-05-17T01:23:12Z' },
  { studentId: 'b', studentName: 'Aashiya Khatun', studentNumber: 'DPPSW-2026-00088', currentGradeLevel: 'ECD', enrolledAt: '2026-05-12T16:04:08Z' },
  { studentId: 'c', studentName: 'Bikash Gurung', studentNumber: 'DPPSW-2026-00226', currentGradeLevel: '7', enrolledAt: '2026-05-17T01:23:23Z' },
  { studentId: 'd', studentName: 'Chandan Gurung', studentNumber: 'DPPSW-2026-00207', currentGradeLevel: '7', enrolledAt: '2026-06-01T00:00:00Z' },
]
const thresholds = { atRiskPct: 90, passMark: 40, minDays: 5 }

const build = (over: Partial<Parameters<typeof buildPeopleRows>[0]> = {}) =>
  buildPeopleRows({
    roster,
    trends: {
      a: { rate: 97, series: [100, 95, 96], trend: 'stable', totalDays: 22, absentDays: 1 },
      b: { rate: 84, series: [0.9, 0.8, 0.85], trend: 'declining', totalDays: 22, absentDays: 4 },
      c: { rate: 60, series: [60], trend: 'stable', totalDays: 3, absentDays: 1 },
    },
    today: [
      { studentId: 'a', status: 'present' },
      { studentId: 'b', status: 'absent' },
      { studentId: 'c', status: 'half_day' },
      { studentId: 'd', status: 'remote' },
    ],
    grades: [
      { studentId: 'a', numericGrade: 74.4, letterGrade: 'B+', updatedAt: '2026-06-01' },
      { studentId: 'b', numericGrade: 50, letterGrade: 'C', updatedAt: '2026-05-01' },
      { studentId: 'b', numericGrade: 35, letterGrade: 'D', updatedAt: '2026-07-01' },
    ],
    courseGrades: ['7'],
    thresholds,
    ...over,
  })

describe('buildPeopleRows', () => {
  it('merges roster, trends, today and the latest grade per student', () => {
    const [a, b, c, d] = build()
    expect(a).toMatchObject({ name: 'Aafrin Khatun', number: 'DPPSW-2026-00019', grade: '1', today: 'present', mark: { percent: 74, letter: 'B+' } })
    expect(b.mark).toEqual({ percent: 35, letter: 'D' })
    expect(b.attendance?.series).toEqual([90, 80, 85])
    expect(c.today).toBe('partial')
    expect(d).toMatchObject({ today: 'present', attendance: null, mark: null })
  })

  it('flags low attendance only with enough recorded days', () => {
    const [a, b, c] = build()
    expect(a.lowAttendance).toBe(false)
    expect(b.lowAttendance).toBe(true)
    expect(c.lowAttendance).toBe(false)
  })

  it('flags below the pass mark only when the policy gives one', () => {
    expect(build()[1].belowPass).toBe(true)
    expect(build({ thresholds: DEFAULT_THRESHOLDS })[1].belowPass).toBe(false)
  })

  it('matches grades against the course, and says unknown when the course has none', () => {
    const rows = build()
    expect(rows.map((r) => r.inCourseGrades)).toEqual([false, false, true, true])
    expect(build({ courseGrades: [] })[0].inCourseGrades).toBeNull()
  })

  it('counts the action flags into needs', () => {
    expect(build()[1].needs).toBe(3)
    expect(build()[0].needs).toBe(0)
  })
})

describe('summarizePeople', () => {
  it('counts what the ribbon and banner show', () => {
    expect(summarizePeople(build(), true)).toEqual({ total: 4, todayTaken: true, present: 2, missingToday: 2, lowAttendance: 1, belowPass: 1, outsideGrades: 2 })
  })
})

describe('filterPeople and sortPeople', () => {
  const rows = build()

  it('filters by focus, grade and search', () => {
    expect(filterPeople(rows, { focus: 'today' }).map((r) => r.studentId)).toEqual(['b', 'c'])
    expect(filterPeople(rows, { focus: 'attendance' }).map((r) => r.studentId)).toEqual(['b'])
    expect(filterPeople(rows, { focus: 'marks' }).map((r) => r.studentId)).toEqual(['b'])
    expect(filterPeople(rows, { focus: 'grade' }).map((r) => r.studentId)).toEqual(['a', 'b'])
    expect(filterPeople(rows, { grade: '7' }).map((r) => r.studentId)).toEqual(['c', 'd'])
    expect(filterPeople(rows, { search: '00207' }).map((r) => r.studentId)).toEqual(['d'])
    expect(filterPeople(rows, { search: 'gurung' })).toHaveLength(2)
  })

  it('sorts needs first, then by name, attendance, marks or newest', () => {
    expect(sortPeople(rows, 'needs')[0].studentId).toBe('b')
    expect(sortPeople(rows, 'name').map((r) => r.studentId)).toEqual(['a', 'b', 'c', 'd'])
    expect(sortPeople(rows, 'attendance').map((r) => r.studentId)).toEqual(['c', 'b', 'a', 'd'])
    expect(sortPeople(rows, 'marks').map((r) => r.studentId)).toEqual(['b', 'a', 'c', 'd'])
    expect(sortPeople(rows, 'newest')[0].studentId).toBe('d')
  })
})

describe('helpers', () => {
  it('lists grades pre-primary first, then by number', () => {
    expect(gradeCounts(build())).toEqual([{ grade: 'ECD', count: 1 }, { grade: '1', count: 1 }, { grade: '7', count: 2 }])
  })

  it('reads series as percentages and draws spark points inside the box', () => {
    expect(asPercentSeries([0.5, 1])).toEqual([50, 100])
    expect(asPercentSeries([50, 100])).toEqual([50, 100])
    expect(sparkPoints([])).toBe('')
    expect(sparkPoints([100, 50])).toBe('2.0,2.0 54.0,16.0')
  })
})

describe('student panel helpers', () => {
  it('lists graded items from the latest record, newest first, skipping ungraded ones', () => {
    const [row] = buildPeopleRows({
      roster: [roster[0]],
      trends: {},
      today: [],
      grades: [
        { studentId: 'a', numericGrade: 60, letterGrade: 'C', updatedAt: '2026-05-01', assignments: [{ assignmentId: 'old', assignmentName: 'Old quiz', possiblePoints: 10, earnedPoints: 6, gradedAt: '2026-05-01' }] },
        {
          studentId: 'a',
          numericGrade: 74,
          letterGrade: 'B+',
          updatedAt: '2026-06-01',
          assignments: [
            { assignmentId: 'q5', assignmentName: 'Chapter 5 Quiz', possiblePoints: 20, earnedPoints: 15, gradedAt: '2026-05-20' },
            { assignmentId: 'hw', assignmentName: 'Homework 3', possiblePoints: 10, gradedAt: '2026-05-25' },
            { assignmentId: 'ex', assignmentName: 'First Term Exam', possiblePoints: 100, earnedPoints: 70, gradedAt: '2026-05-30' },
          ],
        },
      ],
      courseGrades: [],
      thresholds,
    })
    expect(row.markItems.map((i) => i.name)).toEqual(['First Term Exam', 'Chapter 5 Quiz'])
    expect(row.markItems[0]).toMatchObject({ earned: 70, possible: 100 })
  })

  it('names other classrooms without the "Section " prefix or a doubled course', () => {
    expect(classroomName('English', 'Section Grade 6 English A')).toBe('Grade 6 English A')
    expect(classroomName('Science 7', 'Section 7A')).toBe('Science 7 7A')
    expect(classroomName('Nepali', 'Grade 2 Section A')).toBe('Nepali Grade 2 Section A')
    expect(classroomName(undefined, 'Section B')).toBe('B')
  })

  it('picks the primary guardian, else the first, and a first name', () => {
    expect(primaryGuardian([{ id: 1 }, { id: 2, isPrimary: true }])).toEqual({ id: 2, isPrimary: true })
    expect(primaryGuardian([{ id: 1, isPrimary: false }, { id: 2, isPrimary: false }])).toEqual({ id: 1, isPrimary: false })
    expect(primaryGuardian(undefined)).toBeNull()
    expect(firstName('Aashiya Khatun')).toBe('Aashiya')
  })
})

describe('latestByStudent', () => {
  it('keeps one record per student, the most recent', () => {
    const latest = latestByStudent([
      { studentId: 'a', updatedAt: '2026-05-01', n: 1 },
      { studentId: 'a', updatedAt: '2026-06-01', n: 2 },
      { studentId: 'b', updatedAt: '2026-04-01', n: 3 },
    ])
    expect([...latest.values()].map((g) => g.n)).toEqual([2, 3])
  })
})
