import { describe, expect, it } from 'vitest'
import { dueDays, studentToday, type StudentPeriod } from '../model/student-today'

const at = (n: number, start: string, end: string, courseName: string): StudentPeriod => ({
  classPeriodId: `p${n}`, periodName: `Period ${n}`, startTime: start, endTime: end, sectionId: `s${n}`, sectionName: '8 B', courseName, room: `Room ${200 + n}`,
})
const periods = [
  at(1, '09:30', '10:10', 'Math'), at(2, '10:15', '10:55', 'History'), at(3, '11:00', '11:40', 'Spanish'),
  at(4, '12:15', '12:55', 'Science'), at(5, '13:00', '13:40', 'English'),
]
const bell = periods.map((p) => ({ periodId: p.classPeriodId, name: p.periodName!, startTime: p.startTime!, endTime: p.endTime!, pause: false }))

describe("a student's Today", () => {
  const view = studentToday({ periods, bell, teachers: new Map([['s3', 'Brenda Shepherd']]), now: '10:48' })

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
    expect(studentToday({ periods, bell, teachers: new Map(), now: '14:00' }).card).toBeNull()
  })

  it('groups what is due by day, within a week', () => {
    const work = [
      { id: 'a', title: 'Lab write-up', due: '2027-02-11' }, { id: 'b', title: 'Reading, chapter 7', due: '2027-02-11' },
      { id: 'c', title: 'Already due', due: '2027-02-10' }, { id: 'd', title: 'Next month', due: '2027-03-11' },
    ]
    expect(dueDays(work, '2027-02-10')).toEqual([{ date: '2027-02-11', title: '2 assignments are due', sub: 'Lab write-up · Reading, chapter 7' }])
  })
})

describe("the rest of a student's day", () => {
  it('holds every class in order, earlier ones too, behind the four shown', () => {
    const late = studentToday({ periods, bell, teachers: new Map(), now: '13:10' })
    expect(late.day?.rows).toHaveLength(2)
    expect(late.day?.all.map((r) => r.title)).toEqual(['Math', 'History', 'Spanish', 'Science', 'English'])
    expect(late.day?.more).toBe(3)
  })
})
