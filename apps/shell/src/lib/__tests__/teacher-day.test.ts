import { describe, expect, it } from 'vitest'
import { clockIn, shortClock, teacherDay, weekdayOf, type DayPeriod, type DaySection, type RollState } from '../teacher-day'

const period = (periodId: string, startTime: string, endTime: string, periodType = 'instructional', classPeriodName = periodId): DayPeriod => ({
  periodId,
  classPeriodName,
  startTime,
  endTime,
  periodType,
})

const periods = [
  period('p1', '10:00', '10:45'),
  period('p2', '10:45', '11:30'),
  period('p3', '11:30', '12:15'),
  period('lunch', '12:15', '13:15', 'lunch', 'Lunch'),
  period('p5', '13:15', '14:00'),
  period('p6', '14:00', '14:45'),
  period('p7', '14:45', '15:30'),
]

// Sunday is 0: the timetable below meets on Monday (1).
const sections: DaySection[] = [
  { sectionId: '6a', name: 'Class 6 A', subject: 'English', room: '8', classPeriodId: 'p1' },
  { sectionId: '7b', name: 'Class 7 B', subject: 'Science', room: '12', meetings: [{ dayOfWeek: 1, classPeriodId: 'p2' }, { dayOfWeek: 3, classPeriodId: 'p2' }] },
  { sectionId: '8a', name: 'Class 8 A', subject: 'Maths', room: '4', meetings: [{ dayOfWeek: 1, classPeriodId: 'p3' }] },
  { sectionId: '7a', name: 'Class 7 A', subject: 'Science', room: 'Lab', meetings: [{ dayOfWeek: 1, classPeriodId: 'p6' }] },
]

const roll = new Map<string, RollState>([['6a', 'taken'], ['7b', 'pending'], ['8a', 'pending'], ['7a', 'pending']])

describe("a teacher's day (board T3)", () => {
  it('lists the classes in timetable order with lunch and the free period between them, and nothing after the last class', () => {
    const day = teacherDay({ periods, sections, weekday: 1, now: '10:50', roll })!
    expect(day.rows.map((r) => (r.kind === 'class' ? r.name : r.name))).toEqual(['Class 6 A', 'Class 7 B', 'Class 8 A', 'Lunch', 'p5', 'Class 7 A'])
    expect(day.rows.map((r) => r.kind)).toEqual(['class', 'class', 'class', 'break', 'free', 'class'])
    expect(day.classes).toBe(4)
    expect(day.nextFree).toBe('13:15')
    expect(day.lastEnd).toBe('14:45')
  })

  it('a class meets only on its days; an empty meetings list means its period every day', () => {
    const day = teacherDay({ periods, sections, weekday: 2, now: '09:00', roll })!
    expect(day.rows.filter((r) => r.kind === 'class').map((r) => r.kind === 'class' && r.sectionId)).toEqual(['6a'])
  })

  it('marks the class on now as next, a taken class as taken, and a class that ended unmarked as not taken', () => {
    const day = teacherDay({ periods, sections, weekday: 1, now: '11:40', roll })!
    const pills = Object.fromEntries(day.rows.flatMap((r) => (r.kind === 'class' ? [[r.sectionId, r.pill]] : [])))
    expect(pills).toEqual({ '6a': 'taken', '7b': 'notTaken', '8a': 'next', '7a': null })
    expect(day.next?.sectionId).toBe('8a')
    expect(day.rows.find((r) => r.kind === 'class' && r.sectionId === '6a')?.done).toBe(true)
  })

  it('after the last class, up next is the first class still to mark', () => {
    const day = teacherDay({ periods, sections, weekday: 1, now: '16:00', roll })!
    expect(day.next?.sectionId).toBe('7b')
    expect(day.nextFree).toBeNull()
  })

  it('has no day without periods, or when no classroom names its period', () => {
    expect(teacherDay({ periods: [], sections, weekday: 1, now: '10:00', roll })).toBeNull()
    expect(teacherDay({ periods, sections: [{ sectionId: 'x', name: 'X', subject: null, room: null }], weekday: 1, now: '10:00', roll })).toBeNull()
  })

  it('a known timetable with no class today has none', () => {
    const day = teacherDay({ periods, sections: [sections[1]], weekday: 5, now: '10:00', roll })
    expect(day).toEqual({ rows: [], classes: 0, next: null, nextFree: null, lastEnd: null })
  })
})

describe('clock times', () => {
  it('reads the 12-hour clock without the day half, as the time column shows it', () => {
    expect(shortClock('13:15')).toBe('1:15')
    expect(shortClock('10:00')).toBe('10:00')
    expect(shortClock('00:30')).toBe('12:30')
    expect(shortClock('12:15:00')).toBe('12:15')
  })

  it("an instant's time in the school's zone, and the weekday of a school day", () => {
    expect(clockIn('Asia/Kathmandu', new Date('2026-12-04T04:30:00Z'))).toBe('10:15')
    expect(weekdayOf('2026-12-06')).toBe(0)
  })
})
