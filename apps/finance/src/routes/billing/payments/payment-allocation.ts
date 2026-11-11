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

const DAY_MS = 86_400_000

/** Whole days past a due date; 0 when not yet due or unparsable. */
export function daysPastDue(dueDate: string | null | undefined, now: Date = new Date()): number {
  if (!dueDate) return 0
  const due = Date.parse(dueDate)
  if (!Number.isFinite(due)) return 0
  return Math.max(0, Math.floor((now.getTime() - due) / DAY_MS))
}

export interface OwedInvoiceRow extends OpenInvoiceRow {
  dueDate?: string | null
}

/** One row's standing once the entered amount is applied to it. */
export type RowStanding = 'none' | 'part' | 'cleared' | 'over'

export function rowStanding(owed: number, paying: number): RowStanding {
  if (paying > owed + 0.004) return 'over'
  if (paying <= 0) return 'none'
  return round2(owed - paying) <= 0 ? 'cleared' : 'part'
}

export interface OwedSummary {
  totalOwed: number
  overdueTotal: number
  overdueCount: number
  oldestDaysLate: number
  previousTotal: number
  invoiceCount: number
  /** What the entered amounts add up to, over the listed rows only. */
  paying: number
  /** What stays owed once the entered amounts are applied. */
  leftAfter: number
  rowCount: number
  clearedCount: number
  partCount: number
  /** A row is paying more than it owes. */
  overAllocated: boolean
}

/**
 * The figures the page shows around the allocation table: what is owed, what
 * is overdue, and what the entered amounts pay and leave behind.
 */
export function summarizeOwed(
  invoices: readonly OwedInvoiceRow[],
  previousBalances: readonly PreviousBalanceRow[],
  allocations: Record<string, string>,
  now: Date = new Date(),
): OwedSummary {
  const summary: OwedSummary = {
    totalOwed: 0,
    overdueTotal: 0,
    overdueCount: 0,
    oldestDaysLate: 0,
    previousTotal: 0,
    invoiceCount: invoices.length,
    paying: 0,
    leftAfter: 0,
    rowCount: 0,
    clearedCount: 0,
    partCount: 0,
    overAllocated: false,
  }
  const apply = (owed: number, raw: string | undefined) => {
    const paying = Math.max(0, parseAmount(raw))
    const standing = rowStanding(owed, paying)
    summary.totalOwed += owed
    summary.paying += paying
    summary.leftAfter += Math.max(0, owed - paying)
    summary.rowCount += 1
    if (standing === 'cleared') summary.clearedCount += 1
    if (standing === 'part') summary.partCount += 1
    if (standing === 'over') summary.overAllocated = true
  }
  for (const inv of invoices) {
    apply(inv.amountDue, allocations[inv.invoiceId])
    const late = daysPastDue(inv.dueDate, now)
    if (late > 0) {
      summary.overdueTotal += inv.amountDue
      summary.overdueCount += 1
      summary.oldestDaysLate = Math.max(summary.oldestDaysLate, late)
    }
  }
  for (const p of previousBalances) {
    apply(p.remaining, allocations[previousBalanceKey(p.studentId)])
    summary.previousTotal += p.remaining
  }
  summary.totalOwed = round2(summary.totalOwed)
  summary.overdueTotal = round2(summary.overdueTotal)
  summary.previousTotal = round2(summary.previousTotal)
  summary.paying = round2(summary.paying)
  summary.leftAfter = round2(summary.leftAfter)
  return summary
}

/** Every overdue invoice at its full amount; nothing else. */
export function allocateOverdue(
  invoices: readonly OwedInvoiceRow[],
  previousBalances: readonly PreviousBalanceRow[] = [],
  now: Date = new Date(),
): Record<string, string> {
  const allocations: Record<string, string> = {}
  for (const inv of invoices) {
    allocations[inv.invoiceId] =
      daysPastDue(inv.dueDate, now) > 0 && inv.amountDue > 0 ? String(inv.amountDue) : ''
  }
  for (const p of previousBalances) allocations[previousBalanceKey(p.studentId)] = ''
  return allocations
}

const AMOUNT_TEXT = /^\d*(\.\d*)?$/

/**
 * What an amount field keeps of a keystroke or paste: digits with at most two
 * decimals. A value with anything else in it (`1e5`, `-50`, letters) leaves
 * the field as it was, and extra decimals are cut, never rounded, so the
 * amount recorded is one the operator typed. Commas are dropped.
 */
export function sanitizeAmountInput(raw: string, previous: string): string {
  const value = raw.replace(/,/g, '').trim()
  if (value === '') return ''
  if (!AMOUNT_TEXT.test(value)) return previous
  const [whole, fraction] = value.split('.')
  return fraction === undefined ? whole : `${whole}.${fraction.slice(0, 2)}`
}
