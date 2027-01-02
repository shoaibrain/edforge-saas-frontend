import { describe, it, expect } from 'vitest'
import type { Invoice, Payment } from '@edforge/types'
import { buildInvoiceTimeline } from '../build-invoice-timeline'

function makeInvoice(overrides: Partial<Invoice> = {}): Invoice {
  return {
    id: 'inv-1',
    invoiceNumber: 'INV-420-2605-0157',
    studentAccountId: 'sa-1',
    studentId: 'stu-1',
    studentName: 'Aakriti Sah',
    schoolId: 'sch-1',
    schoolName: 'Test School',
    academicYear: '2083 BS',
    billingPeriod: 'Admission',
    lineItems: [],
    subtotal: 20000,
    taxTotal: 0,
    discountTotal: 0,
    grandTotal: 20000,
    amountPaid: 0,
    amountDue: 20000,
    currency: 'NPR',
    dueDate: '2026-05-14',
    issuedDate: '2026-05-12',
    status: 'issued',
    createdAt: '2026-05-12T08:00:00Z',
    updatedAt: '2026-05-12T08:00:00Z',
    ...overrides,
  }
}

function makePayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 'pay-1',
    invoiceId: 'inv-1',
    studentAccountId: 'sa-1',
    schoolId: 'sch-1',
    amount: 8000,
    currency: 'NPR',
    gateway: 'cash',
    status: 'completed',
    paidAt: '2026-06-08T10:00:00Z',
    paidBy: 'user-1',
    receiptNumber: 'RCP-420-2606-0002',
    metadata: {},
    refunds: [],
    createdAt: '2026-06-08T10:00:00Z',
    updatedAt: '2026-06-08T10:00:00Z',
    ...overrides,
  } as Payment
}

