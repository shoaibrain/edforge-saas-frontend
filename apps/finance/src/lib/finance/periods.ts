/**
 * Billing periods and the invoice label each one generates.
 *
 * The label is sent as `billingPeriod`, and the server's duplicate guard
 * compares it per fee after normalising, so a label is generated, never typed,
 * and always in the same canonical English form whatever the screen language:
 * "Mangsir 2083", "Second Term 2083", "Year 2083".
 */
import { monthName, type CalendarKind, type CalendarMonth } from './calendar'

export type BillingPeriod =
  | { kind: 'month'; month: CalendarMonth }
  | { kind: 'term'; termName: string; year: string }
  | { kind: 'year'; year: string }

export function invoiceLabel(period: BillingPeriod, calendar: CalendarKind): string {
  if (period.kind === 'month') return `${monthName(period.month, calendar, 'en')} ${period.month.year}`
  if (period.kind === 'term') return `${period.termName.trim()} ${period.year}`
  return `Year ${period.year}`
}

/**
 * The comparable form of a label, as the server builds it
 * (finance `common/utils/billing-period.ts`): NFKC, no zero-width characters,
 * Devanagari digits as ASCII, one dash, single spaces, lower case.
 */
export function normalisePeriodKey(label: string): string {
  return label
    .normalize('NFKC')
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
    .replace(/[\u0966-\u096F]/g, (d) => String(d.charCodeAt(0) - 0x0966))
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/\s*-\s*/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
}

export interface InvoiceForPeriods {
  studentId: string
  status: string
  billingPeriod?: string | null
}

/**
 * Whether a period is already billed for everyone in a selection: each
 * student has a non-cancelled invoice with that label. An empty selection is
 * never "billed".
 */
export function billedForAll(label: string, studentIds: readonly string[], invoices: readonly InvoiceForPeriods[]): boolean {
  if (studentIds.length === 0) return false
  const key = normalisePeriodKey(label)
  const billed = new Set(
    invoices.filter((i) => i.status !== 'cancelled' && normalisePeriodKey(i.billingPeriod ?? '') === key).map((i) => i.studentId),
  )
  return studentIds.every((id) => billed.has(id))
}

export interface TermPeriod {
  id: string
  name: string
  startDate: string
  endDate: string
}

/** Terms from the academic year's grading periods: only `periodType` term, in date order. */
export function termsOf<T extends { periodType?: string | null; startDate: string }>(gradingPeriods: readonly T[]): T[] {
  return gradingPeriods.filter((p) => p.periodType === 'term').sort((a, b) => (a.startDate < b.startDate ? -1 : 1))
}
