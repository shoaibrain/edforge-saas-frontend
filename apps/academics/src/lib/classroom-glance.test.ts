import { describe, expect, it } from 'vitest'
import {
  currentTopic,
  dayIdOf,
  findCached,
  itemsOf,
  monthAttendance,
  offersEnterMarks,
  offersTakeAttendance,
  periodToday,
  takenToday,
  termMarks,
  termExamPaper,
  examMarksSearch,
  termOf,
  timetableOf,
} from './classroom-glance'
import { meetingsOf } from './classroom-rules'
import type { ProgressPeriod } from './progress'

describe('the first frame (SH-5)', () => {
  it('reads records from an infinite list, a page or an array', () => {
    expect(itemsOf({ pages: [{ items: [1, 2] }, { items: [3] }] })).toEqual([1, 2, 3])
    expect(itemsOf({ items: ['a'] })).toEqual(['a'])
    expect(itemsOf(['x'])).toEqual(['x'])
    expect(itemsOf(undefined)).toEqual([])
  })

  it('finds the classroom in whichever cached list holds it', () => {
    const lists = [
      [['sections', 'list', { yearId: 'old' }], { pages: [{ items: [{ sectionId: 's1', sectionName: 'Old' }] }] }],
      [['sections', 'list', { yearId: 'now' }], { pages: [{ items: [{ sectionId: 's2', sectionName: 'Class 7 B' }] }] }],
    ] as const
    expect(findCached<{ sectionId: string; sectionName: string }>(lists, (s) => s.sectionId === 's2')?.sectionName).toBe('Class 7 B')
    expect(findCached<{ sectionId: string }>(lists, (s) => s.sectionId === 'nope')).toBeUndefined()
  })
})

describe('"Take attendance" in the dock', () => {
  it('knows today from the records, else from the class list’s count, else not yet', () => {
    expect(takenToday([], 5)).toBe(false)
    expect(takenToday([{}], 0)).toBe(true)
    expect(takenToday(undefined, 0)).toBe(false)
    expect(takenToday(undefined, 12)).toBe(true)
    expect(takenToday(undefined, undefined)).toBeNull()
    // With the roster size: taken only when every student on it is marked (S3-02).
    expect(takenToday([{ studentId: 'a' }, { studentId: 'b' }], undefined, 3)).toBe(false)
    expect(takenToday([{ studentId: 'a' }, { studentId: 'a' }, { studentId: 'b' }], undefined, 3)).toBe(false)
    expect(takenToday([{ studentId: 'a' }, { studentId: 'b' }, { studentId: 'c' }], undefined, 3)).toBe(true)
    expect(takenToday(undefined, 29, 30)).toBe(false)
    expect(takenToday(undefined, 30, 30)).toBe(true)
  })

  it('shows only when the person may take it, the classroom is open, and today is not marked', () => {
    expect(offersTakeAttendance({ canTake: true, closed: false, taken: false })).toBe(true)
    expect(offersTakeAttendance({ canTake: false, closed: false, taken: false })).toBe(false)
    expect(offersTakeAttendance({ canTake: true, closed: true, taken: false })).toBe(false)
    expect(offersTakeAttendance({ canTake: true, closed: false, taken: true })).toBe(false)
  })

  it('stays hidden while today is not known yet, so it never offers a roll call already taken', () => {
    expect(offersTakeAttendance({ canTake: true, closed: false, taken: null })).toBe(false)
  })
})

describe('"Enter marks" in the dock', () => {
  const open = { canEnter: true, closed: false, termId: 't3', allFinal: false, courseId: 'c1', teacherId: 'st1' }

  it('shows when the person may record marks for an open term', () => {
    expect(offersEnterMarks(open)).toBe(true)
  })

  it('hides without permission, on a closed classroom, without a term, once the term is final, or without a course or teacher', () => {
    expect(offersEnterMarks({ ...open, canEnter: false })).toBe(false)
    expect(offersEnterMarks({ ...open, closed: true })).toBe(false)
    expect(offersEnterMarks({ ...open, termId: null })).toBe(false)
    expect(offersEnterMarks({ ...open, allFinal: true })).toBe(false)
    expect(offersEnterMarks({ ...open, courseId: undefined })).toBe(false)
    expect(offersEnterMarks({ ...open, teacherId: undefined })).toBe(false)
  })
})

