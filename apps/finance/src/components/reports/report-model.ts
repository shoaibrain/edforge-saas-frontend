/**
 * The Collections report's figures (F-10), all from the server's dashboard
 * summary for the chosen term or year. Nothing here invents a figure: a part
 * the server does not send is null, and the page leaves it out.
 *
 * - Months: `monthlyCollections` by school month (each with its first and
 *   last AD day), billed against what came in. An older server's month
 *   without its days is not re-bucketed.
 * - The school's long breaks name the month they fall in (holidays of the
 *   year, two days or more, that students have off).
 * - How it came in: `paymentsByGatewayAmount`, by method.
 * - Grades furthest behind: the server's `byGradeLevel`, least paid first.
 */
import type { DashboardSummary } from '@edforge/types'
import type { SchoolHoliday } from '@edforge/finance-services'
import { monthOf, type CalendarKind, type CalendarMonth } from '../../lib/finance/calendar'

export interface ReportMonth {
  month: CalendarMonth
  startDate: string
  endDate: string
  billed: number
  cameIn: number
  /** The longest break in the month (its name), or null. */
  event: string | null
}

export interface ReportMethod {
  gateway: string
  amount: number
  /** Whole percent of all that came in. */
  pct: number
}

export interface ReportGrade {
  gradeLevel: string
  billed: number
  cameIn: number
  owed: number
  /** Whole percent of what was billed that came in; null when nothing was billed. */
  pct: number | null
}

const ISO_DAY = /^\d{4}-\d{2}-\d{2}/
const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)
const DAY_MS = 86_400_000
/** A break this many days or longer names its month; a single holiday does not. */
const BREAK_DAYS = 2

function days(from: string, to: string): number {
  return Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / DAY_MS) + 1
}

/** The days of [from, to] inside [start, end], both inclusive. */
function overlap(from: string, to: string, start: string, end: string): number {
  const a = from > start ? from : start
  const b = to < end ? to : end
  return a > b ? 0 : days(a, b)
}

/** The longest break students have off inside the month, by its days in the month. */
export function monthEvent(holidays: readonly SchoolHoliday[] | undefined, start: string, end: string): string | null {
  let best: { name: string; days: number } | null = null
  for (const h of holidays ?? []) {
    if (!h || h.affectsStudents === false || typeof h.date !== 'string' || !ISO_DAY.test(h.date)) continue
    const to = typeof h.endDate === 'string' && ISO_DAY.test(h.endDate) ? h.endDate.slice(0, 10) : h.date.slice(0, 10)
    if (days(h.date, to) < BREAK_DAYS) continue
    const inMonth = overlap(h.date.slice(0, 10), to, start, end)
    if (inMonth > 0 && (!best || inMonth > best.days)) best = { name: h.name.trim(), days: inMonth }
  }
  return best?.name || null
}

export function reportMonths(summary: Pick<DashboardSummary, 'monthlyCollections'> | undefined, kind: CalendarKind, holidays?: readonly SchoolHoliday[]): ReportMonth[] {
  const rows = Array.isArray(summary?.monthlyCollections) ? summary.monthlyCollections : []
  return rows
    .filter((r) => !!r && typeof r.startDate === 'string' && ISO_DAY.test(r.startDate) && typeof r.endDate === 'string' && ISO_DAY.test(r.endDate) && num(r.collected) && num(r.invoiced))
    .sort((a, b) => (a.startDate as string).localeCompare(b.startDate as string))
    .map((r) => {
      const start = (r.startDate as string).slice(0, 10)
      const end = (r.endDate as string).slice(0, 10)
      return { month: monthOf(start, kind), startDate: start, endDate: end, billed: r.invoiced, cameIn: r.collected, event: monthEvent(holidays, start, end) }
    })
}

/** What was billed in the period and what of it came in, from the server's totals; null when nothing was billed. */
export function reportTotals(summary: Pick<DashboardSummary, 'totalInvoiced' | 'totalCollected'> & { collectedOnBills?: number } | undefined): { billed: number; cameIn: number; pct: number } | null {
  if (!summary || !num(summary.totalInvoiced) || summary.totalInvoiced <= 0) return null
  const cameIn = num(summary.collectedOnBills) ? summary.collectedOnBills : num(summary.totalCollected) ? summary.totalCollected : null
  if (cameIn === null) return null
  return { billed: summary.totalInvoiced, cameIn, pct: Math.round((cameIn / summary.totalInvoiced) * 100) }
}

/** The month that came in lowest against its bills, when at least three months were billed. */
export function lowestMonth(months: readonly ReportMonth[]): (ReportMonth & { pct: number }) | null {
  const billed = months.filter((m) => m.billed > 0).map((m) => ({ ...m, pct: Math.round((m.cameIn / m.billed) * 100) }))
  if (billed.length < 3) return null
  return billed.reduce((low, m) => (m.pct < low.pct ? m : low))
}

export function reportMethods(byGateway: Record<string, number> | undefined): ReportMethod[] {
  if (!byGateway || typeof byGateway !== 'object') return []
  const rows = Object.entries(byGateway).filter(([, a]) => num(a) && a > 0)
  const total = rows.reduce((n, [, a]) => n + a, 0)
  if (total <= 0) return []
  return rows.map(([gateway, amount]) => ({ gateway, amount, pct: Math.round((amount / total) * 100) })).sort((a, b) => b.amount - a.amount)
}

/** How many in ten came in without cash, rounded down; null with no split. */
export function withoutCashInTen(methods: readonly ReportMethod[]): number | null {
  const total = methods.reduce((n, m) => n + m.amount, 0)
  if (total <= 0) return null
  const cash = methods.find((m) => m.gateway === 'cash')?.amount ?? 0
  return Math.floor(((total - cash) / total) * 10)
}

export function reportGrades(rows: DashboardSummary['byGradeLevel'] | undefined): ReportGrade[] {
  if (!Array.isArray(rows)) return []
  return rows
    .filter((r) => !!r && typeof r.gradeLevel === 'string' && num(r.totalInvoiced) && num(r.totalCollected) && r.totalInvoiced > 0)
    .map((r) => ({
      gradeLevel: r.gradeLevel,
      billed: r.totalInvoiced,
      cameIn: r.totalCollected,
      owed: num(r.outstanding) ? r.outstanding : Math.max(0, r.totalInvoiced - r.totalCollected),
      pct: Math.round((r.totalCollected / r.totalInvoiced) * 100),
    }))
    .sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0) || b.owed - a.owed)
}
