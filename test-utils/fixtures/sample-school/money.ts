/**
 * The sample school's late invoices and this morning's payments (figures in `drawn.ts`), in the
 * published shapes. Every other invoice and payment of the year is not held here.
 *
 * Test only: never import this from application code.
 */

import type { BillingAccount, Invoice, Payment } from '@aibrains/shared-types'
import { SAMPLE, name, relatedId, sampleFamily, sampleStudent, staffNamed, studentNamed } from '.'
import { at } from './day'
import { COUNTER_TODAY, FAMILY_PAID, LATEST_RECEIPT, LATE_BILLS } from './drawn'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const currency = SAMPLE.school.currency as Invoice['currency']
const MONTHS = {
  Nov: { name: 'November', issued: '2026-11-10', due: '2026-11-30', id: 'b1100000' },
  Dec: { name: 'December', issued: '2026-12-10', due: '2026-12-30', id: 'b1200000' },
  Jan: { name: 'January', issued: '2027-01-10', due: '2027-01-30', id: 'b0100000' },
} as const
/** Tuition is billed each month from August, so six bills have gone out before February's. */
const BILLS_SENT = 6
const accountId = (studentId: string) => relatedId(studentId, 'ac000000')
export const daysLate = (due: string) => Math.max(0, Math.round((Date.parse(TODAY) - Date.parse(due)) / 86_400_000))

let undrawn = 500
/** The 24 late invoices, the oldest first. */
export const LATE_INVOICES: readonly Invoice[] = LATE_BILLS.flatMap(({ student, lines, months, drawn }) => {
  const s = studentNamed(student)
  return months.map((m): Invoice => {
    const month = MONTHS[m]
    const id = relatedId(s.id, month.id)
    const lineItems = Object.entries(lines).map(([what, amount], i) => ({
      id: relatedId(id, `b2${String(i).padStart(6, '0')}`), feeStructureId: relatedId(SCHOOL, `fe${String(i).padStart(6, '0')}`),
      description: what === 'Tuition' ? `${month.name} tuition` : what, amount, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: amount,
      feeType: what === 'Tuition' ? 'tuition' : what === 'Residence' ? 'hostel' : 'transport',
    }))
    const total = lineItems.reduce((n, l) => n + l.total, 0)
    return {
      id, invoiceNumber: `INV-2026-${drawn?.[m] ?? String(++undrawn).padStart(4, '0')}`, studentAccountId: accountId(s.id), studentId: s.id, studentName: name(s), schoolId: SCHOOL, schoolName: SAMPLE.school.name,
      academicYear: SAMPLE.year.name, billingPeriod: `${month.name} ${month.due.slice(0, 4)}`, gradeLevel: s.gradeLevel, lineItems, subtotal: total, taxTotal: 0, discountTotal: 0, grandTotal: total, amountPaid: 0, amountDue: total,
      currency, dueDate: month.due, issuedDate: month.issued, status: 'overdue', createdAt: at(month.issued, '09:00'), updatedAt: at(month.due, '23:59'),
    }
  })
}).sort((a, b) => a.dueDate.localeCompare(b.dueDate))

/** The 14 accounts with something late, the longest late first. */
export const LATE_ACCOUNTS: readonly BillingAccount[] = LATE_BILLS.map(({ student, months }): BillingAccount => {
  const s = studentNamed(student)
  const mine = LATE_INVOICES.filter((i) => i.studentId === s.id)
  const owed = mine.reduce((n, i) => n + i.amountDue, 0)
  return {
    id: accountId(s.id), studentId: s.id, schoolId: SCHOOL, studentName: name(s), studentFullName: name(s), studentNumber: s.studentNumber, gradeLevel: s.gradeLevel, studentStatus: 'active',
    balance: owed, totalPaid: (BILLS_SENT - months.length) * mine[0].grandTotal, lastPaymentDate: { Nov: '2026-10-28', Dec: '2026-11-30', Jan: '2026-12-30' }[months[0]],
    overdueAmount: owed, openInvoiceCount: mine.length, oldestDueDate: mine[0].dueDate, daysLate: daysLate(mine[0].dueDate),
    createdAt: at(SAMPLE.year.startDate, '08:00'), updatedAt: at(TODAY, '08:00'),
  }
}).sort((a, b) => b.daysLate! - a.daysLate! || b.overdueAmount! - a.overdueAmount!)

