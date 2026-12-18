import { describe, expect, it } from 'vitest'
import { classDay, classProgress, comingUp, dayRegisters, rangeChunks, streamDays, streamPersona, weekCounts, whoNeedsALook, type BellPeriod, type ClassSubject, type RangeDay } from './classroom-stream'

const rec = (studentId: string, status: string, extra: object = {}) => ({ studentId, status, createdAt: '2026-12-15T04:47:00.000Z', ...extra })

describe('streamPersona', () => {
  it('leads, teaches, reads as family, or has no Classes', () => {
    expect(streamPersona('principal', true)).toBe('lead')
    expect(streamPersona('admin', false)).toBe('lead')
    expect(streamPersona('teacher', true)).toBe('teacher')
    expect(streamPersona('counselor', true)).toBe('counselor')
    expect(streamPersona('parent', false)).toBe('parent')
    expect(streamPersona('student', false)).toBe('student')
    expect(streamPersona('nurse', true)).toBeNull()
    expect(streamPersona('accountant', true)).toBeNull()
    expect(streamPersona('librarian', true)).toBeNull()
    expect(streamPersona(null, true)).toBe('lead')
    expect(streamPersona(null, false)).toBeNull()
  })
})

describe('dayRegisters', () => {
  it('one register per marked day, newest first, the absent named with their reason', () => {
    const days: RangeDay[] = [
      { date: '2026-12-14', items: [rec('a', 'present'), rec('b', 'absent', { attendanceEventReason: 'Fever' })] },
      { date: '2026-12-15', items: [rec('a', 'late', { recordedContext: { teacherOfRecordName: 'Sita Gurung' } }), rec('b', 'excused')] },
      { date: '2026-12-16', items: [] },
    ]
    const regs = dayRegisters(days, new Map([['b', 'Bina Rai']]))
    expect(regs.map((r) => r.date)).toEqual(['2026-12-15', '2026-12-14'])
    expect(regs[1]).toMatchObject({ marked: 2, present: 1, away: [{ studentId: 'b', name: 'Bina Rai', reason: 'Fever' }] })
    expect(regs[0]).toMatchObject({ present: 1, late: ['a'], by: 'Sita Gurung' })
  })
})

describe('rangeChunks', () => {
  it('splits a term into reads the API allows', () => {
    expect(rangeChunks('2026-09-01', '2026-12-16', 62)).toEqual([
      { from: '2026-09-01', to: '2026-11-01' },
      { from: '2026-11-02', to: '2026-12-16' },
    ])
    expect(rangeChunks('2026-12-16', '2026-12-16', 62)).toEqual([{ from: '2026-12-16', to: '2026-12-16' }])
  })
})

const BELL: BellPeriod[] = [
  { periodId: 'p1', name: 'Period 1', start: '09:30', end: '10:15', academic: true },
  { periodId: 'p2', name: 'Period 2', start: '10:15', end: '11:00', academic: true },
  { periodId: 'tiffin', name: 'Tiffin', start: '11:00', end: '11:30', academic: false },
  { periodId: 'p3', name: 'Period 3', start: '11:30', end: '12:15', academic: true },
]
const SUBJECTS: ClassSubject[] = [
  { sectionId: 's-sci', subject: 'Science', teacher: 'Sita Gurung', meetings: [{ dayOfWeek: 3, classPeriodId: 'p2' }, { dayOfWeek: 1, classPeriodId: 'p1' }] },
  { sectionId: 's-math', subject: 'Mathematics', teacher: 'Krishna Yadav', meetings: [{ dayOfWeek: 3, classPeriodId: 'p3' }, { dayOfWeek: 3, classPeriodId: 'p1' }] },
]

describe('classDay', () => {
  it('the class\'s day on the bell: now, next, the tiffin as a break, and where now sits', () => {
    const day = classDay(BELL, SUBJECTS, 3, 10 * 60 + 48)!
    expect(day.segments.map((s) => s.period.periodId)).toEqual(['p1', 'p2', 'tiffin', 'p3'])
    expect(day.current?.subject?.subject).toBe('Science')
    expect(day.next?.subject?.subject).toBe('Mathematics')
    expect(day.segments[2].subject).toBeNull()
    expect(day.now).toBeCloseTo(78 / 165)
  })
  it('nothing on a day the class does not meet', () => {
    expect(classDay(BELL, SUBJECTS, 6, 600)).toBeNull()
  })
  it('counts each subject\'s periods a week', () => {
    expect(weekCounts(SUBJECTS).map((r) => [r.subject.subject, r.total])).toEqual([
      ['Science', 2],
      ['Mathematics', 2],
    ])
  })
})

describe('comingUp', () => {
  it('the first three from tomorrow on, and the first closure after them', () => {
    const rows = [
      { date: '2026-12-16', kind: 'due' as const, title: 'Today', ref: 'x' },
      { date: '2026-12-18', kind: 'due' as const, title: 'Water cycle', ref: 'a' },
      { date: '2026-12-20', kind: 'exam' as const, title: 'Second terminal', ref: 'b' },
      { date: '2026-12-25', kind: 'due' as const, title: 'Essay', ref: 'c' },
      { date: '2026-12-30', kind: 'holiday' as const, title: 'Tamu Lhosar', ref: 'd' },
    ]
    const out = comingUp(rows, '2026-12-16')
    expect(out.shown.map((r) => r.ref)).toEqual(['a', 'b', 'c'])
    expect(out.also?.title).toBe('Tamu Lhosar')
  })
})

describe('streamDays', () => {
  it('groups by school day, newest first, and drops days before the window', () => {
    const events = [
      { at: '2026-12-15T04:47:00Z', key: 'a' },
      { at: '2026-12-16T05:00:00Z', key: 'b' },
      { at: '2026-12-16T04:00:00Z', key: 'c' },
      { at: '2026-11-01T04:00:00Z', key: 'old' },
    ]
    const days = streamDays(events, (at) => at.slice(0, 10), '2026-12-03')
    expect(days.map((d) => [d.date, d.events.map((e) => e.key)])).toEqual([
      ['2026-12-16', ['b', 'c']],
      ['2026-12-15', ['a']],
    ])
  })
})

describe('Progress from the register', () => {
  const day = (date: string, away: string[]): RangeDay => ({ date, items: ['a', 'b', 'c', 'd'].map((id) => rec(id, away.includes(id) ? 'absent' : 'present')) })
  const days = [day('2026-12-01', []), day('2026-12-02', ['a']), day('2026-12-08', []), day('2026-12-09', ['a', 'b']), day('2026-12-15', []), day('2026-12-16', ['a'])]

  it('the term rate, and the weekday where it slips', () => {
    const p = classProgress(dayRegisters(days, new Map()))
    expect(p.rate).toBe(83)
    expect(p.lowestWeekday?.day).toBe(3)
    expect(p.highestWeekday?.day).toBe(2)
    expect(p.lowestDay?.date).toBe('2026-12-09')
  })

  it('who needs a look: away often, with the weekday most of it falls on', () => {
    const more = [...days, day('2026-12-23', ['a']), day('2026-12-24', [])]
    const look = whoNeedsALook(more, new Map([['a', 'Aarav']]))
    expect(look.of).toBe(4)
    expect(look.students).toHaveLength(1)
    expect(look.students[0]).toMatchObject({ studentId: 'a', name: 'Aarav', kind: 'away', count: 4, weekday: { day: 3, count: 4 } })
    expect(look.students[0].recent).toHaveLength(8)
  })

  it('nothing marked: no rate', () => {
    expect(classProgress([]).rate).toBeNull()
  })
})
