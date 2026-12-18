import { describe, expect, it } from 'vitest'
import { cashGiven, drawerAfter, drawerMix, ownOwedAfter, stillExpected } from '../desk-model'
import type { OwedLine } from '../pay-model'

const line = (key: string, studentId: string, owed: number, extra: Partial<OwedLine> = {}): OwedLine => ({
  key,
  studentId,
  kind: 'invoice',
  invoiceId: key,
  fee: key,
  dueDate: '2026-11-01',
  owed,
  daysLate: 0,
  duplicate: false,
  partPaid: false,
  ...extra,
})

describe('cashGiven', () => {
  it('defaults to the amount received: nothing to give back', () => {
    expect(cashGiven('', 6300, 6300)).toEqual({ given: 6300, back: 0, short: 0 })
  })
  it('gives back what was handed over above the amount applied', () => {
    expect(cashGiven('7000', 6300, 6300)).toEqual({ given: 7000, back: 700, short: 0 })
  })
  it('says how much is short', () => {
    expect(cashGiven('6000', 6300, 6300)).toEqual({ given: 6000, back: 0, short: 300 })
  })
  it('counts a cash amount typed above what is owed as change', () => {
    // 7,000 typed, 6,300 owed: tender applies 6,300; the cash given defaults to the 7,000 typed.
    expect(cashGiven('', 7000, 6300)).toEqual({ given: 7000, back: 700, short: 0 })
  })
  it('keeps paisa exact', () => {
    expect(cashGiven('100.3', 100.1, 100.1)).toEqual({ given: 100.3, back: 0.2, short: 0 })
    expect(cashGiven('0.3', 0.1, 0.1).back).toBe(0.2)
  })
})

describe('ownOwedAfter', () => {
  const lines = [line('a', 's1', 1400), line('b', 's1', 3500), line('dup', 's1', 3500, { duplicate: true }), line('sib', 's2', 2200)]
  it('leaves the payer paid up when every own bill is paid', () => {
    expect(ownOwedAfter(lines, new Map([['a', 1400], ['b', 3500]]), new Set(['s2']))).toBe(0)
  })
  it('keeps what an unticked or part-paid bill still owes, a bill billed twice counted once', () => {
    expect(ownOwedAfter(lines, new Map([['a', 1000]]), new Set(['s2']))).toBe(3900)
  })
  it("leaves a brother's or sister's bill out of the payer's account", () => {
    expect(ownOwedAfter(lines, new Map([['a', 1400], ['b', 3500], ['sib', 2200]]), new Set(['s2']))).toBe(0)
  })
  it('rounds to the paisa', () => {
    expect(ownOwedAfter([line('x', 's1', 0.3)], new Map([['x', 0.1]]), new Set())).toBe(0.2)
  })
})

describe('drawer', () => {
  it('adds the payment to the drawer', () => {
    expect(drawerAfter(128400, 6300)).toBe(134700)
    expect(drawerAfter(0.1, 0.2)).toBe(0.3)
  })
  it('mixes the ways of paying, the largest first and darkest', () => {
    const mix = drawerMix([
      { gateway: 'esewa', count: 2, amount: 31200 },
      { gateway: 'cash', count: 9, amount: 61800 },
      { gateway: 'bank_transfer', count: 1, amount: 12800 },
      { gateway: 'fonepay', count: 2, amount: 22600 },
      { gateway: 'cheque', count: 1, amount: 0 },
    ])
    expect(mix.map((m) => [m.gateway, m.shade])).toEqual([
      ['cash', 100],
      ['esewa', 66],
      ['fonepay', 42],
      ['bank_transfer', 24],
    ])
  })
  it('counts what is still expected by family', () => {
    expect(
      stillExpected([
        { studentId: 'a', name: 'A', familyId: 'f1', why: { kind: 'promise' }, amount: 3950 },
        { studentId: 'b', name: 'B', familyId: 'f1', why: { kind: 'promise' }, amount: 4100 },
        { studentId: 'c', name: 'C', why: { kind: 'plan', part: 2, of: 4 }, amount: 2600 },
      ]),
    ).toEqual({ amount: 10650, families: 2 })
  })
})
