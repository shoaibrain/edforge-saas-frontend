/**
 * Pure rules for allocating one manual payment across its targets: open
 * invoices and students' previous (opening) balances.
 *
 * React-free so it is unit-testable in isolation. Mirrors the backend contract
 * on POST /finance/schools/:schoolId/payments/manual:
 *   - one invoice on its own is sent as `invoiceId`;
 *   - anything else is sent as `applications[]`: two or more invoices, or at
 *     least one previous-balance entry with any number of invoices; at most
 *     20 entries; one previous-balance entry per student;
 *   - one invoice with a previous balance must be the same student's;
 *   - the entries add up to `amount` exactly.
 * Validation returns i18n keys (not rendered strings) so the caller owns
 * translation.
 *
 * `allocations` maps a target key to the raw string from its amount input:
 * the invoiceId for an invoice, `previousBalanceKey(studentId)` for a
 * previous balance. Parsed defensively; NaN counts as zero.
 */

import type { ManualPaymentApplicationInput } from '@edforge/types'

export interface OpenInvoiceRow {
  invoiceId: string
  amountDue: number
  /** Needed only for the one-invoice-plus-previous-balance rule. */
  studentId?: string
}

export interface PreviousBalanceRow {
  studentId: string
  remaining: number
}

export interface PaymentAllocationValidationResult {
  valid: boolean
  errors: string[]
}

export type ManualPaymentTargets =
  | { invoiceId: string; amount: number }
  | { applications: ManualPaymentApplicationInput[]; amount: number }

const KEY_PREFIX = 'recordPayment.family.validation'
const PREVIOUS_BALANCE_PREFIX = 'previous-balance:'
const MAX_APPLICATIONS = 20

export function previousBalanceKey(studentId: string): string {
  return `${PREVIOUS_BALANCE_PREFIX}${studentId}`
}

const round2 = (n: number): number => Math.round(n * 100) / 100

function parseAmount(raw: string | undefined): number {
  const parsed = parseFloat(raw ?? '')
  return Number.isFinite(parsed) ? parsed : 0
}

export function validatePaymentAllocation(
  allocations: Record<string, string>,
  openInvoices: readonly OpenInvoiceRow[],
  previousBalances: readonly PreviousBalanceRow[] = [],
  options: { allowSingleInvoice?: boolean } = {},
): PaymentAllocationValidationResult {
  const errors: string[] = []
  const invoiceById = new Map(openInvoices.map((inv) => [inv.invoiceId, inv]))
  const remainingByKey = new Map(
    previousBalances.map((p) => [previousBalanceKey(p.studentId), p]),
  )

  const paidInvoices: OpenInvoiceRow[] = []
  const paidPreviousBalances: PreviousBalanceRow[] = []

  for (const [key, raw] of Object.entries(allocations)) {
    const amount = parseAmount(raw)
    const invoice = invoiceById.get(key)
    const previous = remainingByKey.get(key)

    if (!invoice && !previous) {
      // An allocation for a target that is not on screen.
      errors.push(`${KEY_PREFIX}.unknownInvoice`)
      continue
    }
    if (amount < 0) {
      errors.push(`${KEY_PREFIX}.negativeAmount`)
      continue
    }
    if (amount === 0) continue

    if (invoice) {
      if (amount > invoice.amountDue) {
        errors.push(`${KEY_PREFIX}.overAllocated`)
        continue
      }
      paidInvoices.push(invoice)
    } else if (previous) {
      if (amount > previous.remaining) {
        errors.push(`${KEY_PREFIX}.previousBalanceOverAllocated`)
        continue
      }
      paidPreviousBalances.push(previous)
    }
  }

  const count = paidInvoices.length + paidPreviousBalances.length
  if (count === 0) {
    errors.push(`${KEY_PREFIX}.noAllocation`)
  } else if (
    paidInvoices.length === 1
    && paidPreviousBalances.length === 0
    && !options.allowSingleInvoice
  ) {
    // Family mode is for more than one target; a single invoice belongs in
    // student mode, which sends the single-invoice request.
    errors.push(`${KEY_PREFIX}.minTwo`)
  } else if (
    paidInvoices.length === 1
    && paidPreviousBalances.some(
      (p) => paidInvoices[0].studentId !== undefined && p.studentId !== paidInvoices[0].studentId,
    )
  ) {
    // The server stores a one-invoice payment as that student's payment, so
    // it can only settle that student's previous balance.
    errors.push(`${KEY_PREFIX}.singleInvoiceOtherStudent`)
  } else if (count > MAX_APPLICATIONS) {
    errors.push(`${KEY_PREFIX}.maxApplications`)
  }

  return { valid: errors.length === 0, errors }
}

