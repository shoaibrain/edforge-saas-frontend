/**
 * Pure helpers shared across the invoice-detail components.
 */

import { isIsoDay, schoolDayOf, schoolToday, toBSString } from '@edforge/date-utils'
import type { Invoice, InvoiceStatus, Payment } from '@edforge/types'
import type { ResolvedSettings } from '@edforge/config/resolved-settings'
import { formatDateAd, tenantIsoDay } from '../../../utils/format-date'

/** Statuses on which a payment can be recorded / a reminder makes sense. */
const PAYABLE_STATUSES: ReadonlyArray<InvoiceStatus> = [
  'issued',
  'partially_paid',
  'overdue',
]

export function isPayable(status: InvoiceStatus): boolean {
  return PAYABLE_STATUSES.includes(status)
}

/**
 * Whole days past the due date, for the "Nd late" chip and the red
 * amount-due treatment. 0 for settled/cancelled/draft invoices, unparsable
 * dates, or anything not yet due.
 *
 * Both ends are calendar days in the school's time zone (#752 CAL-6): `today`
 * is the school's day (YYYY-MM-DD, as `useSchoolToday` gives it) or an instant
 * read in `timeZone`; a timestamp due date is its day in `timeZone`. A viewer
 * in another zone sees the same count as the school.
 */
export function overdueDaysOf(
  invoice: Invoice,
  today: string | Date = new Date(),
  timeZone?: string | null,
): number {
  if (!invoice.dueDate) return 0
  if (!isPayable(invoice.status)) return 0
  if ((invoice.amountDue ?? 0) <= 0) return 0
  const dueDay = schoolDayOf(invoice.dueDate, timeZone)
  const todayDay = typeof today === 'string' ? today : schoolToday(timeZone, today)
  if (!dueDay || !isIsoDay(todayDay)) return 0
  const days = Math.round((Date.parse(`${todayDay}T00:00:00Z`) - Date.parse(`${dueDay}T00:00:00Z`)) / 86_400_000)
  return Number.isFinite(days) ? Math.max(0, days) : 0
}

/**
 * The Gregorian line under a Bikram Sambat date. Null unless the school shows
 * both calendars, and outside the BS range, where the date above is already
 * Gregorian.
 */
export function adSubOf(
  dateStr: string | null | undefined,
  settings: ResolvedSettings
): string | null {
  if (!dateStr) return null
  if (settings.calendarSystem !== 'bikram_sambat' || !settings.enableDualDateDisplay) return null
  return toBSString(tenantIsoDay(dateStr, settings)) ? formatDateAd(dateStr, settings) : null
}

/**
 * How much of a payment went to this invoice. A payment can also cover other
 * invoices or a previous balance; its `amount` is the whole payment. Only a
 * payment with no breakdown at all (recorded before it existed) is taken to
 * have paid this invoice in full; a breakdown that does not name this invoice
 * applied nothing to it.
 */
export function amountAppliedToInvoice(
  payment: Pick<Payment, 'amount' | 'applications'>,
  invoiceId: string,
): number {
  if (!payment.applications) return payment.amount
  const legs = payment.applications.filter(
    (a) => a.targetType === 'invoice' && a.invoiceId === invoiceId,
  )
  return Math.round(legs.reduce((sum, leg) => sum + leg.amount, 0) * 100) / 100
}

/**
 * Payments that still hold money on an invoice, each at what it still holds:
 * the amount applied to this invoice less its completed refunds. A
 * single-invoice payment's refunds come off this invoice; a multi-invoice
 * payment can only be refunded in full, which leaves it 'refunded' and out.
 */
export function paymentsHeldOn(
  payments: ReadonlyArray<Payment>,
  invoiceId: string,
): Array<{ id: string; receiptNumber: string | null; applied: number }> {
  return payments
    .filter((p) => p.status === 'completed' || p.status === 'partially_refunded')
    .map((p) => {
      const refunded = p.applications
        ? 0
        : (p.refunds ?? []).filter((r) => r.status === 'completed').reduce((sum, r) => sum + r.amount, 0)
      const applied = Math.round((amountAppliedToInvoice(p, invoiceId) - refunded) * 100) / 100
      return { id: p.id, receiptNumber: p.receiptNumber ?? null, applied }
    })
    .filter((p) => p.applied > 0)
}
