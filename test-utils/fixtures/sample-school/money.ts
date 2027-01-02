/**
 * The sample school's late invoices and this morning's payments (figures in `drawn.ts`), in the
 * published shapes. Every other invoice and payment of the year is not held here.
 *
 * Test only: never import this from application code.
 */

import type { BillingAccount, Invoice, Payment, Receipt, RefundRequest } from '@aibrains/shared-types'
import { SAMPLE, name, relatedId, sampleFamily, sampleStudent, staffNamed, studentNamed } from '.'
import { at } from './day'
import { COUNTER_TODAY, EARLIER_PAYMENTS, EXPECTED_TODAY, FAMILY_PAID, LATEST_RECEIPT, LATE_BILLS, REVERSED_IN_FEBRUARY } from './drawn'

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

/** What the office last did about each long-late account (FIGURES.md, the accounts screen). */
const CONTACT: Record<string, Pick<BillingAccount, 'lastNotice'> | { promised: string }> = {
  'Alexandra Kowalski-Brennan': { lastNotice: { sentAt: at('2027-02-08', '15:00'), channel: 'phone' } },
  'Grace Sullivan': { promised: '2027-02-12' },
  'Dylan Brooks': { lastNotice: { sentAt: at('2027-02-01', '09:00'), channel: 'whatsapp' } },
  'Rosa Shepherd': { lastNotice: { sentAt: at('2027-02-03', '11:00'), channel: 'phone' } },
  'Brady Miller': { lastNotice: { sentAt: at('2027-02-01', '09:00'), channel: 'whatsapp' } },
  'Nina Turner': { promised: '2027-02-11' },
  'Seth Chavez': { promised: '2027-02-12' },
}
const contactOf = (student: string, owed: number): Pick<BillingAccount, 'lastNotice' | 'promise'> => {
  const last = CONTACT[student]
  if (!last) return {}
  return 'promised' in last ? { promise: { id: relatedId(studentNamed(student).id, 'd4000000'), amount: owed, promisedDate: last.promised, state: 'pending' } } : last
}
const payerOf = (studentId: string): BillingAccount['payerContact'] => {
  const [g] = sampleFamily(sampleStudent(studentId).familyId).guardians
  return { name: name(g), relationship: g.relation, phone: g.phone, source: 'guardian' }
}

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
    payerContact: payerOf(s.id), ...contactOf(student, owed),
  }
}).sort((a, b) => b.daysLate! - a.daysLate! || b.overdueAmount! - a.overdueAmount!)

const GATEWAY = { card: 'stripe', apple_pay: 'stripe', cash: 'cash', check: 'cheque', bank: 'bank_transfer' } as const
const cashier = () => SAMPLE.personas.find((x) => x.staffId === staffNamed('Kevin Doyle').id)!
const taken = (student: string, amount: number, by: keyof typeof GATEWAY, when: string, receiptNumber: string, prefix: string): Payment => {
  const s = studentNamed(student)
  return {
    id: relatedId(s.id, prefix), invoiceId: relatedId(s.id, 'b3000000'), studentAccountId: accountId(s.id), schoolId: SCHOOL, amount, currency, gateway: GATEWAY[by], status: 'completed',
    paidAt: when, paidBy: cashier().userId, createdByName: name(cashier()), payerName: name(sampleFamily(sampleStudent(s.id).familyId).guardians[0]), receiptNumber, metadata: by === 'apple_pay' ? { wallet: by } : {}, ...(by === 'card' ? { paidWith: 'card' as const } : by === 'apple_pay' ? { paidWith: 'phone_wallet' as const } : {}), refunds: [],
    studentId: s.id, studentName: name(s), gradeLevel: s.gradeLevel, createdAt: when, updatedAt: when,
  }
}
/** This morning's 14 payments, the latest first. */
export const PAYMENTS_TODAY: readonly Payment[] = COUNTER_TODAY.map((p, i) => taken(p.student, p.amount, p.by, at(TODAY, p.at), `R-${LATEST_RECEIPT - i}`, 'c0000000')).map((p, i) => (i === 0 ? { ...p, invoiceNumber: 'INV-2026-0428' } : p))
const latest = PAYMENTS_TODAY[0]
const latestDrawn: Partial<Receipt> = {
  receiptNumber: latest.receiptNumber ?? undefined, paymentId: latest.id, invoiceNumber: 'INV-2026-0428', transactionId: latest.id, studentName: latest.studentName, studentId: latest.studentId, schoolName: SAMPLE.school.name, paidDate: TODAY,
  amount: latest.amount, currency, gateway: latest.gateway, paidBy: latest.createdByName, lineItems: [{ description: 'January tuition', amount: latest.amount, discount: 0, taxAmount: 0, total: latest.amount }],
}
/** Blake Bennett's receipt, the only one of this morning's whose bill is drawn. */
export const LATEST_PAPER = latestDrawn as Receipt

