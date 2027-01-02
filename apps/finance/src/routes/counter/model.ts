/**
 * What the counter shows beyond the money rule itself (`lib/money/counter`):
 * which ticked bills the money pays, the drawer being filled, and a
 * payment that may be this one already.
 */
import type { DashboardSummary, Payment } from '@edforge/types'
import { paymentDay } from '../../lib/finance/payments'
import type { OwedLine } from '../../components/billing/take-payment/pay-model'

export interface TickedLine extends OwedLine {
  ticked: boolean
  sibling: boolean
}

/** The student's own bills are ticked, but not a repeat of one; a brother's or sister's never is. */
export function tickedByDefault(line: OwedLine, studentId: string): boolean {
  return line.studentId === studentId && !line.duplicate
}

/**
 * When the money was recorded. A payment given only a day in `paidAt` would read
 * as midnight UTC, so its time of day comes from `createdAt`.
 */
export const momentOf = (p: Payment): string => (p.paidAt?.includes('T') ? p.paidAt : p.createdAt)

interface DrawerRow {
  /** The gateway the server counts it under. */
  method: string
  amount: number
  count: number
}

export interface DrawerDay {
  total: number
  count: number
  rows: DrawerRow[]
  cash: number
}

/** The order the counter draws its methods in: cash first, the check and the bank last. */
const FIRST = 'cash'
const LAST = ['cheque', 'bank_transfer']

/**
 * Today's takings as the server counted them, from the summary asked for today
 * alone. Null when the answer can't be trusted as today's whole: nothing is added
 * up here, and a partial or older answer is never shown as a figure.
 */
export function drawerDay(summary: DashboardSummary | undefined, today: string): DrawerDay | null {
  const day = summary?.cashToday
  if (!summary || !day || day.date !== today || summary.truncated) return null
  const counts = summary.paymentsByGateway
  const paid = Object.keys(day.byMethod).filter((g) => g !== FIRST && !LAST.includes(g) && (day.byMethod[g] > 0 || counts[g] > 0))
  const rows = [FIRST, ...paid, ...LAST].map((method) => ({ method, amount: day.byMethod[method] ?? 0, count: counts[method] ?? 0 }))
  return { total: day.total, count: day.paymentCount, rows, cash: day.byMethod[FIRST] ?? 0 }
}

/** Today's receipts, newest first, from a list already asked for completed payments. */
export function takenOn(payments: readonly Payment[], today: string, timeZone: string | undefined): Payment[] {
  return payments
    .filter((p) => p.status === 'completed' && paymentDay(p, timeZone) === today)
    .sort((a, b) => (momentOf(a) < momentOf(b) ? 1 : -1))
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


/** "Grade 8 B": the section letter only where the server sent one (its finPageReads). */
export const gradeAndSection = (grade: string | undefined, account: object | undefined): string | undefined =>
  grade ? [grade, (account as { classSection?: string } | undefined)?.classSection].filter(Boolean).join(' ') : undefined
