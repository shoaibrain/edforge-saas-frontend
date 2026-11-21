/**
 * What a student owes, as Record Payment sees it.
 *
 * Open invoices are the payable statuses with something still due, oldest due
 * date first, then the previous balance — the order Record Payment fills them
 * in. Lateness is Record Payment's own `daysPastDue`, so both pages call the
 * same invoice overdue on the same day.
 */

import type { Invoice } from '@edforge/types'
import { PAYABLE_INVOICE_STATUSES } from '@edforge/finance-services'
import { daysPastDue, summarizeOwed } from '../../../routes/billing/payments/payment-allocation'

export type OwedState = 'late' | 'part' | 'due'

export interface OwedItem {
  key: string
  kind: 'invoice' | 'previous'
  invoiceId?: string
  invoiceNumber?: string
  /** Billing period and fee names for an invoice; empty for the previous balance. */
  label: string
  dueDate: string | null
  amountDue: number
  total: number
  state: OwedState
  daysLate: number
}

export interface PreviousBalance {
  remaining: number
  amount: number
  asOf?: string
  note?: string
}

export interface OwedBreakdown {
  total: number
  overdue: number
  overdueCount: number
  oldestDaysLate: number
  notYetDue: number
  previous: number
  invoiceCount: number
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** The account's previous balance as Record Payment reads it; null when none was set. */
export function previousBalanceOf(account: {
  openingBalance?: number
  openingBalanceRemaining?: number
  openingBalanceAsOf?: string
  openingBalanceNote?: string
}): PreviousBalance | null {
  if (account.openingBalance == null) return null
  return {
    remaining: Math.max(0, account.openingBalanceRemaining ?? 0),
    amount: account.openingBalance,
    asOf: account.openingBalanceAsOf,
    note: account.openingBalanceNote,
  }
}

export function openInvoicesOf(invoices: readonly Invoice[], schoolId?: string): Invoice[] {
  return invoices
    .filter(
      (invoice) =>
        (PAYABLE_INVOICE_STATUSES as readonly string[]).includes(invoice.status)
        && invoice.amountDue > 0
        && (!schoolId || !invoice.schoolId || invoice.schoolId === schoolId),
    )
    .sort((a, b) =>
      a.dueDate === b.dueDate
        ? a.invoiceNumber.localeCompare(b.invoiceNumber)
        : (a.dueDate ?? '').localeCompare(b.dueDate ?? ''),
    )
}

export function invoiceLabel(invoice: Invoice): string {
  const names = (invoice.lineItems ?? []).map((line) => line.description).filter(Boolean)
  const fees = names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ')
  return [invoice.billingPeriod, fees].filter(Boolean).join(' · ')
}

export function owedItems(
  openInvoices: readonly Invoice[],
  previous: PreviousBalance | null,
  now: Date = new Date(),
): OwedItem[] {
  const items: OwedItem[] = openInvoices.map((invoice) => {
    const daysLate = daysPastDue(invoice.dueDate, now)
    return {
      key: invoice.id,
      kind: 'invoice',
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      label: invoiceLabel(invoice),
      dueDate: invoice.dueDate ?? null,
      amountDue: invoice.amountDue,
      total: invoice.grandTotal,
      state: daysLate > 0 ? 'late' : invoice.amountPaid > 0 ? 'part' : 'due',
      daysLate,
    }
  })
  // Previous dues (the balance carried forward) come first: Take a payment collects them first.
  if (previous && previous.remaining > 0) {
    items.unshift({
      key: 'previous-balance',
      kind: 'previous',
      label: '',
      dueDate: previous.asOf ?? null,
      amountDue: previous.remaining,
      total: previous.amount,
      state: 'due',
      daysLate: 0,
    })
  }
  return items
}

export function owedBreakdown(
  openInvoices: readonly Invoice[],
  previous: PreviousBalance | null,
  now: Date = new Date(),
): OwedBreakdown {
  const summary = summarizeOwed(
    openInvoices.map((invoice) => ({
      invoiceId: invoice.id,
      amountDue: invoice.amountDue,
      dueDate: invoice.dueDate,
    })),
    previous && previous.remaining > 0 ? [{ studentId: 'student', remaining: previous.remaining }] : [],
    {},
    now,
  )
  return {
    total: summary.totalOwed,
    overdue: summary.overdueTotal,
    overdueCount: summary.overdueCount,
    oldestDaysLate: summary.oldestDaysLate,
    notYetDue: round2(summary.totalOwed - summary.overdueTotal - summary.previousTotal),
    previous: summary.previousTotal,
    invoiceCount: summary.invoiceCount,
  }
}
