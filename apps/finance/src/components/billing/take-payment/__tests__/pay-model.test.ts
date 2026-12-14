import { describe, it, expect } from 'vitest'
import type { Invoice } from '@edforge/types'
import { allocate, defaultIncluded, owedLines, presets, receiptPlan, requestsFor, type Child } from '../pay-model'

const inv = (id: string, studentId: string, due: string, owed: number, fee: string, extra: Partial<Invoice> = {}): Invoice =>
  ({ id, invoiceNumber: `INV-${id}`, studentId, status: 'issued', dueDate: due, amountDue: owed, amountPaid: 0, grandTotal: owed, issuedDate: due, lineItems: [{ feeStructureId: fee, description: fee, total: owed }], ...extra }) as unknown as Invoice

const aatif: Child = { studentId: 'a', name: 'Aatif', invoices: [inv('1', 'a', '2026-07-30', 900, 'transport'), inv('2', 'a', '2026-08-03', 20000, 'adm'), inv('3', 'a', '2026-09-01', 20000, 'adm')], openingBalance: 0 }
const abdul: Child = { studentId: 'b', name: 'Abdul', invoices: [inv('4', 'b', '2026-07-15', 10700, 'first', { amountPaid: 300 })], openingBalance: 500 }
const describe_ = (i: Invoice) => i.lineItems?.[0]?.description ?? ''
const once = new Set(['adm'])

describe('owedLines', () => {
  const lines = owedLines([aatif, abdul], once, '2026-11-20', describe_)
  it('lists each child oldest first, the opening balance first, and marks the repeated copy', () => {
    expect(lines.map((l) => l.key)).toEqual(['1', '2', '3', 'opening:b', '4'])
    expect(lines.find((l) => l.key === '3')!.duplicate).toBe(true)
    expect(lines.find((l) => l.key === '2')!.duplicate).toBe(false)
    expect(lines.find((l) => l.key === '4')!.partPaid).toBe(true)
    expect(lines.find((l) => l.key === '1')!.daysLate).toBe(113)
  })
  it('duplicates start unticked', () => {
    expect([...defaultIncluded(lines)]).toEqual(['1', '2', 'opening:b', '4'])
  })
})

describe('allocate', () => {
  const lines = owedLines([aatif, abdul], once, '2026-11-20', describe_)
  const included = defaultIncluded(lines)
  it('pays oldest first across children; cash over is change, never sent', () => {
    const a = allocate(lines, included, 50000, 'cash')
    expect(a.toCollect).toBe(32100)
    expect(a.applied).toBe(32100)
    expect(a.change).toBe(17900)
    expect(a.leftAfter).toBe(0)
  })
  it('a part payment clears the oldest and part-pays the next', () => {
    const a = allocate(lines, included, 1500, 'cash')
    expect(a.paying.get('opening:b')).toBe(500)
    expect(a.paying.get('4')).toBe(1000)
    expect(a.cleared).toBe(1)
    expect(a.partPaid).toBe(1)
    expect(a.byChild.get('b')).toBe(1500)
  })
  it('a bank transfer can not pay more than is owed', () => {
    expect(allocate(lines, included, 50000, 'bank_transfer').overpaid).toBe(true)
  })
})

describe('receipts', () => {
  const lines = owedLines([aatif, abdul], once, '2026-11-20', describe_)
  it('one invoice alone is that child\'s own receipt with the invoiceId shape', () => {
    const paying = new Map([['4', 900]])
    expect(receiptPlan(lines, paying)).toEqual({ kind: 'own', studentId: 'b' })
    expect(requestsFor(lines, paying)).toEqual([{ invoiceId: '4', amount: 900 }])
  })
  it('several children make one family receipt with applications, opening balance included', () => {
    const paying = new Map([['1', 900], ['2', 1000], ['opening:b', 500]])
    expect(receiptPlan(lines, paying)).toEqual({ kind: 'one', children: 2, invoices: 3 })
    expect(requestsFor(lines, paying)).toHaveLength(1)
    expect(requestsFor(lines, paying)[0]).toMatchObject({ amount: 2400, applications: [{ invoiceId: '1', amount: 900 }, { invoiceId: '2', amount: 1000 }, { targetType: 'opening_balance', studentId: 'b', amount: 500 }] })
  })
  it('one invoice with a sibling\'s earlier balance becomes two receipts, never a refusal', () => {
    const paying = new Map([['1', 900], ['opening:b', 500]])
    const lines2 = owedLines([aatif, abdul], once, '2026-11-20', describe_)
    expect(requestsFor(lines2, paying)).toEqual([
      { invoiceId: '1', amount: 900 },
      { amount: 500, applications: [{ targetType: 'opening_balance', studentId: 'b', amount: 500 }] },
    ])
    expect(receiptPlan(lines2, paying)).toEqual({ kind: 'several', count: 2 })
  })

  it('with the multi-leg contract (edforge#1766) the same mix is one payment and one receipt', () => {
    const paying = new Map([['1', 900], ['opening:b', 500]])
    const lines2 = owedLines([aatif, abdul], once, '2026-11-20', describe_)
    expect(requestsFor(lines2, paying, new Map(), true)).toEqual([
      { amount: 1400, applications: [{ invoiceId: '1', amount: 900 }, { targetType: 'opening_balance', studentId: 'b', amount: 500 }] },
    ])
    expect(receiptPlan(lines2, paying, true)).toEqual({ kind: 'one', children: 2, invoices: 2 })
  })

  it('more than 20 entries make two receipts', () => {
    const many: Child = { studentId: 'm', name: 'M', invoices: Array.from({ length: 21 }, (_, i) => inv(`m${i}`, 'm', `2026-08-${String(i + 1).padStart(2, '0')}`, 100, `f${i}`)), openingBalance: 0 }
    const l = owedLines([many], new Set(), '2026-11-20', describe_)
    const a = allocate(l, defaultIncluded(l), 2100, 'cash')
    expect(receiptPlan(l, a.paying)).toEqual({ kind: 'several', count: 2 })
  })
})

describe('presets', () => {
  it('oldest due, each child alone, and everything ticked', () => {
    const lines = owedLines([aatif, abdul], once, '2026-11-20', describe_)
    expect(presets(lines, defaultIncluded(lines), [aatif, abdul])).toEqual([
      { id: 'oldest', amount: 500 },
      { id: 'child:a', amount: 20900, studentId: 'a' },
      { id: 'child:b', amount: 11200, studentId: 'b' },
      { id: 'all', amount: 32100 },
    ])
  })
})