describe('Today', () => {
  const periods = [
    { periodId: 'p1', startTime: '10:45' },
    { periodId: 'p2', startTime: '08:30' },
  ]

  it('names the weekday of a school day', () => {
    expect(dayIdOf('2026-12-04')).toBe('fri')
    expect(dayIdOf('2026-12-06')).toBe('sun')
  })

  it('gives the earliest of today’s periods', () => {
    const meetings = [
      { dayId: 'fri', periodId: 'p1' },
      { dayId: 'fri', periodId: 'p2' },
      { dayId: 'sun', periodId: 'p1' },
    ]
    expect(periodToday(meetings, periods, 'fri')).toEqual({ kind: 'today', start: '08:30' })
    expect(periodToday(meetings, periods, 'sun')).toEqual({ kind: 'today', start: '10:45' })
    expect(periodToday(meetings, periods, 'mon')).toEqual({ kind: 'notToday' })
    expect(periodToday([], periods, 'mon')).toEqual({ kind: 'unset' })
  })

  it('reads a classroom saved with one period as meeting every school day', () => {
    const meetings = meetingsOf({ sectionId: 's', academicYearId: 'y', sectionNumber: 'B', primaryTeacherId: 't', classPeriodId: 'p1', meetings: [] }, ['sun', 'mon', 'tue', 'wed', 'thu', 'fri'])
    expect(periodToday(meetings, periods, 'fri')).toEqual({ kind: 'today', start: '10:45' })
    expect(periodToday(meetings, periods, 'sat')).toEqual({ kind: 'notToday' })
  })

  it('takes the topic of the newest published classwork, else the newest topic', () => {
    const topics = [
      { topicId: 'a', name: 'Plants', createdAt: '2026-11-01' },
      { topicId: 'b', name: 'Light and shadow', createdAt: '2026-11-20' },
    ]
    expect(
      currentTopic({
        topics,
        items: [
          { topicId: 'a', status: 'published', publishedAt: '2026-12-01' },
          { topicId: 'b', status: 'draft', updatedAt: '2026-12-03' },
        ],
      }),
    ).toBe('Plants')
    expect(currentTopic({ topics, items: [] })).toBe('Light and shadow')
    expect(currentTopic({ topics: [], items: [] })).toBeNull()
  })
})

describe('Class', () => {
  const on = (...days: string[]) => days.map((dayId) => ({ dayId, periodId: 'p1' }))

  it('reads three or more days in a row as a range', () => {
    expect(timetableOf(on('sun', 'mon', 'tue', 'wed', 'thu', 'fri'))).toEqual({ kind: 'range', from: 'sun', to: 'fri' })
  })

  it('lists days that are not in a row, or fewer than three', () => {
    expect(timetableOf(on('wed', 'sun'))).toEqual({ kind: 'days', days: ['sun', 'wed'] })
    expect(timetableOf(on('mon', 'tue'))).toEqual({ kind: 'days', days: ['mon', 'tue'] })
  })

  it('is unset with no meetings', () => {
    expect(timetableOf([])).toEqual({ kind: 'unset' })
  })
})

