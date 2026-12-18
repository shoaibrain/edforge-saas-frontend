/**
 * F-5 — the counter's workspace rules: who is expected today (a plan part due
 * today, a promise to pay today, joined from the account rows until the server
 * lists it), who owes, the drawer's figures, and the ten-minute warning.
 */
import { describe, expect, it } from 'vitest'
import type { Payment, StudentAccount } from '@edforge/types'
import { drawerFigures, expectedToday, owingRows, recentPayment } from '../counter-desk'

const TODAY = '2026-12-16'
const account = (studentId: string, over: Partial<StudentAccount> = {}): StudentAccount => ({
  id: `acc-${studentId}`,
  studentId,
  schoolId: 'sch-1',
  studentName: `Student ${studentId}`,
  balance: 5000,
  totalPaid: 0,
  lastPaymentDate: null,
  createdAt: '',
  updatedAt: '',
  ...over,
})
const plan = (studentId: string, parts: { dueDate: string; amount: number; owed?: number; state?: 'kept' | 'due' | 'upcoming' | 'late' }[], state: 'active' | 'broken' = 'active') => ({
  id: `plan-${studentId}`,
  studentId,
  state,
  instalments: parts.map((p, i) => ({ seq: i + 1, ...p })),
})
const payment = (id: string, over: Partial<Payment> = {}): Payment =>
  ({ id, invoiceId: null, studentAccountId: null, schoolId: 'sch-1', amount: 1000, currency: 'NPR', gateway: 'cash', status: 'completed', paidAt: `${TODAY}T04:00:00.000Z`, paidBy: 'u-1', receiptNumber: `R-${id}`, metadata: {}, refunds: [], createdAt: `${TODAY}T04:00:00.000Z`, updatedAt: '', ...over }) as Payment

describe('expected at the counter today (gap B, joined client-side)', () => {
  it('lists a plan part due today and a promise to pay today, with the guardian; plan parts first', () => {
    const rows = expectedToday(
      [
        account('s1', { studentFullName: 'Bishal Thapa', promise: { id: 'p1', amount: 4100, promisedDate: TODAY, state: 'pending' }, payerContact: { name: 'Ram Thapa', phone: '98', source: 'guardian' } }),
        account('s2', { studentFullName: 'Sneha Rai', instalmentPlan: plan('s2', [{ dueDate: '2026-11-16', amount: 3950, state: 'kept' }, { dueDate: TODAY, amount: 3950, owed: 3900, state: 'due' }, { dueDate: '2027-01-16', amount: 3950 }, { dueDate: '2027-02-16', amount: 3950 }]) }),
      ],
      TODAY,
    )
    expect(rows.map((r) => [r.name, r.why, r.amount])).toEqual([
      ['Sneha Rai', { kind: 'plan', part: 2, of: 4 }, 3900],
      ['Bishal Thapa', { kind: 'promise' }, 4100],
    ])
    expect(rows[1]).toMatchObject({ guardian: 'Ram Thapa', phone: '98' })
  })

  it('leaves out a promise for another day, a kept or broken plan, and a cancelled promise; one row per student', () => {
    const rows = expectedToday(
      [
        account('s1', { promise: { id: 'p1', amount: 4100, promisedDate: '2026-12-17', state: 'pending' } }),
        account('s2', { promise: { id: 'p2', amount: 900, promisedDate: TODAY, state: 'cancelled' } }),
        account('s3', { instalmentPlan: plan('s3', [{ dueDate: TODAY, amount: 1000, state: 'kept' }, { dueDate: '2027-01-01', amount: 1000 }]) }),
        account('s4', { instalmentPlan: plan('s4', [{ dueDate: TODAY, amount: 1000 }, { dueDate: '2027-01-01', amount: 1000 }], 'broken') }),
        account('s5', { promise: { id: 'p5', amount: 700, promisedDate: TODAY, state: 'pending' }, instalmentPlan: plan('s5', [{ dueDate: TODAY, amount: 1500 }, { dueDate: '2027-01-01', amount: 1500 }]) }),
      ],
      TODAY,
    )
    expect(rows.map((r) => [r.studentId, r.why.kind, r.amount])).toEqual([['s5', 'plan', 1500]])
  })
})

