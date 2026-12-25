/**
 * What the Collections report says, worked out from the dashboard summary.
 * Parts the server does not send stay null, so the page leaves them out rather
 * than showing a zero.
 */
import type { DashboardSummary } from '@edforge/types'
import { paymentMethod, type PaymentMethod } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

interface Breakdown {
  gradeLevel: string
  totalInvoiced: number
  outstanding: number
}

/** Fields of edforge #2365, #2639 and #2659, until `@aibrains/shared-types` carries them. */
export type CollectionsSummary = DashboardSummary & {
  byGradeLevel?: Breakdown[]
  bySection?: Array<Breakdown & { section: string | null }>
  lateBySection?: Array<{ gradeLevel: string; section: string | null; students: Array<{ studentId: string; studentName: string }> }>
  stillOutByMonth?: Array<{ month: string; bills: number; daysLate: number }>
  notDueByFee?: Array<{ feeType: string; name?: string; amount: number; firstDueDate: string }>
  bySectionFeeType?: string
}

export interface MonthOut {
  month: string
  startDate: string
  billed: number
  out: number
  /** Null when the server does not say how many bills are past due. */
  bills: number | null
  daysLate: number | null
}

export function monthsOut(s: CollectionsSummary): MonthOut[] | null {
  if (!s.months?.length) return null
  const late = s.stillOutByMonth
  return s.months
    .filter((m) => m.billed > 0)
    .map((m) => {
      const row = late?.find((r) => r.month === m.month)
      return {
        month: m.month,
        startDate: m.startDate,
        billed: m.billed,
        out: roundMoney(Math.max(0, m.billed - m.paidOnBills)),
        bills: row?.bills ?? null,
        daysLate: row?.daysLate ?? null,
      }
    })
}

export interface ClassRow {
  key: string
  grade: string
  section: string | null
  billed: number
  out: number
  late: string[] | null
}

/** Classes with money still out, most first. By section where the server splits them, else by grade. */
export function classRows(s: CollectionsSummary): ClassRow[] {
  const rows: ClassRow[] = (s.bySection ?? s.byGradeLevel?.map((g) => ({ ...g, section: null })) ?? []).map((r) => ({
    key: `${r.gradeLevel}|${r.section ?? ''}`,
    grade: r.gradeLevel,
    section: r.section,
    billed: r.totalInvoiced,
    out: r.outstanding,
    late: s.bySection && s.lateBySection
      ? (s.lateBySection.find((l) => l.gradeLevel === r.gradeLevel && l.section === r.section)?.students.map((x) => x.studentName) ?? [])
      : null,
  }))
  return rows.filter((r) => r.out > 0).sort((a, b) => b.out - a.out)
}

export function totals(s: CollectionsSummary) {
  const billed = s.totalInvoiced
  const out = s.outstanding
  return { billed, out, inPct: billed > 0 ? Math.floor(((billed - out) / billed) * 100) : null }
}

/** Shares of money by method (whole percents), largest first; null when the server sends no split. */
export function methodShares(byGateway: Record<string, number> | undefined): Array<{ method: PaymentMethod; amount: number; pct: number }> | null {
  if (!byGateway || typeof byGateway !== 'object') return null
  const out = new Map<PaymentMethod, number>()
  for (const [gateway, amount] of Object.entries(byGateway)) if (Number.isFinite(amount) && amount > 0) out.set(paymentMethod(gateway), (out.get(paymentMethod(gateway)) ?? 0) + amount)
  const total = [...out.values()].reduce((n, a) => n + a, 0)
  if (total <= 0) return null
  return [...out.entries()].map(([method, amount]) => ({ method, amount: roundMoney(amount), pct: Math.round((amount / total) * 100) })).sort((a, b) => b.amount - a.amount)
}
