import { beforeAll, describe, expect, it } from 'vitest'
import { initI18n } from '@edforge/i18n'
import { clockText } from '../../clock-text'
import { dueDays, latestScores, studentToday, type StudentPeriod } from '../model/student-today'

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
