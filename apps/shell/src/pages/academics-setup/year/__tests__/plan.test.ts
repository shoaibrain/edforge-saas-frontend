import { describe, expect, it } from 'vitest'
import { bsRange } from '@edforge/date-utils'
import {
  closureNames,
  ledgerRange,
  monthClosures,
  monthSchoolDays,
  planMonths,
  termColumns,
  termLanes,
  termOfMonth,
  termsOf,
  todayFraction,
  yearFigures,
  yearStatus,
} from '../plan'
import { legacyYearTarget, validateYearSearch, yearSetupHref, yearSetupLink } from '../search'
import { weekText } from '../view'
import { calendarDates2083, ledger2083, PERIODS, PERIODS_WITH_SHORT, TODAY, YEARS } from './fixtures'

const year2083 = { startDate: YEARS[0].startDate, endDate: YEARS[0].endDate }

describe('planMonths', () => {
  it('lists Baishakh to Chaitra 2083 with their real lengths, Ashadh at 32 days', () => {
    const months = planMonths('bikram_sambat', year2083)
    expect(months.map((m) => m.key)).toEqual(Array.from({ length: 12 }, (_, i) => `2083-${String(i + 1).padStart(2, '0')}`))
    expect(months[2].length).toBe(32)
    expect(months[0].start).toBe(bsRange(2083)!.start)
    expect(months[11].end).toBe(bsRange(2083)!.end)
    // Each month starts the day after the one before.
    for (let i = 1; i < 12; i += 1) expect(Date.parse(months[i].start) - Date.parse(months[i - 1].end)).toBe(86_400_000)
  })

  it('crosses AD years inside the BS year (Poush starts in 2026, Magh in 2027)', () => {
    const months = planMonths('bikram_sambat', year2083)
    expect(months[8].start.startsWith('2026-12')).toBe(true)
    expect(months[9].start.startsWith('2027-01')).toBe(true)
  })

  it('finds the BS year from the middle of an academic year that starts a little early', () => {
    const months = planMonths('bikram_sambat', { startDate: '2026-04-01', endDate: '2027-03-31' })
    expect(months[0].key).toBe('2083-01')
  })

  it('lists the AD months a Gregorian year spans', () => {
    const months = planMonths('gregorian', { startDate: '2026-08-15', endDate: '2027-06-10' })
    expect(months.map((m) => m.key)).toEqual(['2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06'])
    expect(months[6].length).toBe(28)
  })

  it('asks the ledger for the whole BS year', () => {
    expect(ledgerRange(planMonths('bikram_sambat', year2083))).toEqual({ from: bsRange(2083)!.start, to: bsRange(2083)!.end })
  })
})

describe('the figures are the ledger’s', () => {
  const ledger = ledger2083()
  const months = planMonths('bikram_sambat', year2083)

  it('totals, done, left and closed days', () => {
    const f = yearFigures(ledger, TODAY)
    expect(f.total).toBe(ledger.instructionalDays)
    expect(f.done + f.left).toBe(ledger.instructionalDays)
    expect(f.done).toBe(ledger.days.filter((d) => d.isInstructionalDay && d.date <= TODAY).length)
    // 10 summer + 10 Dashain + 3 Tihar + 2 single holidays, minus the Saturdays they don't cover twice.
    expect(f.closed).toBe(ledger.days.filter((d) => d.reason === 'vacation' || d.reason === 'holiday').length)
  })

  it('reads each month from the ledger, including the 32-day Ashadh', () => {
    months.forEach((m, i) => expect(monthSchoolDays(ledger, m)).toBe(ledger.months[i].instructionalDays))
    // Ashadh: 32 days, Saturdays off, no closures.
    const saturdays = ledger.days.filter((d) => d.weekday === 6 && months[2].start <= d.date && d.date <= months[2].end).length
    expect(monthSchoolDays(ledger, months[2])).toBe(32 - saturdays)
  })

  it('names closures of three days or more and counts the rest', () => {
    const names = closureNames(calendarDates2083().items)
    const kartik = monthClosures(ledger, months[6], names)
    expect(kartik.named.map((g) => g.name)).toEqual(['Dashain', 'Tihar'])
    expect(kartik.other).toBe(0)
    const baishakh = monthClosures(ledger, months[0], names)
    expect(baishakh).toMatchObject({ days: 1, named: [], other: 1 })
    expect(baishakh.groups.map((g) => g.name)).toEqual(['Buddha Jayanti'])
  })
})

