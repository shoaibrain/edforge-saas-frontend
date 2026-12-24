/**
 * The sample school's late invoices and this morning's payments (figures in `drawn.ts`), in the
 * published shapes, with the student record's five paid bills. Every other invoice and payment of the
 * year is not held here.
 *
 * Test only: never import this from application code.
 */

import type { BillingAccount, Invoice, Payment } from '@aibrains/shared-types'
import { SAMPLE, name, relatedId, sampleFamily, sampleStudent, staffNamed, studentNamed } from '.'
import { at } from './day'
import { COUNTER_TODAY, LATEST_RECEIPT, LATE_BILLS, RECORD } from './drawn'

const SCHOOL = SAMPLE.school.id
const TODAY = SAMPLE.now.date
const currency = SAMPLE.school.currency as Invoice['currency']
const MONTHS = {
  Aug: { name: 'August', issued: '2026-08-10', due: '2026-08-30', id: 'b0800000' },
  Sep: { name: 'September', issued: '2026-09-10', due: '2026-09-30', id: 'b0900000' },
  Oct: { name: 'October', issued: '2026-10-10', due: '2026-10-30', id: 'b1000000' },
  Nov: { name: 'November', issued: '2026-11-10', due: '2026-11-30', id: 'b1100000' },
  Dec: { name: 'December', issued: '2026-12-10', due: '2026-12-30', id: 'b1200000' },
  Jan: { name: 'January', issued: '2027-01-10', due: '2027-01-30', id: 'b0100000' },
} as const
/** Tuition is billed each month from August, so six bills have gone out before February's. */
const BILLS_SENT = 6
const accountId = (studentId: string) => relatedId(studentId, 'ac000000')
export const daysLate = (due: string) => Math.max(0, Math.round((Date.parse(TODAY) - Date.parse(due)) / 86_400_000))

type Bill = (typeof LATE_BILLS)[number]
function monthlyBill({ student, lines }: Pick<Bill, 'student' | 'lines'>, m: keyof typeof MONTHS, number: string, paid: boolean): Invoice {
  const s = studentNamed(student)
  const month = MONTHS[m]
  const id = relatedId(s.id, month.id)
  const lineItems = Object.entries(lines).map(([what, amount], i) => ({
    id: relatedId(id, `b2${String(i).padStart(6, '0')}`), feeStructureId: relatedId(SCHOOL, `fe${String(i).padStart(6, '0')}`),
    description: what === 'Tuition' ? `${month.name} tuition` : what, amount, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: amount,
    feeType: what === 'Tuition' ? 'tuition' : what === 'Residence' ? 'hostel' : 'transport',
  }))
  const total = lineItems.reduce((n, l) => n + l.total, 0)
  return {
    id, invoiceNumber: `INV-2026-${number}`, studentAccountId: accountId(s.id), studentId: s.id, studentName: name(s), schoolId: SCHOOL, schoolName: SAMPLE.school.name,
    academicYear: SAMPLE.year.name, billingPeriod: `${month.name} ${month.due.slice(0, 4)}`, gradeLevel: s.gradeLevel, lineItems, subtotal: total, taxTotal: 0, discountTotal: 0, grandTotal: total,
    amountPaid: paid ? total : 0, amountDue: paid ? 0 : total, currency, dueDate: month.due, issuedDate: month.issued, status: paid ? 'paid' : 'overdue',
    createdAt: at(month.issued, '09:00'), updatedAt: at(month.due, '23:59'),
  }
}

let undrawn = 500
/** A number no screen draws, above any that one does. */
const nextNumber = () => String(++undrawn).padStart(4, '0')
/** The 24 late invoices, the oldest first. */
export const LATE_INVOICES: readonly Invoice[] = LATE_BILLS.flatMap((bill) => bill.months.map((m) => monthlyBill(bill, m, bill.drawn?.[m] ?? nextNumber(), false))).sort((a, b) => a.dueDate.localeCompare(b.dueDate))

const drawnFor = studentNamed(RECORD.student).id
/** Every invoice sent to one student this year, the newest first. Held for the student the record is drawn for, and undefined for anyone else. */
export function invoicesFor(studentId: string): Invoice[] | undefined {
  return studentId === drawnFor ? YEAR_OF_BILLS : undefined
}
const YEAR_OF_BILLS = [...RECORD.paidMonths.map((m) => monthlyBill(LATE_BILLS.find((b) => b.student === RECORD.student)!, m, nextNumber(), true)), ...LATE_INVOICES.filter((i) => i.studentId === drawnFor)].reverse()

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
