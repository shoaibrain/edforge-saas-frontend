import { describe, expect, it } from 'vitest'
import { classAverage, dayRates, needsALook, subjectTests, weekdayRates, windows, type DayMarks } from '../classProgress'

const day = (date: string, marks: Record<string, string>): DayMarks => ({ date, items: Object.entries(marks).map(([studentId, status]) => ({ studentId, status })) })
const students = [{ studentId: 'a', studentName: 'Ana' }, { studentId: 'b', studentName: 'Ben' }, { studentId: 'c', studentName: 'Cy' }]
// Mondays and Wednesdays of four weeks of February 2027.
const DAYS = [
  day('2027-02-01', { a: 'present', b: 'present', c: 'late' }),
  day('2027-02-03', { a: 'absent', b: 'present', c: 'present' }),
  day('2027-02-08', { a: 'present', b: 'present', c: 'late' }),
  day('2027-02-10', { a: 'absent', b: 'present', c: 'present' }),
  day('2027-02-15', { a: 'present', b: 'present', c: 'late' }),
  day('2027-02-17', { a: 'absent', b: 'present', c: 'present' }),
  day('2027-02-22', {}),
]
const grade = (studentId: string, scores: [string, string, number][]) => ({
  studentId, numericGrade: 0, letterGrade: '', isFinal: false, updatedAt: '',
  assignments: scores.map(([assignmentId, date, earnedPoints]) => ({ assignmentId, assignmentName: assignmentId, assignmentType: 'quiz', possiblePoints: 20, earnedPoints, gradedAt: date })),
})
const math = subjectTests('Math', [
  grade('a', [['q1', '2027-01-08', 18], ['q2', '2027-01-15', 17], ['q3', '2027-01-22', 18]]),
  grade('b', [['q1', '2027-01-08', 15], ['q2', '2027-01-15', 12], ['q3', '2027-01-22', 9]]),
])
const look = (input: Partial<Parameters<typeof needsALook>[0]> = {}) =>
  needsALook({ students, days: DAYS, subjects: [math], policy: {}, linePct: 90, lateSince: '2027-01-18', ...input })

describe('the class progress', () => {
  it('rates only the days somebody was marked, and each weekday among them', () => {
    const rates = dayRates(DAYS, {})
    expect(rates).toHaveLength(6)
    expect(weekdayRates(rates)).toEqual([{ weekday: 1, rate: 100 }, { weekday: 3, rate: 67 }])
  })

  it('names one reason per student: away with its weekday, then a falling subject, then lateness', () => {
    expect(look()).toEqual([
      { studentId: 'a', name: 'Ana', reason: { kind: 'away', days: 3, weekday: { weekday: 3, days: 3 } } },
      { studentId: 'b', name: 'Ben', reason: { kind: 'falling', subject: 'Math', percent: false, scores: [15, 12, 9] } },
      { studentId: 'c', name: 'Cy', reason: { kind: 'late', times: 3 } },
    ])
  })

  it('leaves out lateness older than the window and days away above the attendance line', () => {
    expect(look({ lateSince: '2027-02-09', linePct: 40, subjects: [] })).toEqual([])
  })

  it('averages a test over the students who have a score', () => {
    expect(math.tests.map((t) => t.id)).toEqual(['q1', 'q2', 'q3'])
    expect(classAverage(math.tests[2]!)).toBe(68)
  })

  it('cuts a term into reads the server takes', () => {
    expect(windows('2027-01-01', '2027-03-10', 62)).toEqual([
      { from: '2027-01-01', to: '2027-03-03' },
      { from: '2027-03-04', to: '2027-03-10' },
    ])
  })
})
