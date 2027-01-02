import { describe, expect, it } from 'vitest'
import type { Payment } from '@edforge/types'
import { NOT_CASH, everReceived, moneyIn, paidAndTakenBy, reachesPast, receivedIn, refundReason, takenBack, takenBackIn } from '../payments-list'

const TZ = 'America/Denver'
const pay = (id: string, o: Record<string, unknown> = {}) =>
  ({ id, status: 'completed', amount: 100, gateway: 'cash', paidBy: 'kevin', paidAt: '2027-02-10T16:00:00.000Z', createdAt: '2027-02-10T16:00:00.000Z', refunds: [], ...o }) as unknown as Payment
const refund = (amount: number, refundedAt: string, o: Record<string, unknown> = {}) => ({ id: refundedAt, amount, status: 'completed', refundedAt, createdAt: refundedAt, ...o })
const FEB = { from: '2027-02-01', to: '2027-02-28' }

describe('what came in', () => {
  it('reads the day in the school’s own zone, latest first, and one person’s own', () => {
    const lateYesterday = pay('y', { paidAt: '2027-02-10T05:30:00.000Z' })
    const early = pay('a')
    const late = pay('b', { paidAt: '2027-02-10T17:00:00.000Z', createdAt: '2027-02-10T17:00:00.000Z', paidBy: 'maria' })
    const day = { from: '2027-02-10', to: '2027-02-10' }
    expect(receivedIn([lateYesterday, early, late], day, TZ).map((p) => p.id)).toEqual(['b', 'a'])
    expect(receivedIn([lateYesterday, early, late], day, TZ, 'kevin').map((p) => p.id)).toEqual(['a'])
  })

  it('narrows by how it was paid, by anything but cash, and by who took it', () => {
    const rows = [pay('cash'), pay('card', { gateway: 'stripe' }), pay('cheque', { gateway: 'cheque', paidBy: 'maria' })]
    expect(paidAndTakenBy(rows, 'stripe', undefined).map((p) => p.id)).toEqual(['card'])
    expect(paidAndTakenBy(rows, NOT_CASH, undefined).map((p) => p.id)).toEqual(['card', 'cheque'])
    expect(paidAndTakenBy(rows, NOT_CASH, 'maria').map((p) => p.id)).toEqual(['cheque'])
    expect(moneyIn(rows)).toBe(300)
  })

  it('keeps every day, and a payment since voided, but not one that never came in', () => {
    const old = pay('old', { createdAt: '2025-05-01T16:00:00.000Z' })
    const voided = pay('v', { status: 'cancelled', metadata: { voidedAt: '2027-02-09T18:00:00.000Z' }, createdAt: '2027-02-09T16:00:00.000Z' })
    expect(everReceived([old, voided, pay('failed', { status: 'failed' }), pay('new')]).map((p) => p.id)).toEqual(['new', 'v', 'old'])
  })

  it('knows when the pages read go back past a day', () => {
    expect(reachesPast([pay('a')], '2027-02-10', TZ)).toBe(false)
    const jan = '2027-01-31T18:00:00.000Z'
    expect(reachesPast([pay('a'), pay('b', { createdAt: jan, paidAt: jan })], '2027-02-01', TZ)).toBe(true)
    // The server orders by the day taken or voided, so any later date keeps the reading going.
    expect(reachesPast([pay('recorded-earlier', { createdAt: jan })], '2027-02-01', TZ)).toBe(false)
    expect(reachesPast([pay('paid-earlier', { paidAt: jan })], '2027-02-01', TZ)).toBe(false)
    expect(reachesPast([pay('voided', { status: 'cancelled', createdAt: jan, paidAt: jan, metadata: { voidedAt: '2027-02-03T18:00:00.000Z' } })], '2027-02-01', TZ)).toBe(false)
    expect(reachesPast([], '2027-02-01', TZ)).toBe(false)
  })
})

describe('what was taken back', () => {
  it('says voided with its reason, refunded with the sum and the last reason, or nothing', () => {
    const voided = pay('v', { status: 'cancelled', metadata: { voidedAt: '2027-02-09T18:00:00.000Z', voidReason: 'Wrong student' } })
    expect(takenBack(voided)).toMatchObject({ what: 'voided', amount: 100, reason: 'Wrong student' })
    const twice = pay('r', { status: 'partially_refunded', refunds: [refund(20, '2027-02-08T18:00:00.000Z', { reason: 'Second' }), refund(10, '2027-02-05T18:00:00.000Z', { reason: 'First' }), refund(50, '2027-02-09T18:00:00.000Z', { status: 'failed' })] })
    expect(takenBack(twice)).toEqual({ what: 'refunded', at: '2027-02-08T18:00:00.000Z', amount: 30, reason: 'Second' })
    expect(takenBack(pay('ok'))).toBeNull()
  })

  it('leaves the request’s id out of the reason', () => {
    expect(refundReason('Refund request 0a1b2c3d-1111-2222-3333-444455556666: Paid twice')).toBe('Paid twice')
    expect(refundReason('Paid twice')).toBe('Paid twice')
  })

  it('lists each once, by when it was taken back, whichever status read found it', () => {
    const a = pay('a', { status: 'refunded', refunds: [refund(100, '2027-02-08T18:00:00.000Z')] })
    const b = pay('b', { status: 'refunded', refunds: [refund(100, '2027-02-09T18:00:00.000Z')] })
    const january = pay('j', { status: 'refunded', paidAt: '2027-01-20T18:00:00.000Z', refunds: [refund(100, '2027-02-09T18:00:00.000Z')] })
    expect(takenBackIn([a, b, a, january, pay('ok')], FEB, TZ).map((p) => p.id)).toEqual(['b', 'a'])
  })
})
