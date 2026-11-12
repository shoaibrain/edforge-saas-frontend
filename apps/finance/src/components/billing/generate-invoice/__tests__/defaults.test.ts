import { describe, it, expect } from 'vitest'
import { defaultAcademicYear, defaultSettings, localDatePlus, localEndOfMonth } from '../types'

describe('defaultAcademicYear', () => {
  it('picks the current year even when the API lists another year first', () => {
    expect(
      defaultAcademicYear([
        { name: '2027-2028', isCurrent: false },
        { name: '2026-2027', isCurrent: true },
      ]),
    ).toBe('2026-2027')
  })

  it('falls back to the first year when none is marked current', () => {
    expect(defaultAcademicYear([{ name: '2027-2028' }, { name: '2026-2027' }])).toBe('2027-2028')
  })

  it('is empty when the school has no academic years', () => {
    expect(defaultAcademicYear([])).toBe('')
  })
})

describe('defaultSettings', () => {
  it('states the balance brought forward on issued invoices unless turned off', () => {
    expect(defaultSettings().includeBalanceBroughtForward).toBe(true)
  })

  it('leaves the billing period for the operator to choose', () => {
    expect(defaultSettings().billingPeriod).toBe('')
  })

  it('is due 30 days from today, counted in local days', () => {
    expect(defaultSettings(new Date(2026, 10, 12, 23, 30)).dueDate).toBe('2026-12-12')
  })
})

describe('local due-date picks', () => {
  it('adds days across a month end', () => {
    expect(localDatePlus(15, new Date(2026, 0, 25))).toBe('2026-02-09')
  })

  it('finds the last day of the month, leap years included', () => {
    expect(localEndOfMonth(new Date(2028, 1, 3))).toBe('2028-02-29')
  })
})
