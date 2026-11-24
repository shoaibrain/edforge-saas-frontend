import { describe, expect, it } from 'vitest'
import type { Payment } from '@edforge/types'
import { paymentShareRows, receiptShape } from '../receipt-shape'

const payment = (overrides: Partial<Payment>): Payment =>
  ({ id: 'pay-1', invoiceId: 'inv-1', amount: 1000, status: 'completed', gateway: 'cash', ...overrides }) as Payment

describe('receiptShape', () => {
  it('without the payment, is the invoice the page came from', () => {
    expect(receiptShape(undefined, 'inv-9')).toEqual({ kind: 'invoice', invoiceId: 'inv-9' })
    expect(receiptShape(null)).toEqual({ kind: 'invoice', invoiceId: null })
  })

  it('names each share from the targets', () => {
    const shape = receiptShape(
      payment({
        invoiceId: null,
        targets: [
          { kind: 'invoice', invoiceId: 'inv-a', invoiceNumber: 'INV-A', studentId: 'stu-a', studentName: 'Asha', amount: 600 },
          { kind: 'previous_balance', studentId: 'stu-a', studentName: 'Asha', asOf: '2026-04-14', amount: 400 },
        ],
      }),
    )
    expect(shape).toEqual({
      kind: 'allocation',
      rows: [
        { kind: 'invoice', invoiceId: 'inv-a', invoiceNumber: 'INV-A', studentId: 'stu-a', studentName: 'Asha', amount: 600 },
        { kind: 'previous', studentId: 'stu-a', studentName: 'Asha', asOf: '2026-04-14', amount: 400 },
      ],
    })
  })

  it('one invoice target is an invoice receipt', () => {
    const shape = receiptShape(
      payment({
        targets: [{ kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-1', studentId: 's', studentName: 'S', amount: 1000 }],
      }),
    )
    expect(shape).toEqual({ kind: 'invoice', invoiceId: 'inv-1' })
  })

  describe('without targets', () => {
    it('a plain invoice payment is an invoice receipt', () => {
      expect(receiptShape(payment({}))).toEqual({ kind: 'invoice', invoiceId: 'inv-1' })
    })

    it('takes unnamed shares from the applications', () => {
      const p = payment({
        invoiceId: null,
        amount: 1200,
        applications: [
          { targetType: 'invoice', invoiceId: 'inv-a', amount: 500 },
          { targetType: 'invoice', invoiceId: 'inv-b', amount: 300 },
          { targetType: 'opening_balance', studentId: 'stu-a', amount: 400 },
        ],
      })
      const rows = [
        { kind: 'invoice', invoiceId: 'inv-a', amount: 500 },
        { kind: 'invoice', invoiceId: 'inv-b', amount: 300 },
        { kind: 'previous', studentId: 'stu-a', amount: 400 },
      ]
      expect(receiptShape(p)).toEqual({ kind: 'allocation', rows })
      expect(paymentShareRows(p)).toEqual(rows)
    })

    it('puts a top-level invoice first, with what the previous balance did not take', () => {
      const p = payment({ amount: 1000, applications: [{ targetType: 'opening_balance', amount: 250 }] })
      expect(receiptShape(p)).toEqual({
        kind: 'allocation',
        rows: [
          { kind: 'invoice', invoiceId: 'inv-1', amount: 750 },
          { kind: 'previous', studentId: undefined, amount: 250 },
        ],
      })
    })
  })
})