const GATEWAY = { card: 'stripe', apple_pay: 'stripe', cash: 'cash', check: 'cheque', bank: 'bank_transfer' } as const
/** This morning's 14 payments, the latest first. */
export const PAYMENTS_TODAY: readonly Payment[] = COUNTER_TODAY.map((p, i): Payment => {
  const s = studentNamed(p.student)
  const taken = at(TODAY, p.at)
  const by = SAMPLE.personas.find((x) => x.staffId === staffNamed('Kevin Doyle').id)!
  return {
    id: relatedId(s.id, 'c0000000'), invoiceId: relatedId(s.id, 'b3000000'), studentAccountId: accountId(s.id), schoolId: SCHOOL, amount: p.amount, currency, gateway: GATEWAY[p.by], status: 'completed',
    paidAt: taken, paidBy: by.userId, createdByName: name(by), payerName: name(sampleFamily(sampleStudent(s.id).familyId).guardians[0]), receiptNumber: `R-${LATEST_RECEIPT - i}`, metadata: {}, refunds: [],
    studentId: s.id, studentName: name(s), gradeLevel: s.gradeLevel, createdAt: taken, updatedAt: taken,
  }
})

const PAID_BY = { card: 'stripe', bank: 'bank_transfer' } as const
/** The Carters' paid bills and the payment that settled each. */
export const FAMILY_BILLS_PAID: readonly { invoice: Invoice; payment: Payment }[] = FAMILY_PAID.map((p) => {
  const s = studentNamed(p.student)
  const month = MONTHS[p.month]
  const id = relatedId(s.id, month.id)
  const payer = sampleFamily(sampleStudent(s.id).familyId).guardians[0]
  const paidAt = at(p.paidOn, '18:05')
  const invoice: Invoice = {
    id, invoiceNumber: `INV-2026-${p.receipt.slice(2)}`, studentAccountId: accountId(s.id), studentId: s.id, studentName: name(s), schoolId: SCHOOL, schoolName: SAMPLE.school.name,
    academicYear: SAMPLE.year.name, billingPeriod: `${month.name} ${month.due.slice(0, 4)}`, gradeLevel: s.gradeLevel,
    lineItems: [{ id: relatedId(id, 'b2000000'), feeStructureId: relatedId(SCHOOL, 'fe000000'), description: `${month.name} tuition`, amount: p.amount, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: p.amount, feeType: 'tuition' }],
    subtotal: p.amount, taxTotal: 0, discountTotal: 0, grandTotal: p.amount, amountPaid: p.amount, amountDue: 0, currency, dueDate: month.due, issuedDate: month.issued, status: 'paid',
    createdAt: at(month.issued, '09:00'), updatedAt: paidAt,
  }
  const payment: Payment = {
    id: relatedId(id, 'c4000000'), invoiceId: id, studentAccountId: accountId(s.id), schoolId: SCHOOL, amount: p.amount, currency, gateway: PAID_BY[p.by], status: 'completed',
    paidAt, paidBy: payer.id, payerName: name(payer), receiptNumber: p.receipt, metadata: {}, refunds: [],
    studentId: s.id, studentName: name(s), gradeLevel: s.gradeLevel, createdAt: paidAt, updatedAt: paidAt,
  }
  return { invoice, payment }
})

/** The bill the invoice page is drawn with, and the three times it went to the family. */
export const DRAWN_INVOICE = LATE_INVOICES.find((i) => i.invoiceNumber === 'INV-2026-0412')!
/** `settled` leaves out the late reminder: a bill paid or voided before it was due to go. */
export const invoiceDelivery = (settled = false) => {
  const s = studentNamed('Ethan Carter')
  const to = name(sampleFamily(sampleStudent(s.id).familyId).guardians[0])
  return {
    kind: 'invoice' as const,
    id: DRAWN_INVOICE.id,
    state: 'delivered' as const,
    deliveryKnown: true,
    messages: [['2027-02-01', '09:00'], ['2027-01-27', '09:00'], ['2027-01-10', '10:02']].slice(settled ? 1 : 0).map(([day, time], i) => ({
      messageId: relatedId(DRAWN_INVOICE.id, `e${i + (settled ? 1 : 0)}000000`), sentAt: at(day, time), sentBy: 'system', state: 'delivered' as const, at: at(day, time),
      people: [{ name: to, state: 'delivered' as const, channels: {} }],
    })),
  }
}

