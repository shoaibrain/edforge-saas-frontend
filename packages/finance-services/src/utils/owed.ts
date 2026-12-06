import type { DashboardSummary } from '@edforge/types'

/**
 * Owed, in one model (S3-07, L-1), from the dashboard summary read with
 * `academicYear`. Every surface that says "owed", "late", "previous dues"
 * or "paid so far" reads it from here, so the figures agree:
 *
 * - owed = this year's open invoices (`outstanding`) = not due + late;
 * - not due = the `agingReport` bucket that is not past due (`maxDays` 0);
 * - late = one day or more past due, by age 1–30, 31–60 and 60+ (the
 *   server's 61-90 and 90+ together);
 * - previous dues (opening balances) stay apart, never added into owed;
 * - paid so far = collected ÷ billed, by value, on the same invoices.
 *
 * Figures come only from the server's totals, never from a loaded page.
 * When the buckets do not add up to `outstanding`, or the server stopped at
 * its row ceiling, the model says so and gives no figure.
 */

type AgingBucket = DashboardSummary['agingReport'][number]

export type LateAge = '1-30' | '31-60' | '60+'
export const LATE_AGES: readonly LateAge[] = ['1-30', '31-60', '60+']

export interface OwedAmount {
  amount: number
  /** Invoices: `agingReport` counts invoices per bucket. */
  invoices: number
}

export interface OwedFigures {
  ok: true
  /** This year's open invoices: not due + late. */
  owed: number
  notDue: OwedAmount
  late: OwedAmount
  /** Late by age; the amounts sum to `late`. */
  lateAges: Record<LateAge, OwedAmount>
  /** Opening balances still owed, apart from owed; null when the server sends none or nothing is owed. */
  previousDues: { amount: number; accounts?: number } | null
  /** Collected ÷ billed by value; `rate` (0–100) is null when nothing is billed. */
  paidSoFar: { collected: number; billed: number; rate: number | null }
}

export interface OwedUnknown {
  ok: false
  /** `mismatch`: the age buckets do not add up to `outstanding`. `truncated`: the server read stopped at its row ceiling. */
  reason: 'mismatch' | 'truncated'
}

export type OwedSummary = OwedFigures | OwedUnknown

const money = (n: number) => Math.round(n * 100) / 100

/** Not past its due date yet (the server's "Current" bucket). */
export const isNotDue = (b: Pick<AgingBucket, 'maxDays'>) => b.maxDays === 0
/** One day or more past due. */
export const isLate = (b: Pick<AgingBucket, 'minDays'>) => b.minDays >= 1
/** The age a late bucket sits in. */
export function lateAgeOf(b: Pick<AgingBucket, 'minDays'>): LateAge {
  return b.minDays <= 30 ? '1-30' : b.minDays <= 60 ? '31-60' : '60+'
}

function total(rows: readonly AgingBucket[]): OwedAmount {
  return { amount: money(rows.reduce((n, b) => n + b.amount, 0)), invoices: rows.reduce((n, b) => n + b.count, 0) }
}

export function owedSummary(
  s: Pick<DashboardSummary, 'outstanding' | 'agingReport' | 'totalInvoiced' | 'totalCollected' | 'previousBalanceOutstanding' | 'previousBalanceAccounts' | 'truncated'>,
): OwedSummary {
  if (s.truncated) return { ok: false, reason: 'truncated' }
  const aging = s.agingReport ?? []
  const notDue = total(aging.filter(isNotDue))
  const lateRows = aging.filter(isLate)
  const late = total(lateRows)
  const owed = money(s.outstanding ?? 0)
  // Parts that do not make the whole are not shown as either (half a paisa of rounding allowed).
  if (Math.abs(money(notDue.amount + late.amount) - owed) > 0.005) return { ok: false, reason: 'mismatch' }
  const lateAges = Object.fromEntries(LATE_AGES.map((age) => [age, total(lateRows.filter((b) => lateAgeOf(b) === age))])) as Record<LateAge, OwedAmount>
  const prev = s.previousBalanceOutstanding
  const billed = money(s.totalInvoiced ?? 0)
  const collected = money(s.totalCollected ?? 0)
  return {
    ok: true,
    owed,
    notDue,
    late,
    lateAges,
    previousDues:
      typeof prev === 'number' && money(prev) > 0
        ? { amount: money(prev), ...(typeof s.previousBalanceAccounts === 'number' ? { accounts: s.previousBalanceAccounts } : {}) }
        : null,
    paidSoFar: { collected, billed, rate: billed > 0 ? (collected / billed) * 100 : null },
  }
}
