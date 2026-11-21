import { describe, it, expect } from 'vitest'
import type { FeeStructure } from '@edforge/types'
import { monthStarts, priceBlock, priceEffect, startOptions } from '../price-change-model'

const fee = (id: string, over: Partial<FeeStructure> = {}): FeeStructure => ({
  id, schoolId: 's', name: 'Tuition · Middle', academicYear: '2083', academicYearId: 'y', feeType: 'tuition', amount: 3200, currency: 'NPR', taxRate: 0, taxType: 'none',
  frequency: 'monthly', gradeLevels: ['6', '7', '8'], isActive: true, effectiveFrom: '2026-04-14', version: 1, createdAt: '', updatedAt: '', ...over,
})
const starts = monthStarts(Array.from({ length: 12 }, (_, i) => ({ year: i < 9 ? 2083 : 2084, month: i < 9 ? i + 1 : i - 8 })), 'ad', () => '')

describe('startOptions', () => {
  it('offers the months still to come, the next one first, at most four', () => {
    const o = startOptions(['2026-04-14', '2026-05-15', '2026-11-17', '2026-12-16', '2027-01-15', '2027-02-13', '2027-03-15'], '2026-11-22')
    expect(o.map((x) => [x.index, x.next])).toEqual([[3, true], [4, false], [5, false], [6, false]])
    expect(starts).toHaveLength(12)
  })
})

describe('priceEffect and priceBlock', () => {
  const v1 = fee('mid')
  const inv = (id: string, student: string, status: string, issued: string) => ({ id, studentId: student, status, issuedDate: issued, grandTotal: 3200, lineItems: [{ feeStructureId: 'mid', total: 3200 }] })
  const invoices = [inv('1', 'a', 'paid', '2026-10-18'), inv('2', 'b', 'issued', '2026-11-17'), inv('3', 'c', 'draft', '2026-11-20'), inv('4', 'd', 'cancelled', '2026-11-17')]
  const agreements = [{ status: 'active', coveredFeeTypes: ['tuition'], studentIds: ['b'], effectiveFrom: '2026-04-14', effectiveTo: '2027-04-13' }]
  const next = { index: 8, day: '2026-12-16', next: true }

  it('keeps issued invoices, lists drafts, leaves agreement children out of the extra', () => {
    const e = priceEffect({ fee: v1, fees: [v1], invoices, agreements: agreements as never, newAmount: 3400, start: next, today: '2026-11-22' })
    expect(e).toEqual({ issued: 2, drafts: 1, draftTotal: 3200, children: 2, onAgreement: 1, billsLeft: 4, before: 3200, after: 3400, extra: 800, percent: 6.3, billedAhead: 0 })
    expect(priceBlock({ fee: v1, newAmount: 3400, reason: 'Committee, Asoj 22', start: next, effect: e })).toBeNull()
  })

  it('waits on the backend for a later month, and refuses a start already billed', () => {
    const e = priceEffect({ fee: v1, fees: [v1], invoices: [...invoices, inv('5', 'e', 'issued', '2026-12-16')], agreements: [], newAmount: 3400, start: next, today: '2026-11-22' })
    expect(e.billedAhead).toBe(1)
    expect(priceBlock({ fee: v1, newAmount: 3400, reason: 'Committee', start: next, effect: e })).toBe('billedAhead')
    expect(priceBlock({ fee: v1, newAmount: 3400, reason: 'Committee', start: { ...next, next: false }, effect: e })).toBe('later')
    expect(priceBlock({ fee: v1, newAmount: 3200, reason: 'Committee', start: next, effect: e })).toBe('same')
    expect(priceBlock({ fee: v1, newAmount: 3400, reason: 'x', start: next, effect: e })).toBe('reason')
    expect(priceBlock({ fee: { ...v1, isActive: false }, newAmount: 3400, reason: 'Committee', start: next, effect: e })).toBe('inactive')
  })
})
