/**
 * The figures of a student's statement (review screen "A student's account"):
 * the ledger from what was brought forward to the balance at the top, each
 * line under Charged or under Paid or credited; what is late apart from what
 * is not due yet; and the year's totals. Pure, so the money is tested here.
 *
 * Ledger signs (studentLedgerEntrySchema): `debit` raises the balance and
 * `credit` lowers it; a reversal is a negative amount on the side it reverses.
 */
import type { StatementLine } from '@edforge/types'
import { bsOf, localDigits } from '@edforge/date-utils'
import { monthName, type CalendarKind } from '../../../../lib/finance/calendar'
import { roundMoney } from '../../../../utils/amount'
import { kindOf, type LedgerKind } from '../ledger-rows'
import type { OwedItem } from '../account-figures'

export interface StatementRow {
  key: string
  date: string
  kind: LedgerKind
  /** The server's words for the line, entries of one transaction joined. */
  what: string
  /** What the line added to what is owed (the Charged column); 0 when none. */
  charged: number
  /** What the line took off (the Paid or credited column); 0 when none. */
  paid: number
  /** Taken off without money received (a credit note, a discount, a write-off): drawn in the credit colour. */
  credit: boolean
  /** The balance after the line. */
  balance: number
  link?: { to: 'invoice' | 'payment'; id: string }
}

const ONE_TRANSACTION = new Set<LedgerKind>(['payment', 'refund', 'void'])

function linkOf(kind: LedgerKind, line: StatementLine): StatementRow['link'] {
  if (!line.referenceId || line.referenceId.includes('#')) return undefined
  if (kind === 'invoice' || kind === 'writeOff' || kind === 'cancelled') return { to: 'invoice', id: line.referenceId }
  if (kind === 'payment' || kind === 'void') return { to: 'payment', id: line.referenceId }
  return undefined
}

/**
 * Oldest first, as a statement reads. A line's effect lands in one column: a
 * positive effect is a charge, a negative one is paid or credited, whichever
 * side the ledger wrote it on (a refund lowers what was paid, so it charges).
 */
export function statementRows(lines: readonly StatementLine[]): StatementRow[] {
  const rows: StatementRow[] = []
  lines.forEach((line, index) => {
    const kind = kindOf(line)
    const effect = roundMoney(line.debit - line.credit)
    const prev = index > 0 ? lines[index - 1] : undefined
    const last = rows[rows.length - 1]
    const same =
      last && prev && prev.entryType === line.entryType && prev.referenceId === line.referenceId && prev.date === line.date && kindOf(prev) === kind && ONE_TRANSACTION.has(kind)
    if (same) {
      const total = roundMoney(last.charged - last.paid + effect)
      last.charged = total > 0 ? total : 0
      last.paid = total < 0 ? -total : 0
      last.balance = line.balance
      if (line.description && !last.what.includes(line.description)) last.what = `${last.what}, ${line.description}`
      return
    }
    rows.push({
      key: line.entryId ?? `${line.date}-${index}`,
      date: line.date,
      kind,
      what: line.description,
      charged: effect > 0 ? effect : 0,
      paid: effect < 0 ? -effect : 0,
      credit: effect < 0 && kind !== 'payment',
      balance: line.balance,
      link: linkOf(kind, line),
    })
  })
  return rows
}

export interface YearTotals {
  billed: number
  paid: number
  credited: number
}

/**
 * The period in three figures that add up to its change in balance:
 * billed (charges, less nothing: a cancelled bill or a write-off is credited),
 * paid (money received, less what went back by a refund or a void), and
 * credited (what credit notes, discounts and write-offs took off).
 */
export function yearTotals(rows: readonly StatementRow[]): YearTotals {
  let billed = 0
  let paid = 0
  let credited = 0
  for (const r of rows) {
    if (r.kind === 'refund' || r.kind === 'void') paid -= r.charged
    else billed += r.charged
    if (r.credit) credited += r.paid
    else paid += r.paid
  }
  return { billed: roundMoney(billed), paid: roundMoney(paid), credited: roundMoney(credited) }
}

export interface OwedSplit {
  /** Owed past its due day, previous dues included. */
  late: number
  /** The most days any of it is late; 0 when previous dues alone are late (they have no due day). */
  lateDays: number
  /** Owed and not due yet. */
  notDue: number
  /** The first due day of what is not due yet. */
  nextDue: string | null
}

/** What the hero splits: the late part and the part not due yet, never mixed. */
export function owedSplit(items: readonly OwedItem[]): OwedSplit {
  let late = 0
  let lateDays = 0
  let notDue = 0
  let nextDue: string | null = null
  for (const i of items) {
    if (i.kind === 'previous' || i.state === 'late') {
      late += i.amountDue
      lateDays = Math.max(lateDays, i.daysLate)
    } else {
      notDue += i.amountDue
      if (i.dueDate && (!nextDue || i.dueDate < nextDue)) nextDue = i.dueDate
    }
  }
  return { late: roundMoney(late), lateDays, notDue: roundMoney(notDue), nextDue }
}

/** The day in the school's calendar without its year, as a statement line reads: "1 Kartik", "18 October". */
export function dayMonth(isoDate: string, kind: CalendarKind, locale: 'en' | 'ne' = 'en'): string {
  const day = isoDate.slice(0, 10)
  const bs = kind === 'bs' ? bsOf(day) : null
  if (bs) return localDigits(`${bs.day} ${monthName({ year: bs.year, month: bs.month }, 'bs', locale)}`, locale)
  const at = new Date(`${day}T00:00:00Z`)
  if (Number.isNaN(at.getTime())) return ''
  return localDigits(`${at.getUTCDate()} ${monthName({ year: at.getUTCFullYear(), month: at.getUTCMonth() + 1 }, 'ad', locale)}`, locale)
}
