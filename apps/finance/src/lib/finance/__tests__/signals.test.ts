import { describe, it, expect } from 'vitest'
import { looksLikeTest, sameFeeTwice, samePaymentTwice } from '../signals'

describe('same fee twice', () => {
  it('finds the same fee for the same student and period on two live invoices', () => {
    const m = sameFeeTwice([
      { id: 'a', studentId: 's', status: 'issued', billingPeriod: 'Ashwin 2083', lineItems: [{ feeStructureId: 'transport' }] },
      { id: 'b', studentId: 's', status: 'issued', billingPeriod: 'ashwin  2083', lineItems: [{ feeStructureId: 'transport' }] },
      { id: 'c', studentId: 's', status: 'cancelled', billingPeriod: 'Ashwin 2083', lineItems: [{ feeStructureId: 'transport' }] },
      { id: 'd', studentId: 'other', status: 'issued', billingPeriod: 'Ashwin 2083', lineItems: [{ feeStructureId: 'transport' }] },
    ])
    expect(m.get('a')).toEqual(['b'])
    expect(m.get('b')).toEqual(['a'])
    expect(m.has('c')).toBe(false)
    expect(m.has('d')).toBe(false)
  })
})

describe('same payment twice', () => {
  const p = (id: string, at: string, o: Record<string, unknown> = {}) => ({ id, amount: 1500, status: 'completed', paidAt: at, createdAt: at, invoiceId: 'inv', ...o })
  it('pairs same invoice and amount within 15 minutes', () => {
    const m = samePaymentTwice([p('0385', '2026-11-20T03:27:00Z'), p('0386', '2026-11-20T03:35:00Z'), p('far', '2026-11-20T06:00:00Z')])
    expect(m.get('0385')).toBe('0386')
    expect(m.get('0386')).toBe('0385')
    expect(m.has('far')).toBe(false)
  })
  it('ignores voided payments and other amounts', () => {
    const m = samePaymentTwice([p('a', '2026-11-20T03:27:00Z'), p('b', '2026-11-20T03:30:00Z', { status: 'cancelled', metadata: { voidedAt: 'x' } }), p('c', '2026-11-20T03:31:00Z', { amount: 900 })])
    expect(m.size).toBe(0)
  })
})

describe('looks like a test record', () => {
  it('flags trial names and leaves real ones', () => {
    for (const name of ['CP4 probe fee #fdcb7k', 'Smoke Student', 'Zz Costredesign', 'Import_49159', 'Test fee']) expect(looksLikeTest(name)).toBe(true)
    for (const name of ['Aarohi Jaiswal', 'Computer Lab Fee', 'Testament Shrestha', null]) expect(looksLikeTest(name)).toBe(false)
  })
})
