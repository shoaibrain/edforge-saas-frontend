import { describe, it, expect } from 'vitest'
import type { DashboardSummary, Payment } from '@edforge/types'
import { drawerDay, justPaid, momentOf, takenOn } from '../model'

const pay = (id: string, paidBy: string, gateway: string, amount: number, extra: Partial<Payment> = {}) =>
  ({ id, paidBy, gateway, amount, status: 'completed', paidAt: '2027-02-10T16:00:00Z', applications: [], ...extra }) as unknown as Payment

const today = '2027-02-10'
const zone = 'America/Denver'

const summary = (extra: Record<string, unknown> = {}) =>
  ({
    cashToday: { date: today, total: 38400, paymentCount: 14, byMethod: { cash: 6250, stripe: 20080, cheque: 6970, bank_transfer: 5100 } },
    paymentsByGateway: { cash: 3, stripe: 8, cheque: 2, bank_transfer: 1 },
    ...extra,
  }) as unknown as DashboardSummary

describe('the drawer', () => {
  it('is the server’s own totals and counts, cash first and the check and bank last', () => {
    const day = drawerDay(summary(), today)!
    expect([day.total, day.count, day.cash]).toEqual([38400, 14, 6250])
    expect(day.rows).toEqual([
      { method: 'cash', amount: 6250, count: 3 },
      { method: 'stripe', amount: 20080, count: 8 },
      { method: 'cheque', amount: 6970, count: 2 },
      { method: 'bank_transfer', amount: 5100, count: 1 },
    ])
  })

  it('says nothing at all from an answer that is partial, missing or for another day', () => {
    expect(drawerDay(summary({ truncated: true }), today)).toBeNull()
    expect(drawerDay(summary({ cashToday: undefined }), today)).toBeNull()
    expect(drawerDay(summary(), '2027-02-11')).toBeNull()
    expect(drawerDay(undefined, today)).toBeNull()
  })

  it('lists today’s completed receipts, newest first', () => {
    const list = [
      pay('a', 'me', 'cash', 100),
      pay('b', 'me', 'cheque', 50, { paidAt: '2027-02-10T17:00:00Z' }),
      pay('d', 'me', 'cash', 40, { paidAt: '2027-02-09T16:00:00Z' }),
      pay('e', 'me', 'cash', 70, { status: 'cancelled' }),
    ]
    expect(takenOn(list, today, zone).map((p) => p.id)).toEqual(['b', 'a'])
  })
})

describe('a payment that may be this one already', () => {
  const at = Date.parse('2027-02-10T16:05:00Z')

  it('finds one for a ticked bill in the last ten minutes', () => {
    expect(justPaid([pay('a', 'me', 'cash', 100, { invoiceId: 'inv-1' })], new Set(['inv-1']), at)?.id).toBe('a')
  })

  it('ignores an older one and one for another bill', () => {
    const list = [pay('a', 'me', 'cash', 100, { invoiceId: 'inv-1' })]
    expect(justPaid(list, new Set(['inv-2']), at)).toBeNull()
    expect(justPaid(list, new Set(['inv-1']), at + 20 * 60_000)).toBeNull()
  })
})

describe('a payment given only its day', () => {
  const dayOnly = pay('f', 'me', 'cash', 30, { paidAt: today, createdAt: '2027-02-10T20:15:00Z' })

  it('is timed by when it was recorded, never as midnight UTC', () => {
    expect(momentOf(dayOnly)).toBe('2027-02-10T20:15:00Z')
    expect(takenOn([dayOnly], today, zone)).toHaveLength(1)
  })

  it('still warns in the ten minutes after it', () => {
    const paid = { ...dayOnly, invoiceId: 'inv-1' }
    expect(justPaid([paid], new Set(['inv-1']), Date.parse('2027-02-10T20:20:00Z'))?.id).toBe('f')
  })
})