describe('who owes money', () => {
  it('only those who owe, the most recent at the counter first, never paid last', () => {
    const rows = owingRows(
      [
        account('a', { studentName: 'A', lastPaymentDate: '2026-12-01', daysLate: 27 }),
        account('b', { studentName: 'B', lastPaymentDate: null }),
        account('c', { studentName: 'C', lastPaymentDate: '2026-12-15' }),
        account('d', { studentName: 'D', balance: 0, lastPaymentDate: '2026-12-16' }),
      ],
      6,
    )
    expect(rows.map((r) => [r.studentId, r.daysLate])).toEqual([['c', 0], ['a', 27], ['b', 0]])
  })
})

describe('the drawer', () => {
  const day = [
    payment('1', { amount: 6300, gateway: 'esewa', createdAt: `${TODAY}T03:56:00.000Z` }),
    payment('2', { amount: 2000, createdAt: `${TODAY}T03:25:00.000Z` }),
    payment('3', { amount: 1500, createdAt: `${TODAY}T05:00:00.000Z`, refunds: [{ id: 'r', paymentId: '3', amount: 500, reason: '', status: 'completed', refundedAt: `${TODAY}T06:00:00.000Z`, createdAt: '' }] }),
    payment('4', { amount: 9000, status: 'cancelled', metadata: { voidedAt: TODAY } }),
    payment('5', { amount: 4000, paidAt: '2026-12-15T04:00:00.000Z', createdAt: '2026-12-15T04:00:00.000Z' }),
    payment('6', { amount: 800, paidBy: 'u-2', gateway: 'bank_transfer', createdAt: `${TODAY}T04:30:00.000Z` }),
  ]

  it('totals what was kept today, each way of paying with its count, cash to count, the first and last receipt', () => {
    const d = drawerFigures(day, TODAY, 'UTC')
    expect(d.total).toBe(6300 + 2000 + 1000 + 800)
    expect(d.count).toBe(4)
    expect(d.methods).toEqual([
      { gateway: 'esewa', count: 1, amount: 6300 },
      { gateway: 'cash', count: 2, amount: 3000 },
      { gateway: 'bank_transfer', count: 1, amount: 800 },
    ])
    expect(d.cash).toBe(3000)
    expect(d.since).toBe(`${TODAY}T03:25:00.000Z`)
    expect(d.last?.id).toBe('3')
    expect(d.rows.map((p) => p.id)).toEqual(['3', '6', '1', '2'])
  })

  it("a cashier's drawer counts only their own payments", () => {
    const d = drawerFigures(day, TODAY, 'UTC', 'u-2')
    expect([d.total, d.count, d.cash, d.last?.id]).toEqual([800, 1, 0, '6'])
  })
})

describe('the ten-minute warning', () => {
  const now = Date.parse(`${TODAY}T04:10:00.000Z`)
  it('names the payment made less than ten minutes ago, and how long ago', () => {
    expect(recentPayment([payment('a', { createdAt: `${TODAY}T04:06:00.000Z` })], now)).toMatchObject({ payment: { id: 'a' }, minutes: 4 })
  })
  it('ignores a voided or failed one and one ten minutes old or more', () => {
    expect(
      recentPayment(
        [
          payment('v', { createdAt: `${TODAY}T04:08:00.000Z`, status: 'cancelled', metadata: { voidedAt: TODAY } }),
          payment('f', { createdAt: `${TODAY}T04:08:00.000Z`, status: 'failed' }),
          payment('o', { createdAt: `${TODAY}T04:00:00.000Z` }),
        ],
        now,
      ),
    ).toBeNull()
    expect(recentPayment(undefined, now)).toBeNull()
  })
})
