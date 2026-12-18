import { describe, expect, it } from 'vitest'
import type { StudentAccount } from '@edforge/types'
import { owedSummary } from '../../../../../../packages/finance-services/src/utils/owed'
import { summaryOf } from '../../../lib/finance/__tests__/summary-fixture'
import { ageingOf, callRows, leadOf, noCallRowsReason, notStarted, ownDrawer, telHref } from '../overview-view'

const YEAR = summaryOf({
  totalInvoiced: 20000,
  totalCollected: 8000,
  outstanding: 12000,
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 1, amount: 4000 },
    { label: '1-30', minDays: 1, maxDays: 30, count: 1, amount: 3000 },
    { label: '31-60', minDays: 31, maxDays: 60, count: 1, amount: 2000 },
    { label: '60+', minDays: 61, maxDays: null, count: 1, amount: 3000 },
  ],
  overdueAccounts: { over30: 7, asOf: '2026-11-22' },
})

const acc = (over: Partial<StudentAccount>): StudentAccount => ({ id: 'a', studentId: 's', schoolId: 'x', studentName: 'Asha Rai', balance: 0, totalPaid: 0, lastPaymentDate: null, createdAt: '', updatedAt: '', ...over })

describe('overview figures (F-3)', () => {
  it('leads with the server count of accounts more than 30 days late and the money past 30 days', () => {
    expect(leadOf(YEAR, owedSummary(YEAR))).toEqual({ families: 7, amount: 5000 })
    // No server count: the money past 30 days still leads, never a made-up count.
    expect(leadOf({ ...YEAR, overdueAccounts: undefined }, owedSummary(YEAR))).toEqual({ families: null, amount: 5000 })
  })

  it('ages what is still to come in, in the owed model', () => {
    expect(ageingOf(owedSummary(YEAR))).toEqual({
      total: 12000,
      bands: [
        { key: 'notDue', amount: 4000 },
        { key: 'late30', amount: 3000 },
        { key: 'late60', amount: 2000 },
        { key: 'over60', amount: 3000 },
      ],
    })
    expect(ageingOf({ ok: false, reason: 'mismatch' })).toBeNull()
  })

  it('keeps the server ranking, leaves out what is not late, and stops at five', () => {
    const rows = callRows([
      acc({ id: '1', daysLate: 40, overdueAmount: 100, payerContact: { name: ' Sita Rai ', phone: '9800000000', source: 'guardian' } }),
      acc({ id: '2', daysLate: 0, overdueAmount: 100 }),
      acc({ id: '3', daysLate: 20, overdueAmount: undefined }),
      ...[4, 5, 6, 7, 8].map((n) => acc({ id: String(n), daysLate: 10, overdueAmount: 50, studentFullName: 'Bina Lama', payerContact: null })),
    ])
    expect(rows.map((r) => r.accountId)).toEqual(['1', '4', '5', '6', '7'])
    expect(rows[0]).toMatchObject({ guardian: 'Sita Rai', student: 'Asha Rai', phone: '9800000000', daysLate: 40, amount: 100 })
    expect(rows[1]).toMatchObject({ guardian: null, student: 'Bina Lama', phone: null })
  })

  it('dials digits only, keeping a leading +', () => {
    expect(telHref('98510 23460')).toBe('tel:9851023460')
    expect(telHref(' +977 (984) 125-5102')).toBe('tel:+9779841255102')
  })

  it('a school that has billed and collected nothing has not started', () => {
    expect(notStarted(summaryOf({ totalInvoiced: 0, totalCollected: 0 }))).toBe(true)
    expect(notStarted(YEAR)).toBe(false)
  })

  it('ranks no families it cannot read, and says none are late only when nothing is', () => {
    const unread = { id: 'a', studentId: 's', studentName: 'A', daysLate: undefined, overdueAmount: undefined } as never
    expect(noCallRowsReason([unread], 4000)).toBe('unranked')
    expect(noCallRowsReason([unread], 0)).toBe('none')
    expect(noCallRowsReason([unread], null)).toBe('unranked')
    expect(noCallRowsReason([], null)).toBe('none')
  })

  it("counts a cashier's own drawer: their received payments that day, less completed refunds", () => {
    const p = (id: string, paidBy: string, amount: number, extra: object = {}) =>
      ({ id, paidBy, amount, gateway: 'cash', status: 'completed', paidAt: '2026-11-22', createdAt: '2026-11-22T04:00:00Z', refunds: [], ...extra }) as never
    const rows = [
      p('a', 'me', 1000, { refunds: [{ status: 'completed', amount: 200 }], status: 'partially_refunded' }),
      p('b', 'me', 500, { gateway: 'bank_transfer' }),
      p('c', 'other', 9000),
      p('d', 'me', 400, { status: 'failed' }),
      p('e', 'me', 300, { paidAt: '2026-11-21', createdAt: '2026-11-21T04:00:00Z' }),
    ]
    expect(ownDrawer(rows, '2026-11-22', 'Asia/Kathmandu', 'me')).toEqual({ total: 1300, count: 2, cash: 800 })
  })
})
