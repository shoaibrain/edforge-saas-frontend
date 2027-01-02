/**
 * The two receipts the approved receipt screen is drawn on: Amelia Adams's January
 * bill (R-1131, paid by bank transfer) and Blake Bennett's bus fee (R-1180, paid by
 * Apple Pay), on which a refund waits for the principal.
 *
 * Test only: never import this from application code.
 */

import type { Payment, Receipt, Refund } from '@aibrains/shared-types'
import { SAMPLE, name, relatedId, sampleFamily, staffNamed, studentNamed } from '.'
import { at } from './day'

const SCHOOL = SAMPLE.school.id
const currency = SAMPLE.school.currency as Payment['currency']
const cashier = () => SAMPLE.personas.find((x) => x.staffId === staffNamed('Kevin Doyle').id)!

interface Drawn {
  student: string
  number: string
  day: string
  time: string
  gateway: Payment['gateway']
  /** The bank's own reference; a payment without one shows none. */
  reference?: string
  invoice: string
  lines: readonly (readonly [string, number])[]
}

const DRAWN: readonly Drawn[] = [
  { student: 'Amelia Adams', number: 'R-1131', day: '2027-01-28', time: '16:15', gateway: 'bank_transfer', reference: '30418-22', invoice: 'INV-2026-0398', lines: [['January tuition', 5100], ['January residence fee', 2850]] },
  { student: 'Blake Bennett', number: 'R-1180', day: '2027-02-04', time: '15:40', gateway: 'stripe', invoice: 'INV-2026-0405', lines: [['Transport fee, November', 380], ['Transport fee, December', 380], ['Transport fee, January', 380]] },
]

function build(d: Drawn) {
  const s = studentNamed(d.student)
  const id = relatedId(s.id, 'c1000000')
  const invoiceId = relatedId(s.id, 'b4000000')
  const payer = name(sampleFamily(s.familyId).guardians[0])
  const amount = d.lines.reduce((n, [, a]) => n + a, 0)
  const paidAt = at(d.day, d.time)
  const by = cashier()
  const payment: Payment = {
    id, invoiceId, studentAccountId: relatedId(s.id, 'ac000000'), schoolId: SCHOOL, amount, currency, gateway: d.gateway, status: 'completed', paidAt, paidBy: by.userId, createdByName: name(by), payerName: payer,
    receiptNumber: d.number, metadata: {}, refunds: [], studentId: s.id, studentName: name(s), gradeLevel: s.gradeLevel, createdAt: paidAt, updatedAt: paidAt,
  }
  const drawn: Partial<Receipt> = {
    receiptNumber: d.number, paymentId: id, invoiceNumber: d.invoice, transactionId: d.reference ?? id, studentName: name(s), studentId: s.id, schoolName: SAMPLE.school.name,
    schoolAddress: '240 Linden Street, Ridgeton', schoolPhone: '(970) 555-0145', paidDate: d.day, amount, currency, gateway: d.gateway, paidBy: name(by),
    lineItems: d.lines.map(([description, total]) => ({ description, amount: total, quantity: 1, discount: 0, taxAmount: 0, total })),
  }
  const receipt = drawn as Receipt
  // Only what the receipt reads of its bill: the number, and that nothing is left on it.
  const invoice = { id: invoiceId, invoiceNumber: d.invoice, amountDue: 0, studentId: s.id, studentName: name(s), schoolId: SCHOOL }
  return { payment, receipt, invoice }
}

export const DRAWN_RECEIPTS = DRAWN.map(build)
export const [PAID_RECEIPT, WAITING_RECEIPT] = DRAWN_RECEIPTS

const refundOf = (status: Refund['status'], amount: number, refundedAt: string | null): Refund => ({
  id: relatedId(PAID_RECEIPT.payment.id, 'c2000000'), paymentId: PAID_RECEIPT.payment.id, amount, reason: 'Charged twice', status, refundedAt, createdAt: refundedAt ?? SAMPLE.now.iso,
})

export const refundedPayment = (): Payment => ({ ...PAID_RECEIPT.payment, status: 'refunded', refunds: [refundOf('completed', PAID_RECEIPT.payment.amount, at('2027-02-10', '09:30'))] })
export const voidedPayment = (): Payment => ({ ...PAID_RECEIPT.payment, status: 'cancelled' })

/** Voided 25 minutes after it was taken: the trail's entry, and the bill it opened again. */
export const voidedAudit = () => ({
  id: relatedId(PAID_RECEIPT.payment.id, 'c9000000'), action: 'payment.voided', subjectType: 'PAYMENT', subjectId: PAID_RECEIPT.payment.id, schoolId: SCHOOL, studentId: PAID_RECEIPT.payment.studentId,
  actorId: cashier().userId, reason: 'Wrong student chosen, taken again on the right one', amount: PAID_RECEIPT.payment.amount, occurredAt: at('2027-01-28', '16:40'),
})
export const reopenedBill = () => ({ ...PAID_RECEIPT.invoice, amountDue: PAID_RECEIPT.payment.amount })

/** The refund that waits on Blake's receipt, asked by the cashier the day before. */
export const waitingRefund = () => ({
  id: relatedId(WAITING_RECEIPT.payment.id, 'c3000000'), schoolId: SCHOOL, paymentId: WAITING_RECEIPT.payment.id, invoiceId: WAITING_RECEIPT.payment.invoiceId, studentId: WAITING_RECEIPT.payment.studentId, amount: WAITING_RECEIPT.payment.amount,
  currency, reason: 'Bus fee paid twice', status: 'pending_approval' as const, requestedBy: cashier().userId, requestedAt: at('2027-02-09', '15:20'), createdAt: at('2027-02-09', '15:20'), updatedAt: at('2027-02-09', '15:20'),
})
