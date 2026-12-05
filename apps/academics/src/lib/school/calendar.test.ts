import { describe, expect, it } from 'vitest'
import { adSpanLabel, monthOf, monthState, monthsOfYear } from './calendar'

describe('monthOf', () => {
  it('finds the BS month holding an AD day', () => {
    expect(monthOf('2026-11-18', 'bikram_sambat')).toMatchObject({ key: '2083-08', month: 8, start: '2026-11-17', end: '2026-12-15', days: 29 })
    expect(monthOf('2026-11-15', 'bikram_sambat')).toMatchObject({ key: '2083-07', start: '2026-10-18', end: '2026-11-16', days: 30 })
  })

  it('uses Gregorian months otherwise', () => {
    expect(monthOf('2026-02-10', 'gregorian')).toMatchObject({ key: '2026-02', start: '2026-02-01', end: '2026-02-28', days: 28 })
  })
})

describe('monthsOfYear', () => {
  it('lists Baishakh to Chaitra for a BS academic year', () => {
    const months = monthsOfYear('2026-04-14', '2027-04-13', 'bikram_sambat')
    expect(months).toHaveLength(12)
    expect(months[0]).toMatchObject({ key: '2083-01', start: '2026-04-14' })
    expect(months[6]).toMatchObject({ key: '2083-07', start: '2026-10-18', end: '2026-11-16' })
    expect(months[11]).toMatchObject({ key: '2083-12', end: '2027-04-13' })
  })

  it('lists Gregorian months for a Gregorian year', () => {
    const months = monthsOfYear('2026-08-15', '2027-06-10', 'gregorian')
    expect(months.map((m) => m.key)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'])
  })
})

describe('monthState', () => {
  it('says done, current or future against the school day', () => {
    const kartik = monthOf('2026-11-01', 'bikram_sambat')
    expect(monthState(kartik, '2026-11-18')).toBe('done')
    expect(monthState(kartik, '2026-11-15')).toBe('current')
    expect(monthState(kartik, '2026-10-16')).toBe('future')
  })
})

describe('adSpanLabel', () => {
  it('names both months when the span crosses one', () => {
    expect(adSpanLabel('2026-10-18', '2026-11-16')).toBe('Oct 18 – Nov 16')
    expect(adSpanLabel('2026-10-01', '2026-10-31')).toBe('Oct 1 – 31')
  })
})
