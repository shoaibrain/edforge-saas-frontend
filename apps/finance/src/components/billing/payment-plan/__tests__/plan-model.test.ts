import { describe, expect, it } from 'vitest'
import { bsToGregorian } from '@aibrains/shared-types'
import { datesInRange, familyRhythm, partAmount, partDates, partsBalance, planFit, splitParts } from '../plan-model'

describe('splitParts', () => {
  it('rounds each part down to 50 and puts the rest on the last, so the parts add up', () => {
    expect(splitParts(15800, 4)).toEqual([3950, 3950, 3950, 3950])
    expect(splitParts(15800, 3)).toEqual([5250, 5250, 5300])
    expect(splitParts(15800, 5)).toEqual([3150, 3150, 3150, 3150, 3200])
    expect(partAmount(15800, 2)).toBe(7900)
  })
  it('uses a smaller step for small amounts and keeps paisa on the last part', () => {
    expect(splitParts(1580.5, 4)).toEqual([395, 395, 395, 395.5])
    expect(splitParts(90, 4)).toEqual([22, 22, 22, 24])
  })
  it('has no parts for nothing owed', () => {
    expect(splitParts(0, 4)).toEqual([])
  })
})

describe('partDates', () => {
  it('falls on the 5th of each Bikram Sambat month, from the first 5th after today', () => {
    const today = bsToGregorian(2083, 9, 1) // 1 Poush
    expect(partDates(today, 3, 'bs')).toEqual([bsToGregorian(2083, 9, 5), bsToGregorian(2083, 10, 5), bsToGregorian(2083, 11, 5)])
    expect(partDates(bsToGregorian(2083, 9, 5), 2, 'bs')).toEqual([bsToGregorian(2083, 10, 5), bsToGregorian(2083, 11, 5)])
  })
  it('falls on the 5th of each Gregorian month and crosses the year', () => {
    expect(partDates('2026-11-20', 3, 'ad')).toEqual(['2026-12-05', '2027-01-05', '2027-02-05'])
  })
  it('keeps five parts within the 180 days the server allows', () => {
    const today = bsToGregorian(2083, 9, 1)
    expect(datesInRange(today, partDates(today, 5, 'bs'))).toBe(true)
    expect(datesInRange(today, [today, today])).toBe(false)
  })
})

describe('familyRhythm', () => {
  const today = bsToGregorian(2083, 9, 1)
  const pays = [
    { day: bsToGregorian(2083, 4, 6), amount: 4100 },
    { day: bsToGregorian(2083, 5, 5), amount: 4000 },
    { day: bsToGregorian(2083, 6, 8), amount: 3800 },
    { day: bsToGregorian(2083, 8, 7), amount: 4200 },
    { day: bsToGregorian(2083, 9, 1), amount: 999 },
  ]
  it('reads the five months before this one, with an empty month where nothing came', () => {
    const r = familyRhythm(pays, today, 'bs')
    expect(r.months.map((m) => m.month.month)).toEqual([4, 5, 6, 7, 8])
    expect(r.months.map((m) => m.amount)).toEqual([4100, 4000, 3800, 0, 4200])
    expect(r.usual).toBe(4100)
    expect(r.most).toBe(4200)
    expect(r.daySpan).toEqual([5, 8])
  })
  it('is steady only with 3 of the 5 months paid', () => {
    expect(familyRhythm(pays, today, 'bs')).toMatchObject({ paidMonths: 4, steady: true })
    expect(familyRhythm([{ day: bsToGregorian(2083, 6, 8), amount: 7900 }], today, 'bs')).toMatchObject({ paidMonths: 1, steady: false, usual: 7900 })
  })
  it('says nothing came in when there are no payments', () => {
    const r = familyRhythm([], today, 'bs')
    expect(r.usual).toBeNull()
    expect(r.daySpan).toBeNull()
  })
})

describe('planFit', () => {
  const rhythm = familyRhythm([{ day: '2026-10-06', amount: 4200 }], '2026-12-01', 'ad')
  it('warns when a part is more than they paid in any month', () => {
    expect(planFit([7900, 7900], ['2026-12-05', '2027-01-05'], rhythm, null)).toEqual({ kind: 'tooMuch', each: 7900 })
  })
  it('notes a last part on or after the next term begins', () => {
    expect(planFit([3950, 3950], ['2026-12-05', '2027-04-05'], rhythm, '2027-04-01')).toEqual({ kind: 'afterTerm', lastDate: '2027-04-05' })
  })
  it('fits otherwise', () => {
    expect(planFit([3950, 3950], ['2026-12-05', '2027-01-05'], rhythm, '2027-04-01')).toEqual({ kind: 'fits', each: 3950, beforeTerm: true })
  })
})

describe('partsBalance', () => {
  it('says what is short or over', () => {
    expect(partsBalance([3950, 3950, 3950, 3450], 15800)).toEqual({ sum: 15300, short: 500, over: 0 })
    expect(partsBalance([8000, 8000], 15800)).toEqual({ sum: 16000, short: 0, over: 200 })
  })
})
