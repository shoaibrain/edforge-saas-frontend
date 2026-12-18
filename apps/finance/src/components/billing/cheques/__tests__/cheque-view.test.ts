import { describe, expect, it } from 'vitest'
import type { Payment } from '@edforge/types'
import { BIG_AT, billsOf, chequeReference, daysBetween, isWaiting, matchesCheque, settledThisWeek, totalOf, waitGroupOf, waitingCheques } from '../cheque-view'
import { amountInWords } from '../cheque-words'

const TZ = 'Asia/Kathmandu'
const pay = (over: Partial<Payment>): Payment =>
  ({
    id: 'p',
    schoolId: 's',
    amount: 1000,
    currency: 'NPR',
    gateway: 'cheque',
    status: 'completed',
    clearance: 'pending',
    paidAt: '2026-12-16T04:30:00Z',
    createdAt: '2026-12-16T04:30:00Z',
    receiptNumber: 'R-1',
    ...over,
  }) as Payment

describe('which cheques are waiting', () => {
  it('is a completed cheque whose clearance is pending, and nothing else', () => {
    expect(isWaiting(pay({}))).toBe(true)
    expect(isWaiting(pay({ clearance: 'cleared' }))).toBe(false)
    expect(isWaiting(pay({ clearance: 'bounced', status: 'cancelled' }))).toBe(false)
    expect(isWaiting(pay({ clearance: undefined }))).toBe(false)
    expect(isWaiting(pay({ gateway: 'cash' }))).toBe(false)
    expect(isWaiting(pay({ status: 'cancelled' }))).toBe(false)
  })

  it('orders oldest first, counts school days, and calls past 2 days longer than usual', () => {
    const list = waitingCheques(
      [
        pay({ id: 'today', paidAt: '2026-12-16T04:30:00Z' }),
        pay({ id: 'old', paidAt: '2026-12-12T04:30:00Z' }),
        pay({ id: 'two', paidAt: '2026-12-14T04:30:00Z' }),
        pay({ id: 'done', clearance: 'cleared', paidAt: '2026-12-01T04:30:00Z' }),
      ],
      '2026-12-16',
      TZ,
    )
    expect(list.map((c) => [c.payment.id, c.days, c.late])).toEqual([
      ['old', 4, true],
      ['two', 2, false],
      ['today', 0, false],
    ])
    expect(list.map(waitGroupOf)).toEqual(['late', 'usual', 'recent'])
    expect(totalOf(list)).toBe(3000)
  })

  it('reads the received day in the school time zone', () => {
    const [c] = waitingCheques([pay({ paidAt: '2026-12-15T19:00:00Z' })], '2026-12-16', TZ)
    expect(c!.received).toBe('2026-12-16')
    expect(daysBetween('2026-12-16', '2026-12-16')).toBe(0)
  })

  it('reads settled cheques of the last seven days, newest first', () => {
    const settled = settledThisWeek(
      [
        pay({ id: 'a', clearance: 'cleared', clearanceAt: '2026-12-15T05:00:00Z' }),
        pay({ id: 'b', clearance: 'bounced', status: 'cancelled', clearanceAt: '2026-12-16T05:00:00Z' }),
        pay({ id: 'old', clearance: 'cleared', clearanceAt: '2026-12-08T05:00:00Z' }),
        pay({ id: 'wait' }),
      ],
      '2026-12-16',
      TZ,
    )
    expect(settled.map((s) => [s.payment.id, s.outcome])).toEqual([
      ['b', 'bounced'],
      ['a', 'cleared'],
    ])
  })

  it('keeps the counter reference as typed and finds a cheque by it', () => {
    const p = pay({ gatewayTransactionId: '  Nabil Bank 330951 ', studentName: 'Sneha Karki', payerName: 'Bimala Karki', receiptNumber: 'R-1180' })
    expect(chequeReference(p)).toBe('Nabil Bank 330951')
    expect(chequeReference(pay({ gatewayTransactionId: '   ' }))).toBeUndefined()
    for (const q of ['sneha', 'BIMALA', '330951', 'r-1180']) expect(matchesCheque(p, q)).toBe(true)
    expect(matchesCheque(p, 'aarav')).toBe(false)
  })

  it('names the bills a bounce reopens', () => {
    expect(billsOf(pay({ invoiceNumber: 'INV-1' }))).toEqual(['INV-1'])
    expect(
      billsOf(pay({ invoiceNumber: 'INV-1', targets: [{ kind: 'invoice', invoiceNumber: 'INV-2' }, { kind: 'previous_balance' }, { kind: 'invoice', invoiceNumber: 'INV-3' }] as Payment['targets'] })),
    ).toEqual(['INV-2', 'INV-3'])
    expect(BIG_AT).toBe(12)
  })
})

describe('amount in words', () => {
  it('groups by lakh and crore for south-asian numbers', () => {
    expect(amountInWords(14400, 'south_asian')).toBe('Fourteen thousand four hundred only')
    expect(amountInWords(9100, 'south_asian')).toBe('Nine thousand one hundred only')
    expect(amountInWords(250075, 'south_asian')).toBe('Two lakh fifty thousand seventy-five only')
    expect(amountInWords(12_345_678, 'south_asian')).toBe('One crore twenty-three lakh forty-five thousand six hundred seventy-eight only')
  })

  it('groups by million otherwise, whole units only', () => {
    expect(amountInWords(1_250_000, 'international')).toBe('One million two hundred fifty thousand only')
    expect(amountInWords(18000.5, 'international')).toBe('Eighteen thousand only')
    expect(amountInWords(0, 'international')).toBe('Zero only')
  })
})