describe('terms on the timeline', () => {
  const months = planMonths('bikram_sambat', year2083)
  const terms = termsOf(PERIODS)

  it('spans the months each term covers and keeps exam weeks', () => {
    expect(terms.map((term) => termColumns(months, term))).toEqual([
      { from: 0, to: 3 },
      { from: 4, to: 6 },
      { from: 7, to: 9 },
      { from: 10, to: 11 },
    ])
    expect(terms[2].examStart).toBeDefined()
    expect(terms[3].examStart).toBeUndefined()
  })

  it('puts each month in the term it shares the most days with', () => {
    expect(months.map((m) => termOfMonth(m, terms))).toEqual([0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3])
  })

  it('gives terms that share no month one lane', () => {
    expect(termLanes(months, terms)).toEqual([0, 0, 0, 0])
  })

  it('puts a short term sharing a month with both neighbours in its own lane (#976 QA P1-5)', () => {
    const withShort = termsOf(PERIODS_WITH_SHORT)
    expect(withShort.map((term) => term.id)).toEqual(['gp-1', 'gp-short', 'gp-2', 'gp-3'])
    // Term 1, the short term and Term 2 all touch Bhadra (column 4).
    expect(withShort.slice(0, 3).map((term) => termColumns(months, term))).toEqual([
      { from: 0, to: 4 },
      { from: 4, to: 4 },
      { from: 4, to: 8 },
    ])
    expect(termLanes(months, withShort)).toEqual([0, 1, 2, 0])
  })

  it('places today inside Mangsir', () => {
    const frac = todayFraction(months, TODAY)!
    expect(frac).toBeGreaterThan(7 / 12)
    expect(frac).toBeLessThan(8 / 12)
  })
})

describe('status', () => {
  const months = planMonths('bikram_sambat', year2083)
  it('reads setting up, open, closing and closed', () => {
    expect(yearStatus({ status: 'planning' }, months, TODAY)).toBe('settingUp')
    expect(yearStatus({ status: 'active' }, months, TODAY)).toBe('open')
    expect(yearStatus({ status: 'active' }, months, months[11].start)).toBe('closing')
    expect(yearStatus({ status: 'completed' }, months, TODAY)).toBe('closed')
  })
})

describe('URL state', () => {
  it('keeps only known panels and selections', () => {
    expect(validateYearSearch({ year: 'y1', panel: 'terms', select: 'term:gp-1' })).toEqual({ year: 'y1', panel: 'terms', select: 'term:gp-1' })
    expect(validateYearSearch({ panel: 'day', select: 'month:13', year: 4 })).toEqual({})
  })

  it('maps the old steps to panels and leaves the school day for Periods and bells', () => {
    expect(legacyYearTarget(undefined)).toEqual({})
    expect(legacyYearTarget('dates')).toEqual({})
    expect(legacyYearTarget('terms')).toEqual({ panel: 'terms' })
    expect(legacyYearTarget('holidays')).toEqual({ panel: 'holidays' })
    expect(legacyYearTarget('day')).toBeNull()
  })

  it('sends each old-planner step to its Academics setup page (S2-12)', () => {
    expect(yearSetupLink()).toEqual({ to: '/academics/setup/year', search: {} })
    expect(yearSetupLink('dates')).toEqual({ to: '/academics/setup/year', search: {} })
    expect(yearSetupLink('terms')).toEqual({ to: '/academics/setup/year', search: { panel: 'terms' } })
    expect(yearSetupLink('day')).toEqual({ to: '/academics/setup/periods', search: {} })
    expect(yearSetupHref('holidays')).toBe('/academics/setup/year?panel=holidays')
    expect(yearSetupHref('day')).toBe('/academics/setup/periods')
    expect(yearSetupHref()).toBe('/academics/setup/year')
  })
})

describe('weekText', () => {
  const t = (key: string, o?: Record<string, unknown>) => (key === 'year.week.range' ? `${o!.from} to ${o!.to}` : `${o!.days} off`)
  it('reads a Sun–Fri week with its day off', () => {
    expect(weekText([0, 1, 2, 3, 4, 5], 'en', t)).toBe('Sun to Fri, Saturday off')
  })
  it('lists days that are not a run', () => {
    expect(weekText([0, 2, 4], 'en', t)).toBe('Sun, Tue, Thu, Monday, Wednesday, Friday, and Saturday off')
  })
  it('is empty with no days', () => {
    expect(weekText([], 'en', t)).toBe('')
  })
})