describe('buildInvoiceTimeline', () => {
  it('merges statusHistory and payments, newest first', () => {
    const invoice = makeInvoice({
      status: 'partially_paid',
      statusHistory: [
        { from: null, to: 'draft', changedAt: '2026-05-12T08:00:00Z', changedBy: 'Sita Adhikari' },
        { from: 'draft', to: 'issued', changedAt: '2026-05-12T09:00:00Z', changedBy: 'Sita Adhikari' },
        { from: 'issued', to: 'overdue', changedAt: '2026-05-15T00:00:00Z' },
        { from: 'overdue', to: 'partially_paid', changedAt: '2026-06-08T10:00:00Z' },
      ],
    })
    const events = buildInvoiceTimeline(invoice, [makePayment()])

    expect(events.map((e) => e.kind)).toEqual(['payment', 'overdue', 'issued', 'created'])
    expect(events[0].amount).toBe(8000)
    expect(events[0].receiptNumber).toBe('RCP-420-2606-0002')
    expect(events[3].by).toBe('Sita Adhikari')
  })

  it('places a payment dated by day only at the time it was recorded', () => {
    const invoice = makeInvoice({
      statusHistory: [{ from: 'draft', to: 'issued', changedAt: '2026-06-08T09:00:00Z', changedBy: 'Sita Adhikari' }],
    })
    const events = buildInvoiceTimeline(invoice, [makePayment({ paidAt: '2026-06-08' })])

    expect(events.map((e) => e.kind)).toEqual(['payment', 'issued'])
    expect(events[0]!.at).toBe('2026-06-08T10:00:00Z')
  })

  it('skips partially_paid transitions (the payment event covers them)', () => {
    const invoice = makeInvoice({
      statusHistory: [
        { from: 'issued', to: 'partially_paid', changedAt: '2026-06-08T10:00:00Z' },
      ],
    })
    expect(buildInvoiceTimeline(invoice, [])).toEqual([])
  })

  it('ranks a terminal paid transition above the payment that caused it on timestamp ties', () => {
    const invoice = makeInvoice({
      status: 'paid',
      statusHistory: [
        { from: 'issued', to: 'paid', changedAt: '2026-06-08T10:00:00Z' },
      ],
    })
    const events = buildInvoiceTimeline(invoice, [makePayment({ amount: 20000 })])
    expect(events.map((e) => e.kind)).toEqual(['paid', 'payment'])
  })

  it('synthesizes created/issued/overdue when statusHistory is absent', () => {
    const invoice = makeInvoice({ status: 'overdue' })
    const events = buildInvoiceTimeline(invoice, [])
    expect(events.map((e) => e.kind)).toEqual(['overdue', 'issued', 'created'])
    expect(events[2].at).toBe('2026-05-12T08:00:00Z')
  })

  it('synthesizes a cancelled event from updatedAt when history is absent', () => {
    const invoice = makeInvoice({ status: 'cancelled', updatedAt: '2026-05-20T12:00:00Z' })
    const events = buildInvoiceTimeline(invoice, [])
    expect(events[0]).toMatchObject({ kind: 'cancelled', at: '2026-05-20T12:00:00Z' })
  })

  it('propagates the cancel reason from statusHistory', () => {
    const invoice = makeInvoice({
      status: 'cancelled',
      statusHistory: [
        {
          from: 'issued',
          to: 'cancelled',
          changedAt: '2026-05-20T12:00:00Z',
          changedBy: 'Sita Adhikari',
          reason: 'Duplicate of INV-420-2605-0158',
        },
      ],
    })
    const events = buildInvoiceTimeline(invoice, [])
    expect(events[0]).toMatchObject({
      kind: 'cancelled',
      by: 'Sita Adhikari',
      reason: 'Duplicate of INV-420-2605-0158',
    })
  })

  it('ignores non-completed payments', () => {
    const invoice = makeInvoice({ statusHistory: [] })
    const events = buildInvoiceTimeline(invoice, [
      makePayment({ status: 'pending' } as Partial<Payment>),
      makePayment({ id: 'pay-2', status: 'failed' } as Partial<Payment>),
    ])
    expect(events.filter((e) => e.kind === 'payment')).toEqual([])
  })

  it('a payment shared with other targets counts only what went to this invoice', () => {
    const events = buildInvoiceTimeline(makeInvoice(), [
      makePayment({
        amount: 26650,
        invoiceId: null,
        applications: [
          { targetType: 'invoice', invoiceId: 'inv-other', amount: 4100 },
          { targetType: 'invoice', invoiceId: 'inv-1', amount: 4100 },
          { targetType: 'opening_balance', studentId: 'stu-1', amount: 18450 },
        ],
      }),
    ])

    expect(events.find((e) => e.kind === 'payment')?.amount).toBe(4100)
  })

  it('a breakdown that does not name this invoice applied nothing to it', () => {
    const events = buildInvoiceTimeline(makeInvoice(), [
      makePayment({
        amount: 26650,
        invoiceId: null,
        applications: [
          { targetType: 'invoice', invoiceId: 'inv-other', amount: 4100 },
          { targetType: 'opening_balance', studentId: 'stu-1', amount: 22550 },
        ],
      }),
    ])

    expect(events.find((e) => e.kind === 'payment')?.amount).toBe(0)
  })

  it('a payment with no breakdown counts in full', () => {
    const events = buildInvoiceTimeline(makeInvoice(), [makePayment({ amount: 8000 })])

    expect(events.find((e) => e.kind === 'payment')?.amount).toBe(8000)
  })

  it('adds one event per adjustment, with its source, amount, reason and actor (FIN-5.9)', () => {
    const events = buildInvoiceTimeline(
      makeInvoice({
        adjustments: [
          { id: 'a1', amount: 300, reason: 'Sibling discount', source: 'charge_adjustment', createdAt: '2026-06-05T00:00:00Z', createdBy: 'u-1' },
          { id: 'a2', amount: 200, reason: 'Fee waived', source: 'refund', refId: 'ref-1', createdAt: '2026-06-06T00:00:00Z', createdBy: 'u-2' },
        ],
      }),
      [],
    )
    const adjusted = events.filter((e) => e.kind === 'adjusted')
    expect(adjusted).toEqual([
      { kind: 'adjusted', at: '2026-06-06T00:00:00Z', by: 'u-2', reason: 'Fee waived', amount: 200, source: 'refund' },
      { kind: 'adjusted', at: '2026-06-05T00:00:00Z', by: 'u-1', reason: 'Sibling discount', amount: 300, source: 'charge_adjustment' },
    ])
  })
})

describe('after the only payment is voided', () => {
  const invoice = {
    id: 'inv-1',
    status: 'issued',
    statusHistory: [
      { from: null, to: 'draft', changedAt: '2026-01-01T09:00:00Z', changedBy: 'u1' },
      { from: 'draft', to: 'issued', changedAt: '2026-01-02T09:00:00Z', changedBy: 'u1' },
      { from: 'issued', to: 'paid', changedAt: '2026-01-03T09:00:00Z', changedBy: 'u1' },
      { from: 'paid', to: 'issued', changedAt: '2026-01-04T09:00:00Z', changedBy: 'u2' },
    ],
  } as unknown as Invoice
  const voided = makePayment({ status: 'cancelled', paidAt: '2026-01-03T09:00:00Z', createdAt: '2026-01-03T09:00:00Z', metadata: { voidedAt: '2026-01-04T09:00:00Z', voidReason: 'Wrong child' } })

  it('says issued once, shows the payment and its void, and never "paid"', () => {
    const events = buildInvoiceTimeline(invoice, [voided])
    expect(events.map((e) => e.kind)).toEqual(['voided', 'payment', 'issued', 'created'])
    expect(events[0]!.reason).toBe('Wrong child')
  })
})
