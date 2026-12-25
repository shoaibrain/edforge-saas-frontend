import { describe, expect, it } from 'vitest'
import { bsToGregorian, getBsMonthDays } from '@aibrains/shared-types'
import { billingPeriodName } from './billing-period'

const range = `${bsToGregorian(2083, 8, 1)}..${bsToGregorian(2083, 8, getBsMonthDays(2083, 8))}`
const mangsir = { billingPeriod: 'Mangsir 2083', billingPeriodRange: range }

describe('a billing period in the reader’s words', () => {
  it('names a whole Bikram Sambat month in the reader’s language', () => {
    expect(billingPeriodName(mangsir, 'ne')).toBe('मंसिर २०८३')
    expect(billingPeriodName(mangsir, 'en')).toBe('Mangsir 2083')
  })

  it('keeps the label when no days are sent', () => {
    expect(billingPeriodName({ billingPeriod: 'Mangsir 2083' }, 'ne')).toBe('Mangsir 2083')
    expect(billingPeriodName({}, 'ne')).toBeUndefined()
  })

  it.each([
    ['a term', { billingPeriod: 'First Term 2083', billingPeriodRange: range }],
    ['a Gregorian month', { billingPeriod: 'November 2026', billingPeriodRange: '2026-11-01..2026-11-30' }],
    ['part of a month', { billingPeriod: 'Mangsir 2083', billingPeriodRange: `${bsToGregorian(2083, 8, 1)}..${bsToGregorian(2083, 8, 10)}` }],
  ])('keeps the label for %s', (_, bill) => {
    expect(billingPeriodName(bill, 'ne')).toBe(bill.billingPeriod)
  })
})