/** February's three payments taken back, the latest first. */
export const PAYMENTS_REVERSED: readonly Payment[] = REVERSED_IN_FEBRUARY.map((r): Payment => {
  const p = taken(r.student, r.amount, r.by, at(r.day, '10:00'), r.receipt, 'c5000000')
  const undone = at(r.day, '14:00')
  if (r.kind === 'voided') return { ...p, status: 'cancelled', updatedAt: undone, metadata: { voidedAt: undone, voidReason: r.why } }
  return { ...p, status: 'refunded', updatedAt: undone, refunds: [{ id: relatedId(p.id, 'c6000000'), paymentId: p.id, amount: r.amount, reason: r.why, status: 'completed', refundedAt: undone, createdAt: undone }] }
})
/** The payments of earlier days, the latest first; the one voided was taken back the day it was taken. */
export const PAYMENTS_EARLIER: readonly Payment[] = EARLIER_PAYMENTS.map((r): Payment => {
  const p = taken(r.student, r.amount, r.by, at(r.day, '10:00'), r.receipt, 'c4000000')
  const undone = at(r.day, '14:00')
  return r.voided ? { ...p, status: 'cancelled', updatedAt: undone, metadata: { voidedAt: undone, voidReason: 'Wrong student chosen' } } : p
})
/** Kevin Doyle voided June Jordan's himself, the same day. */
export const PAYMENTS_AUDIT = PAYMENTS_REVERSED.filter((p) => p.status === 'cancelled').map((p) => ({
  id: relatedId(p.id, 'c9000000'), action: 'payment.voided', subjectType: 'PAYMENT', subjectId: p.id, schoolId: SCHOOL, studentId: p.studentId, actorId: cashier().userId, reason: p.metadata.voidReason as string, amount: p.amount, occurredAt: p.updatedAt,
}))
/** The two refunds' requests: Kevin Doyle asked, Margaret Whitfield approved. */
export const REFUNDS_DONE: readonly RefundRequest[] = PAYMENTS_REVERSED.filter((p) => p.status === 'refunded').map((p): RefundRequest => ({
  id: relatedId(p.id, 'c7000000'), paymentId: p.id, invoiceId: p.invoiceId!, studentId: p.studentId!, schoolId: SCHOOL, amount: p.amount, currency, reason: p.refunds[0].reason, status: 'completed',
  requestedBy: cashier().userId, requestedAt: p.createdAt, approvedBy: SAMPLE.personas.find((x) => x.id === 'principal')!.userId, approvedAt: p.updatedAt, processedAt: p.updatedAt, createdAt: p.createdAt, updatedAt: p.updatedAt,
}))

const promiseOf = (e: (typeof EXPECTED_TODAY)[number]) => ({ id: relatedId(studentNamed(e.student).id, 'cb000000'), amount: e.amount, promisedDate: TODAY, state: 'pending' as const })
/** The accounts whose families said they would pay today, in the drawn order. */
export const EXPECTED_ACCOUNTS: readonly BillingAccount[] = EXPECTED_TODAY.map((e) => {
  const studentId = studentNamed(e.student).id
  const guardian = SAMPLE.families.find((f) => f.studentIds.includes(studentId))!.guardians[0]
  return { ...LATE_ACCOUNTS.find((a) => a.studentId === studentId)!, promise: promiseOf(e), payerContact: { name: `${guardian.firstName} ${guardian.lastName}`, source: 'guardian' as const } }
})
/** What each of those families said, as it was written on the account. */
export const expectedNotes = (studentId: string | null) =>
  EXPECTED_TODAY.filter((e) => studentNamed(e.student).id === studentId).map((e) => {
    const { id, amount, promisedDate, state } = promiseOf(e)
    return { id, kind: 'promise', studentId, createdAt: at(TODAY, '08:05'), createdBy: cashier().userId, createdByName: name(cashier()), text: e.words, amount, promisedDate, promiseState: state }
  })

/** What the counter offers beside a brother's or sister's late bill: Anna Carter's spring activities fee, not due yet. */
export const OPEN_INVOICES: readonly Invoice[] = [studentNamed('Anna Carter')].map((s): Invoice => ({
  id: relatedId(s.id, 'b4000000'), invoiceNumber: 'INV-2026-0091', studentAccountId: accountId(s.id), studentId: s.id, studentName: name(s), schoolId: SCHOOL, schoolName: SAMPLE.school.name,
  academicYear: SAMPLE.year.name, billingPeriod: 'February 2027', gradeLevel: s.gradeLevel,
  lineItems: [{ id: relatedId(s.id, 'b5000000'), feeStructureId: relatedId(SCHOOL, 'fe000009'), description: 'Spring activities fee', amount: 350, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: 350, feeType: 'miscellaneous' }],
  subtotal: 350, taxTotal: 0, discountTotal: 0, grandTotal: 350, amountPaid: 0, amountDue: 350, currency, dueDate: '2027-02-26', issuedDate: '2027-02-01', status: 'issued', createdAt: at('2027-02-01', '09:00'), updatedAt: at('2027-02-01', '09:00'),
}))

