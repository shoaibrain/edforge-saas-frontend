import { describe, expect, it } from 'vitest'
import { nextReportCard, shiftDay, type ShiftPeriod, type ShiftSection } from '../shift-day'

const period = (order: number, classPeriodId: string | null, startTime: string, endTime: string, name = `Period ${order}`, isAcademic = true): ShiftPeriod => ({
  order,
  classPeriodId,
  name,
  startTime,
  endTime,
  isAcademic,
})

const periods: ShiftPeriod[] = [
  period(1, 'p1', '10:00', '10:45'),
  period(2, 'p2', '10:45', '11:30'),
  period(3, 'p3', '11:30', '12:15'),
  period(4, null, '12:15', '13:15', 'Lunch', false),
  period(5, 'p5', '13:15', '14:00'),
]

const sections: ShiftSection[] = [
  { sectionId: '6a', name: 'Class 6 A', courseName: 'English', room: '8', classPeriodId: 'p1' },
  { sectionId: '7b', name: 'Class 7 B', courseName: 'Science', room: '12', meetings: [{ dayOfWeek: 1, classPeriodId: 'p2' }, { dayOfWeek: 3, classPeriodId: 'p2' }] },
  { sectionId: '8a', name: 'Class 8 A', courseName: 'Maths', room: '4', meetings: [{ dayOfWeek: 1, classPeriodId: 'p3' }] },
]

describe("a student's day from the shift profile (C1)", () => {
  it('lists the classes and the breaks in bell order, and a free period where an academic block has no class', () => {
    const rows = shiftDay({ periods, sections, weekday: 1, now: '09:00' })
    expect(rows.map((r) => (r.kind === 'class' ? r.courseName : r.name))).toEqual(['English', 'Science', 'Maths', 'Lunch', 'Period 5'])
    expect(rows.map((r) => r.kind)).toEqual(['class', 'class', 'class', 'break', 'free'])
    expect(rows.map((r) => r.start)).toEqual(['10:00', '10:45', '11:30', '12:15', '13:15'])
  })

  it('places a class by classPeriodId, not by period name', () => {
    const renamed = periods.map((p) => ({ ...p, name: p.classPeriodId ? `Block ${p.classPeriodId}` : p.name }))
    const rows = shiftDay({ periods: renamed, sections, weekday: 1, now: '09:00' })
    expect(rows[0].courseName).toBe('English')
    expect(rows[0].name).toBe('Block p1')
  })

  it('a class meets only on its days; an empty meetings list means every day', () => {
    expect(shiftDay({ periods, sections, weekday: 2, now: '09:00' }).filter((r) => r.kind === 'class').map((r) => r.sectionId)).toEqual(['6a'])
  })

  it('marks the block on now, the ones that ended done, and the rest upcoming', () => {
    const rows = shiftDay({ periods, sections, weekday: 1, now: '10:50' })
    expect(rows.map((r) => r.status)).toEqual(['done', 'now', 'upcoming', 'upcoming', 'upcoming'])
  })

  it('the last minute of a block is still now, and its first minute after is done', () => {
    expect(shiftDay({ periods, sections, weekday: 1, now: '11:29' })[1].status).toBe('now')
    expect(shiftDay({ periods, sections, weekday: 1, now: '11:30' })[1].status).toBe('done')
  })

  it('ignores a section that names no period, rather than guessing one', () => {
    const rows = shiftDay({ periods, sections: [...sections, { sectionId: 'x', name: 'X', courseName: 'Art' }], weekday: 1, now: '09:00' })
    expect(rows.some((r) => r.courseName === 'Art')).toBe(false)
  })

  it('a period may list its class only once; a second section in the same period is reported, not dropped', () => {
    const twin = { sectionId: '6b', name: 'Class 6 B', courseName: 'Nepali', classPeriodId: 'p1' }
    const rows = shiftDay({ periods, sections: [...sections, twin], weekday: 1, now: '09:00' })
    expect(rows.filter((r) => r.start === '10:00').map((r) => r.courseName)).toEqual(['English', 'Nepali'])
  })

  it('keeps the server times, seconds included', () => {
    const rows = shiftDay({ periods: [period(1, 'p1', '10:00:00', '10:45:00')], sections: [sections[0]], weekday: 1, now: '10:10' })
    expect(rows[0].start).toBe('10:00:00')
    expect(rows[0].status).toBe('now')
  })

  it('has no rows when the day has no bell', () => {
    expect(shiftDay({ periods: [], sections, weekday: 1, now: '10:00' })).toEqual([])
  })
})

describe('the next results date', () => {
  it('is the nearest report card date, in whole days', () => {
    expect(nextReportCard([{ reportCardDate: '2026-12-20' }, { reportCardDate: '2026-12-14' }], '2026-12-11')).toEqual({ date: '2026-12-14', days: 3 })
  })

  it('is today when the server gives today', () => {
    expect(nextReportCard([{ reportCardDate: '2026-12-11T00:00:00.000Z' }], '2026-12-11')).toEqual({ date: '2026-12-11', days: 0 })
  })

  it('is none when every date has passed or none is given', () => {
    expect(nextReportCard([{ reportCardDate: '2026-12-01' }], '2026-12-11')).toBeNull()
    expect(nextReportCard([{}, { reportCardDate: undefined }], '2026-12-11')).toBeNull()
  })
})
