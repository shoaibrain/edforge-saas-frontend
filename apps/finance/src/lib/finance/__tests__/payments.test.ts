import { describe, it, expect } from 'vitest'
import { drawerOn, groupByDay, isVoided, keptAmount, paymentDay, paymentMethod, totalsByMonth, type PaymentFigures } from '../payments'

const TZ = 'Asia/Kathmandu'
const pay = (o: Partial<PaymentFigures>): PaymentFigures => ({
  id: o.id ?? 'p',
  amount: 1500,
  gateway: 'cash',
  status: 'completed',
  paidAt: '2026-11-20T04:30:00Z',
  createdAt: '2026-11-20T04:30:00Z',
  refunds: [],
  metadata: {},
  ...o,
})

describe('payments', () => {
  it('keeps the amount minus completed refunds only', () => {
    const p = pay({ amount: 67150, status: 'partially_refunded', refunds: [
      { amount: 27150, status: 'completed', createdAt: '2026-11-20T05:00:00Z' },
      { amount: 500, status: 'pending', createdAt: '2026-11-20T05:00:00Z' },
    ] })
    expect(keptAmount(p)).toBe(40000)
  })
  it('leaves voided payments out', () => {
    const v = pay({ status: 'cancelled', metadata: { voidedAt: '2026-11-19T00:00:00Z' } })
    expect(isVoided(v)).toBe(true)
    expect(keptAmount(v)).toBe(0)
  })
  it('falls back to createdAt and uses the school day', () => {
    expect(paymentDay(pay({ paidAt: null, createdAt: '2026-11-19T20:00:00Z' }), TZ)).toBe('2026-11-20')
  })
  it('maps gateways to methods', () => {
    expect(paymentMethod('bank_transfer')).toBe('bank_transfer')
    expect(paymentMethod('esewa')).toBe('online')
  })
  it('totals by month and method', () => {
    const { months, all } = totalsByMonth([pay({}), pay({ gateway: 'cheque', amount: 2000 }), pay({ status: 'failed' })], TZ, 'bs')
    expect(months.get('2083-08')).toMatchObject({ cash: 1500, cheque: 2000, kept: 3500, count: 2 })
    expect(all.count).toBe(2)
  })
  it('groups by day, newest first', () => {
    const days = groupByDay([pay({ id: 'a', paidAt: '2026-11-19T04:00:00Z' }), pay({ id: 'b' }), pay({ id: 'c', paidAt: '2026-11-20T06:00:00Z', createdAt: '2026-11-20T06:00:00Z' })], TZ)
    expect(days.map((d) => d.day)).toEqual(['2026-11-20', '2026-11-19'])
    expect(days[0]?.payments.map((p) => p.id)).toEqual(['c', 'b'])
  })
  it('counts the drawer as cash in minus completed cash refunds that day', () => {
    const d = drawerOn('2026-11-20', [
      pay({ amount: 94450 }),
      pay({ amount: 67150, status: 'partially_refunded', paidAt: '2026-11-19T04:00:00Z', refunds: [{ amount: 27150, status: 'completed', refundedAt: '2026-11-20T05:00:00Z', createdAt: '2026-11-20T05:00:00Z' }] }),
      pay({ gateway: 'bank_transfer', amount: 3000 }),
      pay({ amount: 1500, status: 'cancelled', metadata: { voidedAt: 'x' } }),
    ], TZ)
    expect(d).toEqual({ cashIn: 94450, cashRefunded: 27150, inDrawer: 67300 })
  })
})

describe('paymentDay and paymentMoment with real-world dates', () => {
  it('a bare paid date is that day; an unreadable one falls back to when it was recorded', async () => {
    const { paymentDay, paymentMoment } = await import('../payments')
    expect(paymentDay({ paidAt: '2026-11-20', createdAt: '2026-11-20T19:33:41.140Z' }, 'Asia/Kathmandu')).toBe('2026-11-20')
    expect(paymentDay({ paidAt: 'not-a-date', createdAt: '2026-11-12T19:39:03.204Z' }, 'Asia/Kathmandu')).toBe('2026-11-13')
    expect(paymentMoment({ paidAt: '2026-11-20', createdAt: '2026-11-20T19:33:41.140Z' })).toBe('2026-11-20T19:33:41.140Z')
  })
})

describe('a paid day years away from the recording', () => {
  it('falls back to the day it was recorded', async () => {
    const { paymentDay } = await import('../payments')
    expect(paymentDay({ paidAt: '2099-01-01', createdAt: '2026-11-12T19:39:02.473Z' }, 'Asia/Kathmandu')).toBe('2026-11-13')
  })
})