/** One student's account, whether something on it is late or only owed. */
export function accountOf(studentId: string): BillingAccount | undefined {
  const late = LATE_ACCOUNTS.find((a) => a.studentId === studentId)
  if (late) return late
  const open = OPEN_INVOICES.filter((i) => i.studentId === studentId)
  if (!open.length) return undefined
  const owed = open.reduce((n, i) => n + i.amountDue, 0)
  const s = sampleStudent(studentId)
  return {
    id: accountId(studentId), studentId, schoolId: SCHOOL, studentName: name(s), studentFullName: name(s), studentNumber: s.studentNumber, gradeLevel: s.gradeLevel, studentStatus: 'active',
    balance: owed, totalPaid: 0, lastPaymentDate: null, overdueAmount: 0, openInvoiceCount: open.length, oldestDueDate: open[0].dueDate, daysLate: 0, createdAt: at(SAMPLE.year.startDate, '08:00'), updatedAt: at(TODAY, '08:00'),
  }
}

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
export const invoiceDelivery = () => {
  const s = studentNamed('Ethan Carter')
  const to = name(sampleFamily(sampleStudent(s.id).familyId).guardians[0])
  return {
    kind: 'invoice' as const,
    id: DRAWN_INVOICE.id,
    state: 'delivered' as const,
    deliveryKnown: true,
    messages: [['2027-01-27', '09:00'], ['2027-01-10', '10:02']].map(([day, time], i) => ({
      messageId: relatedId(DRAWN_INVOICE.id, `e${i}000000`), sentAt: at(day, time), sentBy: 'system', state: 'delivered' as const, at: at(day, time),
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
export const voidedInvoice = (): Invoice => ({
  ...DRAWN_INVOICE, status: 'cancelled', amountDue: 0, updatedAt: at(TODAY, '10:30'),
  statusHistory: [{ from: DRAWN_INVOICE.status, to: 'cancelled', changedAt: at(TODAY, '10:30'), changedBy: SAMPLE.personas.find((p) => p.id === 'admin')!.userId, reason: 'Billed at the wrong grade’s tuition' }],
})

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

/** One account's statement: the school's bills for it as charges, the receipts that settled them as payments. */
export function statementOf(account: string, from: string, to: string) {
  const bills = [...LATE_INVOICES, ...FAMILY_BILLS_PAID.map((b) => b.invoice)].filter((i) => i.studentAccountId === account)
  if (!bills.length) return undefined
  const paid = FAMILY_BILLS_PAID.filter((b) => b.invoice.studentAccountId === account)
  const entries = [
    ...bills.map((i) => ({ date: i.issuedDate!, entryType: 'invoice' as const, referenceId: i.id, description: `Invoice ${i.invoiceNumber} — ${i.studentName}`, debit: i.grandTotal, credit: 0 })),
    ...paid.map(({ invoice, payment }) => ({ date: payment.paidAt!.slice(0, 10), entryType: 'payment' as const, referenceId: payment.id, description: `Payment ${payment.receiptNumber} via ${payment.gateway === 'stripe' ? 'Card' : 'Bank transfer'} · invoice ${invoice.invoiceNumber}`, debit: 0, credit: payment.amount })),
  ].sort((a, b) => a.date.localeCompare(b.date))
  let balance = 0
  const all = entries.map((e) => ({ ...e, balance: (balance += e.debit - e.credit) }))
  const lines = all.filter((l) => l.date >= from && l.date <= to)
  const previousBalance = all.filter((l) => l.date < from).at(-1)?.balance ?? 0
  const periodCharges = lines.reduce((n, l) => n + l.debit, 0)
  const periodPayments = lines.reduce((n, l) => n + l.credit, 0)
  return {
    accountId: account, studentId: bills[0].studentId, schoolId: SCHOOL, studentName: bills[0].studentName, gradeLevel: bills[0].gradeLevel, currency, periodFrom: from, periodTo: to,
    previousBalance, lines, periodCharges, periodPayments, closingBalance: previousBalance + periodCharges - periodPayments,
    grossCharges: periodCharges, adjustments: 0, writeOffs: 0, grossReceipts: periodPayments, creditAdjustments: 0, voids: 0, refunds: 0,
  }
}