/** The same bill, paid in full by card on the day the school is drawn. */
export const paidInvoice = (): Invoice => ({ ...DRAWN_INVOICE, status: 'paid', amountPaid: DRAWN_INVOICE.grandTotal, amountDue: 0, updatedAt: at(TODAY, '10:30') })
export const paidInvoicePayment = () => ({
  id: relatedId(DRAWN_INVOICE.id, 'c1000000'), invoiceId: DRAWN_INVOICE.id, studentAccountId: relatedId(DRAWN_INVOICE.studentId, 'ac000000'), schoolId: SCHOOL,
  amount: DRAWN_INVOICE.grandTotal, currency: DRAWN_INVOICE.currency, gateway: 'stripe' as const, status: 'completed' as const, paidAt: at(TODAY, '10:30'), paidBy: 'system',
  receiptNumber: 'R-1215', metadata: {}, refunds: [], studentId: DRAWN_INVOICE.studentId, createdAt: at(TODAY, '10:30'), updatedAt: at(TODAY, '10:30'),
})
export const voidedInvoice = (): Invoice => ({ ...DRAWN_INVOICE, status: 'cancelled', amountDue: 0, updatedAt: at(TODAY, '10:30') })

/** The same bill with a void the cashier asked for that morning, waiting for the principal. */
export const askedVoid = () => ({
  id: relatedId(DRAWN_INVOICE.id, 'd1000000'), schoolId: SCHOOL, kind: 'invoice_void' as const, status: 'pending' as const,
  reason: 'Billed at the wrong grade’s tuition.', amount: DRAWN_INVOICE.amountDue, currency: DRAWN_INVOICE.currency,
  studentIds: [DRAWN_INVOICE.studentId], targetId: DRAWN_INVOICE.id,
  requestedBy: SAMPLE.personas.find((p) => p.staffId === staffNamed('Kevin Doyle').id)!.userId,
  requestedAt: at(TODAY, '10:20'), updatedAt: at(TODAY, '10:20'),
})

/** That student's account, with who to call about it (`include=payerContact`). */
export const drawnAccount = (): BillingAccount => ({
  ...LATE_ACCOUNTS.find((a) => a.studentId === DRAWN_INVOICE.studentId)!,
  payerContact: { name: 'Sarah Carter', relationship: 'mother', phone: '(970) 555-0112', source: 'guardian' },
})

/** The year's fee structures as the fee setup screen draws them. Field trips carry no set price, so none is held. */
export const FEES = (
  [
    { key: 'tuition-lower', name: 'Tuition · K to 5', feeType: 'tuition', amount: 3600, frequency: 'monthly', grades: ['K', '1', '2', '3', '4', '5'] },
    { key: 'tuition-middle', name: 'Tuition · 6 to 8', feeType: 'tuition', amount: 4500, frequency: 'monthly', grades: ['6', '7', '8'] },
    { key: 'tuition-upper', name: 'Tuition · 9 to 12', feeType: 'tuition', amount: 5100, frequency: 'monthly', grades: ['9', '10', '11', '12'] },
    { key: 'residence', name: 'Residence fee', feeType: 'hostel', amount: 2850, frequency: 'monthly', grades: [], optIn: true, students: SAMPLE.counts.boarders },
    { key: 'transport', name: 'Transport fee', feeType: 'transport', amount: 380, frequency: 'monthly', grades: [], optIn: true, students: SAMPLE.counts.riders },
    { key: 'spring', name: 'Spring activities fee', feeType: 'miscellaneous', amount: 350, frequency: 'one_time', grades: [], optIn: true, students: 88 },
    { key: 'enrollment', name: 'Enrollment fee', feeType: 'admission', amount: 1500, frequency: 'one_time', grades: [], onEnrollment: true, students: 0 },
  ] as const
).map((f, i) => {
  const id = relatedId(SCHOOL, `fe${String(i).padStart(6, '0')}`)
  const students = 'students' in f ? f.students : SAMPLE.students.filter((s) => (f.grades as readonly string[]).includes(s.gradeLevel)).length
  const billed = students * f.amount * (f.frequency === 'monthly' ? BILLS_SENT : 1)
  return {
    structure: {
      id, schoolId: SCHOOL, name: f.name, academicYear: SAMPLE.year.name, academicYearId: SAMPLE.year.id, feeType: f.feeType, amount: f.amount, currency,
      taxRate: 0, taxType: 'none', frequency: f.frequency, gradeLevels: [...f.grades], isActive: true, assignmentMode: 'optIn' in f ? 'opt_in' : 'grade',
      autoApplyOnEnrollment: 'onEnrollment' in f, effectiveFrom: SAMPLE.year.startDate, createdAt: at(SAMPLE.year.startDate, '09:00'), updatedAt: at(SAMPLE.year.startDate, '09:00'),
    },
    usage: { familyId: id, feeStructureIds: [id], invoices: students && (f.frequency === 'monthly' ? students * BILLS_SENT : students), students, billed, paid: billed, drafts: 0, draftTotal: 0, agreements: 0, neverBilled: false },
  }
})
