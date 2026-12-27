/**
 * What the counter shows beyond the money rule itself (`lib/money/counter`):
 * which ticked bills the money pays, the drawer a cashier is filling, and a
 * payment that may be this one already.
 */
import type { Payment } from '@edforge/types'
import { schoolDayOf } from '@edforge/date-utils'
import { drawerOn } from '../../lib/finance/payments'
import type { OwedLine } from '../../components/billing/take-payment/pay-model'
import { roundMoney } from '../../utils/amount'

export interface TickedLine extends OwedLine {
  ticked: boolean
  sibling: boolean
}

/** The student's own bills are ticked, but not a repeat of one; a brother's or sister's never is. */
export function tickedByDefault(line: OwedLine, studentId: string): boolean {
  return line.studentId === studentId && !line.duplicate
}

interface DrawerRow {
  method: 'cash' | 'cheque' | 'bank_transfer' | 'other'
  amount: number
  count: number
}

export interface DrawerView {
  total: number
  count: number
  rows: DrawerRow[]
  /** Cash to count before closing. */
  cash: number
  last: Payment | null
  /** Today's receipts, newest first. */
  taken: Payment[]
}

const rowOf = (gateway: string): DrawerRow['method'] =>
  gateway === 'cash' || gateway === 'cheque' || gateway === 'bank_transfer' ? gateway : 'other'

/**
 * When the money was recorded. A payment given only a day in `paidAt` would read
 * as midnight UTC, so its time of day comes from `createdAt`.
 */
export const momentOf = (p: Payment): string => (p.paidAt?.includes('T') ? p.paidAt : p.createdAt)

/**
 * Today's takings. An accountant's drawer counts only what they recorded
 * themselves (`own` is their user id); a principal or admin sees the counter's.
 */
export function drawerView(payments: readonly Payment[], today: string, timeZone: string | undefined, own: string | null): DrawerView {
  const mine = own === null ? payments : payments.filter((p) => p.paidBy === own)
  const taken = mine.filter(
    (p) => (p.status === 'completed' || p.status === 'partially_refunded') && !!p.paidAt && schoolDayOf(p.paidAt, timeZone) === today,
  )
  const rows = new Map<DrawerRow['method'], DrawerRow>(
    (['cash', 'cheque', 'bank_transfer'] as const).map((method) => [method, { method, amount: 0, count: 0 }]),
  )
  for (const p of taken) {
    const method = rowOf(p.gateway)
    const row = rows.get(method) ?? { method, amount: 0, count: 0 }
    rows.set(method, { method, amount: roundMoney(row.amount + p.amount), count: row.count + 1 })
  }
  const newest = [...taken].sort((a, b) => (momentOf(a) < momentOf(b) ? 1 : -1))
  return {
    total: roundMoney(taken.reduce((n, p) => n + p.amount, 0)),
    count: taken.length,
    rows: [...rows.values()],
    cash: drawerOn(today, mine, timeZone).inDrawer,
    last: newest[0] ?? null,
    taken: newest,
  }
}

const RECENT_MS = 10 * 60 * 1000

/** A payment in the last ten minutes for one of these bills: taking it again is a second payment. */
export function justPaid(payments: readonly Payment[], invoiceIds: ReadonlySet<string>, now: number): Payment | null {
  return (
    payments.find((p) => {
      if (p.status !== 'completed' || !p.paidAt) return false
      const age = now - Date.parse(momentOf(p))
      if (age < 0 || age > RECENT_MS) return false
      const targets = [p.invoiceId, ...(p.applications ?? []).map((a) => ('invoiceId' in a ? a.invoiceId : null))]
      return targets.some((id) => !!id && invoiceIds.has(id))
    }) ?? null
  )
}