describe('Progress', () => {
  it('averages each student’s rate over the students with a recorded day, and counts three or more absences', () => {
    const trends = {
      a: { rate: 100, totalDays: 20, absentDays: 0 },
      b: { rate: 85, totalDays: 20, absentDays: 3 },
      c: { rate: 0, totalDays: 0, absentDays: 0 },
      gone: { rate: 10, totalDays: 20, absentDays: 18 },
    }
    expect(monthAttendance(trends, ['a', 'b', 'c'])).toEqual({ rate: 93, absent3: 1 })
  })

  it('carries how many of the school days are marked, so a rate over a few days is not read as the month', () => {
    const trends = { a: { rate: 100, totalDays: 1, absentDays: 0, expectedDays: 25, recordedDays: 1 }, b: { rate: 100, totalDays: 1, absentDays: 0, expectedDays: 25, recordedDays: 1 } }
    expect(monthAttendance(trends, ['a', 'b'])).toEqual({ rate: 100, absent3: 0, days: { recorded: 1, expected: 25 } })
  })

  it('counts the marked days from the coverage the server sends', () => {
    const trends = { a: { rate: 100, totalDays: 1, absentDays: 0, expectedDays: 26, coveragePct: 3.8 } }
    expect(monthAttendance(trends, ['a'])).toEqual({ rate: 100, absent3: 0, days: { recorded: 1, expected: 26 } })
  })

  it('has no rate before any day is recorded', () => {
    expect(monthAttendance({}, ['a'])).toEqual({ rate: null, absent3: 0 })
  })

  it('takes the Progress page’s term, or the year when the school has no terms', () => {
    const periods: ProgressPeriod[] = [
      { termId: 't2', name: 'Term 2', startDate: '2026-07-01', endDate: '2026-10-31', sequence: 2, isCurrent: false },
      { termId: 't3', name: 'Term 3', startDate: '2026-11-01', endDate: '2027-02-28', sequence: 3, isCurrent: false },
    ]
    expect(termOf(periods, '2026-12-04', 'y1')).toEqual({ id: 't3', name: 'Term 3' })
    expect(termOf([], '2026-12-04', 'y1')).toEqual({ id: 'y1', name: null })
    expect(termOf([], '2026-12-04', '')).toBeNull()
  })

  it('counts students on the roster with a mark this term, out of the roster', () => {
    const grades = [
      { studentId: 'a', termId: 't3', isFinal: false, assignments: [{ earnedPoints: 8 }] },
      { studentId: 'b', termId: 't3', isFinal: false, assignments: [{ isMissing: true }] },
      { studentId: 'c', termId: 't3', isFinal: false, assignments: [{}] },
      { studentId: 'd', termId: 't2', isFinal: true, assignments: [{ earnedPoints: 9 }] },
      { studentId: 'left', termId: 't3', isFinal: false, assignments: [{ earnedPoints: 5 }] },
    ]
    expect(termMarks(grades, 't3', ['a', 'b', 'c', 'd'])).toEqual({ entered: 2, total: 4, allFinal: false })
    expect(termMarks([], 't3', ['a'])).toEqual({ entered: 0, total: 1, allFinal: false })
  })

  it('is final once every marked student is final', () => {
    const grades = [
      { studentId: 'a', termId: 't3', isFinal: true, assignments: [{ earnedPoints: 8 }] },
      { studentId: 'b', termId: 't3', isFinal: true, assignments: [{ earnedPoints: 7 }] },
    ]
    expect(termMarks(grades, 't3', ['a', 'b']).allFinal).toBe(true)
  })
})

describe('termExamPaper', () => {
  const exams = [
    { examId: 'e1', termId: 't3', gradeLevels: ['6', '7'] },
    { examId: 'e2', termId: 't2', gradeLevels: ['7'] },
  ]
  const papers = new Map([
    ['e1', [{ examCourseId: 'ec-sci', courseId: 'c-sci' }]],
    ['e2', [{ examCourseId: 'ec-old', courseId: 'c-math' }]],
  ])

  it('finds the course paper in the term exam for the class grade', () => {
    const found = termExamPaper(exams, papers, { termId: 't3', courseId: 'c-sci', grade: '7' })
    expect(found).toEqual({ kind: 'paper', examId: 'e1', examCourseId: 'ec-sci', grade: '7' })
    expect(examMarksSearch(found as Extract<typeof found, { kind: 'paper' }>, 'sec-1')).toEqual({ tab: 'marks', paper: 'ec-sci', section: 'sec-1', grade: '7' })
  })

  it('prefers the final exam when the term has more than one', () => {
    const two = [{ examId: 'unit', termId: 't3', examType: 'unit_test' }, { examId: 'final', termId: 't3', examType: 'final' }]
    const both = new Map([
      ['unit', [{ examCourseId: 'ec-u', courseId: 'c-sci' }]],
      ['final', [{ examCourseId: 'ec-f', courseId: 'c-sci' }]],
    ])
    expect(termExamPaper(two, both, { termId: 't3', courseId: 'c-sci', grade: null })).toMatchObject({ examId: 'final' })
  })

  it('says noPaper when the term exam has none for this course, and ignores other terms', () => {
    expect(termExamPaper(exams, papers, { termId: 't3', courseId: 'c-math', grade: '7' })).toEqual({ kind: 'noPaper' })
  })

  it('says noExam when no exam covers the term and grade', () => {
    expect(termExamPaper(exams, papers, { termId: 't3', courseId: 'c-sci', grade: '9' })).toEqual({ kind: 'noExam' })
    expect(termExamPaper(exams, papers, { termId: 't1', courseId: 'c-sci', grade: '7' })).toEqual({ kind: 'noExam' })
  })

  it('waits while the exam papers are still loading', () => {
    expect(termExamPaper(exams, new Map(), { termId: 't3', courseId: 'c-sci', grade: '7' })).toBeUndefined()
  })
})
