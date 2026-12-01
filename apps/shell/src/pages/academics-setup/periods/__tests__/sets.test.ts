/**
 * Period sets (PD-02, plan §10.1): grouped by `periodSet` with one group for
 * periods without one, clock order, classes numbered per set, school hours
 * from the sets, possible overlaps by time, and days only from bell schedules.
 */
import { describe, expect, it } from 'vitest'
import { buildPeriodSets, possibleOverlaps, schoolHours, type SourcePeriod } from '../sets'
import { BELL_ACADEMIC, BELL_EXAM, CLASS_PERIODS, LOWER, UPPER } from './fixtures'

const source = (list: typeof CLASS_PERIODS): SourcePeriod[] => list.map((p) => ({ ...p, id: p.periodId, name: p.classPeriodName }))

describe('buildPeriodSets', () => {
  const sets = buildPeriodSets(source(CLASS_PERIODS), [BELL_EXAM, BELL_ACADEMIC])

  it('groups class periods by set (Lower, Upper, Fri), then those with no set, then bell schedules with the default first', () => {
    expect(sets.map((s) => [s.source, s.label])).toEqual([
      ['periods', 'Lower'],
      ['periods', 'Upper'],
      ['periods', 'Fri'],
      ['periods', null],
      ['bell', 'Regular day'],
      ['bell', 'Exam day'],
    ])
  })

  it('puts a period with no set (missing or blank) in one group', () => {
    const none = sets.find((s) => s.label === null)!
    expect(none.rows.map((r) => r.name)).toEqual(['Assembly', 'Club hour'])
  })

  it('orders each set by the clock, not by sortOrder, and numbers its classes', () => {
    const upper = sets.find((s) => s.label === 'Upper')!
    expect(upper.rows.map((r) => r.startTime)).toEqual(['10:00', '10:45', '11:30', '11:45', '12:30', '13:15', '13:45', '14:30', '15:15'])
    expect(upper.rows.map((r) => (r.kind === 'class' ? r.number : r.kind))).toEqual([1, 2, 'break', 3, 4, 'break', 5, 6, 7])
    expect(upper.classes).toBe(7)
    expect(upper.rows[3]).toMatchObject({ number: 3, minutes: 45 })
  })

  it('treats assembly as neither class nor break', () => {
    expect(sets.find((s) => s.label === null)!.rows[0].kind).toBe('other')
  })

  it('carries days only where a bell schedule names them; class periods never carry days or grades', () => {
    expect(sets.filter((s) => s.source === 'periods').every((s) => s.days === null)).toBe(true)
    expect(sets.find((s) => s.label === 'Regular day')!.days).toEqual([0, 1, 2, 3, 4])
    expect(sets.find((s) => s.label === 'Exam day')!.days).toBeNull()
    for (const s of sets) expect(s).not.toHaveProperty('grades')
  })

  it('drops sets with no readable periods', () => {
    expect(buildPeriodSets([{ id: 'x', name: 'Broken', startTime: '', endTime: '', periodSet: 'Lower' }], [])).toEqual([])
  })
})

describe('schoolHours', () => {
  it('runs from the earliest start to the latest end across the sets', () => {
    expect(schoolHours(buildPeriodSets(source([...LOWER, ...UPPER]), []))).toEqual({ start: 600, end: 960 })
    expect(schoolHours(buildPeriodSets(source(CLASS_PERIODS), [BELL_EXAM]))).toEqual({ start: 9 * 60 + 45, end: 960 })
  })

  it('is null without periods', () => {
    expect(schoolHours([])).toBeNull()
  })
})

describe('possibleOverlaps', () => {
  const overlaps = possibleOverlaps(buildPeriodSets(source(CLASS_PERIODS), [BELL_ACADEMIC]))

  it('finds classes with the same number whose times overlap without being the same slot', () => {
    const pairs = overlaps.map((o) => `${o.a.set} P${o.a.row.number} ${o.a.row.startTime}–${o.a.row.endTime} / ${o.b.set} P${o.b.row.number} ${o.b.row.startTime}–${o.b.row.endTime}`)
    expect(pairs[0]).toBe('Lower P3 11:35–12:15 / Upper P3 11:45–12:30')
    expect(pairs).toEqual([
      'Lower P3 11:35–12:15 / Upper P3 11:45–12:30',
      'Lower P4 12:15–12:55 / Upper P4 12:30–13:15',
      'Lower P5 13:25–14:05 / Upper P5 13:45–14:30',
    ])
  })

  it('skips identical slots, touching periods, the Fri set, periods with no set and bell schedules', () => {
    expect(overlaps.some((o) => o.a.row.number === 1 || o.a.row.number === 2)).toBe(false)
    expect(overlaps.some((o) => o.a.row.number === 6)).toBe(false)
    expect(overlaps.every((o) => o.a.set !== 'Fri' && o.b.set !== 'Fri')).toBe(true)
    expect(overlaps.every((o) => o.a.set === 'Lower' && o.b.set === 'Upper')).toBe(true)
  })

  it('finds nothing with one set', () => {
    expect(possibleOverlaps(buildPeriodSets(source(UPPER), []))).toEqual([])
  })
})