/**
 * The request's target fields for a set of allocations. Each amount is
 * rounded to 2dp and the total is the sum of those rounded amounts, so the
 * total always equals the entries exactly (the server refuses a difference).
 */
export function buildManualPaymentTargets(
  allocations: Record<string, string>,
  openInvoices: readonly OpenInvoiceRow[],
  previousBalances: readonly PreviousBalanceRow[] = [],
): ManualPaymentTargets {
  const invoiceEntries = openInvoices
    .map((inv) => ({ invoiceId: inv.invoiceId, amount: round2(Math.max(0, parseAmount(allocations[inv.invoiceId]))) }))
    .filter((entry) => entry.amount > 0)
  const previousEntries = previousBalances
    .map((p) => ({
      targetType: 'opening_balance' as const,
      studentId: p.studentId,
      amount: round2(Math.max(0, parseAmount(allocations[previousBalanceKey(p.studentId)]))),
    }))
    .filter((entry) => entry.amount > 0)

  const amount = round2(
    [...invoiceEntries, ...previousEntries].reduce((sum, entry) => sum + entry.amount, 0),
  )

  if (invoiceEntries.length === 1 && previousEntries.length === 0) {
    return { invoiceId: invoiceEntries[0].invoiceId, amount }
  }
  return { applications: [...invoiceEntries, ...previousEntries], amount }
}

/** Every target at its full amount: everything that is owed. */
export function allocateEverything(
  openInvoices: readonly OpenInvoiceRow[],
  previousBalances: readonly PreviousBalanceRow[] = [],
): Record<string, string> {
  const allocations: Record<string, string> = {}
  for (const inv of openInvoices) {
    allocations[inv.invoiceId] = inv.amountDue > 0 ? String(inv.amountDue) : ''
  }
  for (const p of previousBalances) {
    allocations[previousBalanceKey(p.studentId)] = p.remaining > 0 ? String(p.remaining) : ''
  }
  return allocations
}

/**
 * Spreads an amount received over the targets: invoices first, in the order
 * given (the caller lists them oldest due first), then previous balances.
 * `unallocated` is what was left once every target was full.
 */
export function spreadAmount(
  total: number,
  openInvoices: readonly OpenInvoiceRow[],
  previousBalances: readonly PreviousBalanceRow[] = [],
): { allocations: Record<string, string>; unallocated: number } {
  let remaining = round2(Math.max(0, total))
  const allocations: Record<string, string> = {}
  const take = (key: string, cap: number) => {
    const slice = round2(Math.min(remaining, Math.max(0, cap)))
    allocations[key] = slice > 0 ? String(slice) : ''
    remaining = round2(remaining - slice)
  }
  for (const inv of openInvoices) take(inv.invoiceId, inv.amountDue)
  for (const p of previousBalances) take(previousBalanceKey(p.studentId), p.remaining)
  return { allocations, unallocated: remaining }
}

/** The sum of the positive amounts entered, to 2dp. */
export function allocatedTotal(allocations: Record<string, string>): number {
  return round2(
    Object.values(allocations).reduce((sum, raw) => sum + Math.max(0, parseAmount(raw)), 0),
  )
}
