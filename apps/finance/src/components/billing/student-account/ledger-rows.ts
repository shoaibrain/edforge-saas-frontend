/**
 * Statement lines as ledger rows: newest first, one signed amount each.
 *
 * The ledger writes a reversal as a negative amount on the side it reverses,
 * so `debit − credit` is each entry's effect on the balance. An `adjustment`
 * is told apart by where its sign falls (the write sites in the finance
 * service): a negative credit reverses a payment (`referenceId` = the
 * payment), a negative debit reduces an invoice (`referenceId` = the invoice),
 * and a `referenceId` of `OPENING#…` changes the previous balance.
 *
 * One payment spread over several invoices writes one entry per invoice, in
 * one transaction. Those arrive next to each other and become one row.
 */

import type { AccountStatement, StatementLine } from '@edforge/types'

export type LedgerKind =
  | 'invoice'
  | 'payment'
  | 'refund'
  | 'void'
  | 'writeOff'
  | 'cancelled'
  | 'previous'
  | 'previousChanged'
  | 'adjustment'

export type LedgerGroup = 'charges' | 'payments' | 'refunds' | 'adjustments'

export interface LedgerLink {
  to: 'invoice' | 'payment'
  id: string
}

export interface LedgerRow {
  key: string
  date: string
  kind: LedgerKind
  group: LedgerGroup
  /** Signed effect on the balance: positive raises what is owed. */
  amount: number
  /** The balance after this row. */
  balance: number
  descriptions: string[]
  link?: LedgerLink
  /** A previous balance's as-of day (FIN-6.4), from the statement line. */
  effectiveDate?: string
  /** The day the money came in, sent only when it was recorded on a later day. */
  receivedDate?: string
}

/**
 * The period as the statement and its PDF total it: charges are every debit and
 * payments every credit, reversals included, so a write-off lowers charges and
 * a refund lowers payments. `taken off` and `returned` say by how much.
 */
export interface LedgerFigures {
  charges: number
  payments: number
  takenOff: number
  returned: number
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/** Read here until the published types carry it (shared-types 0.132.0). */
const receivedOn = (line: StatementLine) => (line as StatementLine & { receivedDate?: string }).receivedDate

function effectOf(line: StatementLine): number {
  return round2(line.debit - line.credit)
}

export function kindOf(line: StatementLine): LedgerKind {
  switch (line.entryType) {
    case 'invoice':
      return 'invoice'
    case 'payment':
      return 'payment'
    case 'refund':
      return 'refund'
    case 'write_off':
      return 'writeOff'
    // A counter discount given with a payment (#1484): money off, not money received.
    case 'discount':
      return 'adjustment'
    case 'opening_balance':
      return 'previous'
    case 'adjustment':
      if (line.referenceId.startsWith('OPENING#')) return 'previousChanged'
      if (line.credit < 0) return 'void'
      if (line.debit < 0) return 'cancelled'
      return 'adjustment'
    default:
      return 'adjustment'
  }
}

const GROUP: Record<LedgerKind, LedgerGroup> = {
  invoice: 'charges',
  previous: 'charges',
  payment: 'payments',
  refund: 'refunds',
  void: 'refunds',
  writeOff: 'adjustments',
  cancelled: 'adjustments',
  previousChanged: 'adjustments',
  adjustment: 'adjustments',
}

function linkOf(kind: LedgerKind, line: StatementLine): LedgerLink | undefined {
  if (!line.referenceId || line.referenceId.includes('#')) return undefined
  if (kind === 'invoice' || kind === 'writeOff' || kind === 'cancelled') {
    return { to: 'invoice', id: line.referenceId }
  }
  if (kind === 'payment' || kind === 'void') return { to: 'payment', id: line.referenceId }
  return undefined
}

/**
 * A payment, a refund and a void each write all their entries at once, under
 * their own id, so the reference alone marks the transaction. An invoice can be
 * written off or changed more than once in a day, so the rest also need the time.
 */
const ONE_TRANSACTION_PER_REFERENCE = new Set<LedgerKind>(['payment', 'refund', 'void'])

/** Rows in write order, entries of one transaction merged. */
function groupLines(lines: readonly StatementLine[]): LedgerRow[] {
  const rows: LedgerRow[] = []
  lines.forEach((line, index) => {
    const kind = kindOf(line)
    const last = rows[rows.length - 1]
    const prev = index > 0 ? lines[index - 1] : undefined
    const sameTransaction =
      last
      && prev
      && prev.entryType === line.entryType
      && prev.referenceId === line.referenceId
      && prev.date === line.date
      && kindOf(prev) === kind
      && (ONE_TRANSACTION_PER_REFERENCE.has(kind) || prev.createdAt === undefined || prev.createdAt === line.createdAt)
    if (sameTransaction) {
      last.amount = round2(last.amount + effectOf(line))
      last.balance = line.balance
      last.descriptions.push(line.description)
      return
    }
    const received = receivedOn(line)
    rows.push({
      key: line.entryId ?? `${line.date}-${index}`,
      date: line.date,
      kind,
      group: GROUP[kind],
      amount: effectOf(line),
      balance: line.balance,
      descriptions: [line.description],
      link: linkOf(kind, line),
      ...(line.effectiveDate && (kind === 'previous' || kind === 'previousChanged') && { effectiveDate: line.effectiveDate }),
      ...(received && received !== line.date && { receivedDate: received }),
    })
  })
  return rows
}

export function ledgerRows(lines: readonly StatementLine[]): LedgerRow[] {
  return groupLines(lines).reverse()
}

export function ledgerFigures(lines: readonly StatementLine[]): LedgerFigures {
  let charges = 0
  let payments = 0
  let takenOff = 0
  let returned = 0
  for (const line of lines) {
    charges += line.debit
    payments += line.credit
    if (line.debit < 0) takenOff -= line.debit
    if (line.credit < 0) returned -= line.credit
  }
  return { charges: round2(charges), payments: round2(payments), takenOff: round2(takenOff), returned: round2(returned) }
}

/**
 * The server's split of the period totals (FIN-8.1), signed as on the ledger.
 * Null when the API predates it; the panel then shows `ledgerFigures`.
 */
export interface StatementBreakdown {
  charges: number
  payments: number
  grossCharges: number
  adjustments: number
  writeOffs: number
  grossReceipts: number
  creditAdjustments: number
  voids: number
  refunds: number
}

function finite(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v)
}

export function statementBreakdown(statement: AccountStatement): StatementBreakdown | null {
  const { grossCharges, adjustments, writeOffs, grossReceipts, voids, refunds } = statement
  if (
    !finite(grossCharges) || !finite(adjustments) || !finite(writeOffs)
    || !finite(grossReceipts) || !finite(voids) || !finite(refunds)
  ) {
    return null
  }
  return {
    charges: statement.periodCharges,
    payments: statement.periodPayments,
    grossCharges,
    adjustments,
    writeOffs,
    grossReceipts,
    creditAdjustments: finite(statement.creditAdjustments) ? statement.creditAdjustments : 0,
    voids,
    refunds,
  }
}

/** Rows grouped by the day they were recorded, newest day first. */
export function rowsByDay(rows: readonly LedgerRow[]): Array<{ date: string; rows: LedgerRow[] }> {
  const days: Array<{ date: string; rows: LedgerRow[] }> = []
  for (const row of rows) {
    const day = days[days.length - 1]
    if (day && day.date === row.date) day.rows.push(row)
    else days.push({ date: row.date, rows: [row] })
  }
  return days
}
