/**
 * Read-side arithmetic for the agreement page: the money band, how late the
 * agreement's invoices are, where the term stands, how the agreement ended,
 * and one history list merged from the audit trail (or, for agreements made
 * before it, the status history) and the invoices it priced.
 */
import type {
  AgreementAuditEntry,
  AgreementDetail,
  AgreementRelatedInvoice,
  AgreementStatusHistoryEntry,
  AgreementTerms,
} from '@edforge/types'
import { daysPastDue } from '../../../routes/billing/payments/payment-allocation'

const DAY_MS = 86_400_000

function utcDay(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

/** Whole days from `from` to `to` (ISO dates or timestamps), counting both ends. */
export function daysInclusive(from: string, to: string): number {
  return Math.round((utcDay(to) - utcDay(from)) / DAY_MS) + 1
}

/** Each student's amount under the terms: their allocation, or the sum of their lines. */
export function studentShares(terms: AgreementTerms): Map<string, number> {
  const out = new Map<string, number>()
  if (terms.agreementType === 'fixed_total') {
    for (const e of terms.allocation) out.set(e.studentId, (out.get(e.studentId) ?? 0) + e.amount)
  } else {
    for (const l of terms.lines) out.set(l.studentId, (out.get(l.studentId) ?? 0) + l.amount)
  }
  return out
}

export function agreedTotal(terms: AgreementTerms): number {
  return terms.agreementType === 'fixed_total'
    ? terms.totalAmount
    : terms.lines.reduce((sum, l) => sum + l.amount, 0)
}

export interface AgreementTotals {
  agreed: number
  billed: number
  collected: number
  outstanding: number
  notYetBilled: number
  invoiceCount: number
}

const round2 = (n: number): number => Math.round(n * 100) / 100

/** The money band, from every student's progress; null when the server sent none (an older server). */
export function agreementTotals(detail: AgreementDetail): AgreementTotals | null {
  const students = detail.students ?? []
  if (students.length === 0 || students.some((st) => !st.progress)) return null
  const sum = (pick: (p: NonNullable<(typeof students)[number]['progress']>) => number) =>
    round2(students.reduce((total, st) => total + pick(st.progress!), 0))
  return {
    agreed: agreedTotal(detail.terms),
    billed: sum((p) => p.billed),
    collected: sum((p) => p.paid),
    outstanding: sum((p) => p.outstanding),
    notYetBilled: sum((p) => p.notYetBilled),
    invoiceCount: students.reduce((n, st) => n + st.progress!.invoiceCount, 0),
  }
}

/** Collected as a whole percent of billed; null when nothing is billed. */
export function collectedPercent(totals: AgreementTotals): number | null {
  return totals.billed > 0 ? Math.round((totals.collected / totals.billed) * 100) : null
}

/** How many days an invoice is past due; 0 when it is not overdue. */
export function invoiceDaysLate(invoice: AgreementRelatedInvoice, now: Date = new Date()): number {
  return invoice.isOverdue ? daysPastDue(invoice.dueDate, now) : 0
}

/** The agreement's overdue invoices and the oldest one's days late. */
export function lateSummary(
  invoices: readonly AgreementRelatedInvoice[],
  now: Date = new Date(),
): { count: number; oldestDaysLate: number } {
  const late = invoices.filter((inv) => inv.isOverdue)
  return { count: late.length, oldestDaysLate: Math.max(0, ...late.map((inv) => invoiceDaysLate(inv, now))) }
}

/** A student's days late: the most overdue of their invoices. */
export function studentDaysLate(
  studentId: string,
  invoices: readonly AgreementRelatedInvoice[],
  now: Date = new Date(),
): number {
  return Math.max(0, ...invoices.filter((inv) => inv.studentId === studentId).map((inv) => invoiceDaysLate(inv, now)))
}

/** Where the term stands on `today` (the school's YYYY-MM-DD). */
export function termStanding(
  effectiveFrom: string,
  effectiveTo: string,
  today: string,
): { state: 'upcoming' | 'running' | 'ended'; daysLeft: number; startsIn: number } {
  if (today < effectiveFrom) return { state: 'upcoming', daysLeft: 0, startsIn: daysInclusive(today, effectiveFrom) - 1 }
  if (today > effectiveTo) return { state: 'ended', daysLeft: 0, startsIn: 0 }
  return { state: 'running', daysLeft: daysInclusive(today, effectiveTo) - 1, startsIn: 0 }
}

/** The status change that ended the agreement, when it was cancelled. */
export function cancellationOf(detail: AgreementDetail): AgreementStatusHistoryEntry | undefined {
  if (detail.status !== 'cancelled') return undefined
  return [...(detail.statusHistory ?? [])].reverse().find((h) => h.to === 'cancelled')
}

/** When the agreement became active, if it ever did. */
export function activationOf(detail: AgreementDetail): AgreementStatusHistoryEntry | undefined {
  return (detail.statusHistory ?? []).find((h) => h.to === 'active')
}

/** Invoices that billed something (drafts and cancelled invoices did not). */
export function billedInvoices(invoices: readonly AgreementRelatedInvoice[]): AgreementRelatedInvoice[] {
  return invoices.filter((inv) => inv.status !== 'draft' && inv.status !== 'cancelled')
}

export type HistoryItem =
  | { kind: 'audit'; at: string; entry: AgreementAuditEntry }
  | { kind: 'status'; at: string; entry: AgreementStatusHistoryEntry }
  | { kind: 'invoices'; at: string; invoices: AgreementRelatedInvoice[] }

/**
 * Newest first. The audit trail when the agreement has one, else its status
 * history; plus one entry per day invoices were issued. An issue day sorts
 * after that day's lifecycle events (an invoice follows the activation).
 */
export function historyItems(detail: AgreementDetail): { items: HistoryItem[]; fromStatusHistory: boolean } {
  const audit = detail.auditTrail ?? []
  const fromStatusHistory = audit.length === 0
  const lifecycle: HistoryItem[] = fromStatusHistory
    ? (detail.statusHistory ?? []).map((entry) => ({ kind: 'status' as const, at: entry.changedAt, entry }))
    : audit.map((entry) => ({ kind: 'audit' as const, at: entry.at, entry }))

  const byDay = new Map<string, AgreementRelatedInvoice[]>()
  for (const inv of billedInvoices(detail.relatedInvoices ?? [])) {
    const day = inv.issuedDate.slice(0, 10)
    byDay.set(day, [...(byDay.get(day) ?? []), inv])
  }
  const issued: HistoryItem[] = [...byDay].map(([day, invoices]) => ({
    kind: 'invoices' as const,
    at: `${day}T23:59:59.999Z`,
    invoices,
  }))

  const items = [...lifecycle, ...issued].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
  return { items, fromStatusHistory }
}

/** The create form's prefill for a new agreement with the same students, payer and fees. */
export function renewSearch(detail: AgreementDetail): Record<string, string> {
  return {
    students: detail.studentIds.join(','),
    payerName: detail.payer.name,
    ...(detail.payer.phone && { payerPhone: detail.payer.phone }),
    ...(detail.payer.email && { payerEmail: detail.payer.email }),
    ...(detail.familyId && { familyId: detail.familyId }),
    fees: detail.coveredFeeTypes.join(','),
    plan: detail.billingFrequency,
  }
}
