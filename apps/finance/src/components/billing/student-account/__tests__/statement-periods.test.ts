import { describe, it, expect } from 'vitest'
import { ALL_FROM, statementPeriods } from '../statement-periods'

const byKey = (periods: ReturnType<typeof statementPeriods>) =>
  Object.fromEntries(periods.map((p) => [p.key, { from: p.from, to: p.to }]))

describe('statement periods', () => {
  it('uses Bikram Sambat months for a BS school', () => {
    // 2026-11-12 is Kartik 26, 2083. Kartik began 2026-10-18; Ashwin 2083 has 31 days.
    const periods = byKey(statementPeriods({ today: '2026-11-12', calendarSystem: 'bikram_sambat' }))
    expect(periods.thisMonth).toEqual({ from: '2026-10-18', to: '2026-11-12' })
    expect(periods.lastMonth).toEqual({ from: '2026-09-17', to: '2026-10-17' })
    expect(periods.all).toEqual({ from: ALL_FROM, to: '2026-11-12' })
  })

  it('crosses the BS new year: last month of Baishakh is the previous year’s Chaitra', () => {
    const [thisMonth, lastMonth] = statementPeriods({ today: '2026-04-20', calendarSystem: 'bikram_sambat' })
    expect(thisMonth.name).toEqual({ kind: 'bsMonth', month: 1, year: 2083 })
    expect(lastMonth.name).toEqual({ kind: 'bsMonth', month: 12, year: 2082 })
    expect(lastMonth.to < thisMonth.from).toBe(true)
  })

  it('uses calendar months for a Gregorian school, including January', () => {
    const periods = byKey(statementPeriods({ today: '2027-01-05', calendarSystem: 'gregorian' }))
    expect(periods.thisMonth).toEqual({ from: '2027-01-01', to: '2027-01-05' })
    expect(periods.lastMonth).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })

  it('offers the academic year only once it has started, ending today at the latest', () => {
    const academicYear = { name: '2083-84', startDate: '2026-04-14', endDate: '2027-04-13' }
    const periods = byKey(statementPeriods({ today: '2026-11-12', calendarSystem: 'gregorian', academicYear }))
    expect(periods.academicYear).toEqual({ from: '2026-04-14', to: '2026-11-12' })

    const notYet = statementPeriods({
      today: '2026-11-12',
      calendarSystem: 'gregorian',
      academicYear: { name: 'next', startDate: '2027-04-14', endDate: '2028-04-13' },
    })
    expect(notYet.some((p) => p.key === 'academicYear')).toBe(false)
  })

  it('names the academic year by its short label, not a generated slug', () => {
    const academicYear = { name: '2083-academic-year', startDate: '2026-04-14', endDate: '2027-04-13' }
    const year = statementPeriods({ today: '2026-11-12', calendarSystem: 'bikram_sambat', academicYear }).find((p) => p.key === 'academicYear')
    expect(year?.name).toEqual({ kind: 'year', name: '2083' })
  })
})
