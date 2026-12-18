import { describe, expect, it } from 'vitest'
import { blockersOf, daysBetween, nextExam, roadBands, roadDays, type RoadExam } from './road'

const exam = (id: string, status: string, startDate: string | null, more: Partial<RoadExam> = {}): RoadExam => ({ examId: id, examName: id, status, startDate, endDate: startDate, ...more })

describe('the road to the exam', () => {
  it('counts whole days', () => {
    expect(daysBetween('2026-12-16', '2026-12-20')).toBe(4)
    expect(daysBetween('2026-12-16', '2026-12-16T05:00:00.000Z')).toBe(0)
  })

  it('takes the soonest scheduled exam from today, never a draft or a past one', () => {
    const exams = [exam('past', 'scheduled', '2026-12-01'), exam('draft', 'draft', '2026-12-17'), exam('later', 'scheduled', '2027-01-10'), exam('next', 'scheduled', '2026-12-20')]
    expect(nextExam(exams, '2026-12-16')?.examId).toBe('next')
    expect(nextExam([exam('draft', 'draft', '2026-12-17')], '2026-12-16')).toBeNull()
  })

  it('stands an exam in marking on today, and the next exam with no papers on its first day', () => {
    const marking = exam('ut2', 'in_progress', '2026-12-10', { papersTotal: 22, papersMarked: 19 })
    const done = exam('ut1', 'in_progress', '2026-12-10', { papersTotal: 5, papersMarked: 5 })
    const unknown = exam('ut3', 'in_progress', '2026-12-10', { papersTotal: 5 })
    const next = exam('term', 'scheduled', '2026-12-20', { papersTotal: 0 })
    const b = blockersOf([marking, done, unknown, next], next, '2026-12-16')
    expect(b.map((x) => [x.kind, x.date])).toEqual([
      ['marks', '2026-12-16'],
      ['noPapers', '2026-12-20'],
    ])
    expect(b[0]).toMatchObject({ left: 3, marked: 19, total: 22 })
    expect(blockersOf([exam('ut', 'in_progress', null, { papersTotal: 4, marksLeft: 1 })], null, '2026-12-16')[0]).toMatchObject({ left: 1, marked: 3 })
  })

  it('marks closed days from the calendar and calls none off without it', () => {
    const cal = new Map([
      ['2026-12-19', { date: '2026-12-19', isInstructionalDay: false, reason: 'weekend' }],
      ['2026-12-30', { date: '2026-12-30', isInstructionalDay: false, reason: 'holiday', name: 'Tamu Lhosar' }],
    ])
    const days = roadDays('2026-12-16', 16, cal)
    expect(days).toHaveLength(16)
    expect(days[0]).toMatchObject({ date: '2026-12-16', weekday: 3, off: false })
    expect(days[3]).toMatchObject({ off: true })
    expect(days[3]!.name).toBeUndefined()
    expect(days[14]).toMatchObject({ off: true, name: 'Tamu Lhosar' })
    expect(roadDays('2026-12-16', 3, undefined).some((d) => d.off)).toBe(false)
  })

  it('draws the exam span clipped to the days, then each named closure', () => {
    const days = roadDays('2026-12-16', 16, new Map([['2026-12-30', { date: '2026-12-30', isInstructionalDay: false, reason: 'holiday', name: 'Tamu Lhosar' }]]))
    expect(roadBands(days, { ...exam('Second terminal exam', 'scheduled', '2026-12-20'), endDate: '2026-12-27' })).toEqual([
      { kind: 'exam', from: 4, to: 11, label: 'Second terminal exam' },
      { kind: 'closed', from: 14, to: 14, label: 'Tamu Lhosar' },
    ])
    expect(roadBands(days.slice(0, 3), exam('far', 'scheduled', '2027-02-01'))).toEqual([])
    expect(roadBands(days, { ...exam('long', 'scheduled', '2026-12-30'), endDate: '2027-01-20' })[0]).toEqual({ kind: 'exam', from: 14, to: 15, label: 'long' })
  })
})
