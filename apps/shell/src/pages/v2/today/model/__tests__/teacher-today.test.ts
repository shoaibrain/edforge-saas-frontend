import { describe, expect, it } from 'vitest'
import type { DayClassPeriod } from '../leader-items'
import { shownSections, teacherToday, type BellSlot, type ClassAttendance } from '../teacher-today'

const BELL: BellSlot[] = [
  ['p1', 'Period 1', '09:30', '10:15'], ['p2', 'Period 2', '10:15', '11:00'], ['p3', 'Period 3', '11:00', '11:45'], ['lunch', 'Lunch', '11:45', '12:15'],
  ['p4', 'Period 4', '12:15', '13:00'], ['p5', 'Period 5', '13:00', '13:45'], ['p6', 'Period 6', '13:45', '14:30'], ['p7', 'Period 7', '14:30', '15:15'], ['p8', 'Period 8', '15:15', '16:00'],
].map(([periodId, name, startTime, endTime]) => ({ periodId, name, startTime, endTime, pause: periodId === 'lunch' }))
const at = (id: string) => BELL.find((b) => b.periodId === id)!
const cls = (id: string, sectionId: string, sectionName: string, courseName: string, room: string): DayClassPeriod => ({
  classPeriodId: id, periodName: at(id).name, startTime: at(id).startTime, endTime: at(id).endTime, sectionId, sectionName, courseName, room, staff: [], cover: null,
})
const MINE = [
  cls('p1', '8b', 'Grade 8 B', 'Math', 'Room 203'), cls('p2', '10a', 'Grade 10 A', 'Math', 'Room 208'), cls('p3', '9b', 'Grade 9 B', 'Math', 'Room 206'),
  cls('p5', '11a', 'Grade 11 A', 'Math', 'Room 302'), cls('p7', '8a', 'Grade 8 A', 'Science', 'Room 202'),
]
const ATT = new Map<string, ClassAttendance>([
  ['8b', { studentCount: 15, state: 'complete', inCount: 13 }], ['10a', { studentCount: 18, state: 'complete', inCount: 17 }],
  ['9b', { studentCount: 17, state: 'not_started' }], ['11a', { studentCount: 19, state: 'not_started' }], ['8a', { studentCount: 17, state: 'not_started' }],
])

describe('teacherToday at 10:48 AM', () => {
  const v = teacherToday({ periods: MINE, bell: BELL, attendance: ATT, now: '10:48' })

  it('makes the next class the card', () => {
    expect(v.card).toEqual({ eyebrow: 'Next · in 12 minutes', title: 'Grade 9 B, Math', line: '11:00 AM · Period 3 · Room 206 · 17 students', sectionId: '9b', takeAttendance: true })
  })

  it('hollows the periods that aren’t hers and counts what follows the one on now', () => {
    expect(v.bell!.periods.filter((p) => !p.pause && !p.own).map((p) => p.start)).toEqual([12 * 60 + 15, 13 * 60 + 45, 15 * 60 + 15])
    expect(v.bell!.current).toBe('Period 2')
    expect(v.bell!.next).toBe('3 more classes after this one')
    expect(v.bell!.end).toBe('Dismissal 4:00 PM')
  })

  it('lists the class on now and the next two, with one more after', () => {
    expect(v.day!.summary).toBe('5 classes today, 1 done.')
    expect(v.day!.rows.map((r) => [r.time, r.per, r.title, r.sub])).toEqual([
      ['10:15 AM', 'Now', 'Grade 10 A, Math', 'Marked · 17 of 18 in · Room 208'],
      ['11:00 AM', 'Period 3', 'Grade 9 B, Math', 'Room 206 · 17 students'],
      ['1:00 PM', 'Period 5', 'Grade 11 A, Math', 'Room 302'],
    ])
    expect(v.day!.more).toBe(1)
  })

  it('adds each later class’s lesson as the design writes it, never to a marked one', () => {
    const lessons = new Map(MINE.map((p) => [p.sectionId, p.room === 'Room 206' ? 'Chapter 6, ratios' : p.room === 'Room 302' ? 'Tests back' : 'Fractions']))
    const w = teacherToday({ periods: MINE, bell: BELL, attendance: ATT, now: '10:48', lessons })
    expect(w.day!.rows.map((r) => r.sub)).toEqual(['Marked · 17 of 18 in · Room 208', 'Room 206 · 17 students · chapter 6, ratios', 'Room 302 · tests back'])
    expect(shownSections(MINE, '10:48')).toEqual(w.day!.rows.map((r) => r.sectionId))
  })
})

it('puts a running class with no attendance on the card, before the next one', () => {
  const v = teacherToday({ periods: MINE, bell: BELL, attendance: ATT, now: '11:20' })
  expect(v.card).toEqual({ eyebrow: 'Now', title: 'Grade 9 B, Math', line: 'Until 11:45 AM · Period 3 · Room 206 · 17 students', sectionId: '9b', takeAttendance: true })
  const skips = teacherToday({ periods: MINE, bell: BELL, attendance: ATT, now: '11:20', expected: new Map([['9b', false]]) })
  expect(skips.card?.sectionId).toBe('11a')
})

it('has no card once the last class has begun and been marked', () => {
  const marked = new Map(ATT).set('8a', { studentCount: 17, state: 'complete', inCount: 17 })
  const v = teacherToday({ periods: MINE, bell: BELL, attendance: marked, now: '14:40' })
  expect(v.card).toBeNull()
  expect(v.day!.summary).toBe('5 classes today, 2 done. Attendance isn’t taken for 2.')
})

it('names a class that ended unmarked instead of calling it done, unless it takes no attendance', () => {
  const one = [MINE[2]!]
  const v = teacherToday({ periods: one, bell: BELL, attendance: ATT, now: '12:00' })
  expect(v.day!.summary).toBe('1 class today. Attendance isn’t taken.')
  expect(v.unmarked).toEqual([{ key: '9b-p3', title: 'Grade 9 B, Math: attendance isn’t taken', sub: 'Period 3 ended at 11:45 AM', sectionId: '9b' }])
  const skips = teacherToday({ periods: one, bell: BELL, attendance: ATT, now: '12:00', expected: new Map([['9b', false]]) })
  expect([skips.day!.summary, skips.unmarked]).toEqual(['1 class today, 1 done.', []])
  // Unread attendance is not "done" either.
  expect(teacherToday({ periods: one, bell: BELL, attendance: new Map(), now: '12:00' }).day!.summary).toBe('1 class today.')
})

it('does not repeat a course the class is already named after', () => {
  const named = [cls('p5', '4a', '4A Mathematics', 'Mathematics', 'Room 1')]
  expect(teacherToday({ periods: named, bell: BELL, attendance: ATT, now: '10:48' }).card!.title).toBe('4A Mathematics')
})
