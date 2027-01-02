import { beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { clockText } from '../../clock-text'
import { ahead, dueDays, latestScores, studentToday, testScores, type StudentPeriod } from '../model/student-today'

const at = (n: number, start: string, end: string, courseName: string): StudentPeriod => ({
  classPeriodId: `p${n}`, periodName: `Period ${n}`, startTime: start, endTime: end, sectionId: `s${n}`, sectionName: '8 B', courseName, room: `Room ${200 + n}`,
})
const periods = [
  at(1, '09:30', '10:10', 'Math'), at(2, '10:15', '10:55', 'History'), at(3, '11:00', '11:40', 'Spanish'),
  at(4, '12:15', '12:55', 'Science'), at(5, '13:00', '13:40', 'English'),
]
const bell = periods.map((p) => ({ periodId: p.classPeriodId, name: p.periodName!, startTime: p.startTime!, endTime: p.endTime!, pause: false }))

const i18n = initI18n()
const words = { t: (key: string, values?: Record<string, unknown>) => String(i18n.t(`portal:${key}`, values as never)), time: (v: string) => clockText(v, 'en'), n: (v: number) => String(v) }

describe("a student's Today", () => {
  let view: ReturnType<typeof studentToday>
  beforeAll(async () => {
    await i18n.changeLanguage('en')
    view = studentToday({ periods, bell, teachers: new Map([['s3', 'Brenda Shepherd']]), now: '10:48', words })
  })

  it('leads with the next class', () => {
    expect(view.card).toEqual({ eyebrow: 'Next · in 12 minutes', title: 'Spanish', line: '11:00 AM · Period 3 · Room 203 · Brenda Shepherd' })
  })

  it('lists the last class done, the one on now and the next two', () => {
    expect(view.day?.rows.map((r) => [r.title, r.per, r.sub.startsWith('Done')])).toEqual([
      ['Math', 'Period 1', true], ['History', 'Now', false], ['Spanish', 'Period 3', false], ['Science', 'Period 4', false],
    ])
    expect(view.day?.summary).toBe('5 classes today, 1 done.')
    expect(view.day?.more).toBe(1)
  })

  it('has no next class after the last one', () => {
    expect(studentToday({ periods, bell, teachers: new Map(), now: '14:00', words }).card).toBeNull()
  })

  it('groups what is due by day, within a week', () => {
    const work = [
      { id: 'a', title: 'Lab write-up', due: '2027-02-11' }, { id: 'b', title: 'Reading, chapter 7', due: '2027-02-11' },
      { id: 'c', title: 'Already due', due: '2027-02-10' }, { id: 'd', title: 'Next month', due: '2027-03-11' },
    ]
    expect(dueDays(work, '2027-02-10', words)).toEqual([{ date: '2027-02-11', title: '2 assignments are due', sub: 'Lab write-up · Reading, chapter 7' }])
  })
})

describe("the rest of a student's day", () => {
  it('holds every class in order, earlier ones too, behind the four shown', () => {
    const late = studentToday({ periods, bell, teachers: new Map(), now: '13:10', words })
    expect(late.day?.rows).toHaveLength(2)
    expect(late.day?.all.map((r) => r.title)).toEqual(['Math', 'History', 'Spanish', 'Science', 'English'])
    expect(late.day?.more).toBe(3)
  })
})

describe('latest scores', () => {
  const mark = { termId: 't1', isFinal: true }
  const dayOf = (at: string) => at.slice(0, 10)

  it('shows the two newest final marks and never one still being worked on', () => {
    const rows = latestScores(
      [
        { ...mark, courseId: 'a', courseName: 'Art', letterGrade: 'B', publishedAt: '2026-12-10T12:00:00Z' },
        { ...mark, courseId: 'm', courseName: 'Math', numericGrade: 91.4, publishedAt: '2026-12-18T12:00:00Z' },
        { ...mark, courseId: 's', courseName: 'Science', letterGrade: 'A', publishedAt: '2026-12-17T12:00:00Z' },
        { ...mark, courseId: 'e', courseName: 'English', letterGrade: 'C', isFinal: false, publishedAt: '2027-02-01T12:00:00Z' },
      ],
      dayOf,
    )
    expect(rows.map((r) => [r.title, r.value, r.day])).toEqual([['Math', '91%', '2026-12-18'], ['Science', 'A', '2026-12-17']])
  })

  it('leaves out a final row that carries no mark', () => {
    expect(latestScores([{ ...mark, courseId: 'a', courseName: 'Art', numericGrade: null }], dayOf)).toEqual([])
  })
})

describe('shared scores and the days ahead', () => {
  const day = (at: string) => at.slice(0, 10)
  const score = (name: string, over: object = {}) => ({ sectionId: 's3', assignmentId: name, sharedAt: '2027-02-08T15:00:00Z', name, date: '2027-02-08', earnedPoints: 18, possiblePoints: 20, ...over })

  it('lists the two shared last as points, by teacher and day, leaving out ones with none', () => {
    const got = testScores([score('Excused', { isExcused: true }), score('Old', { sharedAt: '2027-02-01T15:00:00Z', date: '2027-01-29' }), score('Quiz'), score('Listening', { sharedAt: '2027-02-09T15:00:00Z', date: '2027-02-05' })], new Map([['s3', 'Brenda Shepherd']]), '2027-02-10', 'en', words, day)
    expect(got.rows.map((r) => [r.title, r.sub, r.value])).toEqual([['Listening', 'Brenda Shepherd · Feb 5', '18 of 20'], ['Quiz', 'Brenda Shepherd · Monday', '18 of 20']])
    expect(got.thisWeek).toBe(true)
  })

  const exam = (date: string, grade: string) => ({ date, events: [{ eventType: 'exam_window', description: `Exams, Grade ${grade}`, startTime: '13:00', gradeLevelScope: [grade] }] })

  it('counts the next seven days and names the first exam day for their grade', () => {
    expect(ahead([exam('2027-02-12', '8'), exam('2027-02-12', '9'), exam('2027-02-08', '6')], '2027-02-10', '10:48', '8')).toEqual({ count: 2, exam: { date: '2027-02-12', title: 'Exams, Grade 8', start: '13:00' } })
  })

  it('never says an exam period already on begins', () => {
    expect(ahead([exam('2027-02-09', '8'), exam('2027-02-11', '8')], '2027-02-10', '10:48', '8').exam).toBeUndefined()
  })
})
