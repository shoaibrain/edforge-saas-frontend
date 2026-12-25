import { describe, expect, it } from 'vitest'
import type { TimetablePeriodDto } from '@edforge/types/scheduling'
import { dayPlan, daySentence, examSentence, findsLesson, periodLine } from '../school/model'
import { schoolDays, weekOf } from '../school/days'

const lesson = (cls: string, order: number, over: Partial<TimetablePeriodDto> = {}): TimetablePeriodDto => ({
  order,
  classPeriodId: `p${order}`,
  periodName: `Period ${order}`,
  startTime: `${8 + order}:00`.padStart(5, '0'),
  endTime: `${8 + order}:45`.padStart(5, '0'),
  sectionId: `${cls}-${order}`,
  sectionName: cls,
  courseName: 'Math',
  room: `Room ${cls}`,
  staff: [{ staffId: `${cls}-t`, name: `${cls} Teacher`, role: 'primary' }],
  cover: null,
  attendanceTaken: null,
  ...over,
})

describe('the day plan', () => {
  it('orders classes by grade with Kindergarten first', () => {
    const plan = dayPlan([lesson('10 A', 1), lesson('2', 1), lesson('K', 1)])
    expect(plan.classes.map((c) => c.name)).toEqual(['K', '2', '10 A'])
  })

  it('marks only what is wrong, and says it in one sentence', () => {
    const bennett = [{ staffId: 'b', name: 'Stuart Bennett', role: 'primary' as const }]
    const plan = dayPlan([
      lesson('7 B', 1),
      lesson('7 B', 2),
      lesson('7 B', 3, { room: 'Science lab', courseName: 'Science' }),
      lesson('9 A', 1, { staff: bennett }),
      lesson('9 C', 1, { staff: bennett }),
      lesson('11 B', 1, { staff: [] }),
    ])
    expect(daySentence(plan, 'Wednesday')).toBe(
      'Wednesdays: 4 classes, 6 lessons. 1 has no teacher, Stuart Bennett is in two places in Period 1, and 7 B has Science in the lab. Every other lesson is as planned.',
    )
    expect(plan.classes.find((c) => c.name === '9 A')?.lessons[0]?.exception?.word).toBe('Stuart in 2 places')
    expect(periodLine(plan, 0)).toEqual({
      text: '4 classes, 1 without a teacher, a teacher in 2 places',
      warn: true,
    })
  })

  it('is all as planned on a day with nothing wrong', () => {
    expect(daySentence(dayPlan([lesson('1', 1)]), 'Monday')).toBe('Mondays: 1 class, 1 lesson, all as planned.')
  })

  it('puts lunch after the period it follows', () => {
    const plan = dayPlan([lesson('1', 1), lesson('1', 2)], [{ start: '09:45', end: '10:00' }])
    expect(plan.lunch).toEqual({ after: 0, start: '09:45', end: '10:00' })
  })

  it('finds by teacher, class or room', () => {
    const l = dayPlan([lesson('1', 1)]).classes[0].lessons[0]!
    expect(findsLesson('teacher', '1', l)).toBe(true)
    expect(findsLesson('room 1', '1', l)).toBe(true)
    expect(findsLesson('', '1', l)).toBe(false)
  })
})

describe('the school week', () => {
  it('is the week around today, Monday to Friday until the calendar is read', () => {
    expect(schoolDays(weekOf('2027-02-10'), null).map((d) => d.name)).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'])
  })

  it('takes the school’s own days, Sunday included', () => {
    expect(schoolDays(weekOf('2027-02-10'), ['2027-02-12', '2027-02-13']).map((d) => d.date)[0]).toBe('2027-02-07')
  })

  it('looks ahead at a weekend', () => {
    expect(weekOf('2027-02-13')[1]).toBe('2027-02-15')
  })
})

describe('an exam day', () => {
  const paper = { date: '2027-02-12', grades: ['10'], start: '10:00', end: '13:00', subject: 'English' }

  it('gives the exam the periods the paper covers by half or more', () => {
    const times = [
      ['09:30', '10:15'],
      ['10:15', '11:00'],
      ['13:00', '13:45'],
    ]
    const day = times.map(([startTime, endTime], i) => ({ ...lesson('10 A', i + 1), startTime, endTime }))
    const plan = dayPlan(day, [], [paper])
    expect(plan.classes[0].lessons.map((l) => l?.exception?.kind)).toEqual([undefined, 'exam', undefined])
  })

  it('says who sits what, and when', () => {
    const day = [{ ...lesson('10 A', 1), startTime: '10:15', endTime: '11:00' }]
    const sittings = [paper, { ...paper, grades: ['9'] }]
    expect(examSentence(sittings, dayPlan(day, [], sittings), 'Friday, Feb 12', { name: 'Winter term exams', first: true })).toBe(
      'Friday, Feb 12: Winter term exams begin. Grades 9 to 10 sit English at 10:00 AM in place of Period 1. Every other lesson is as planned.',
    )
  })
})
