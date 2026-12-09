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
  /**
   * Not due, split into due later and due today (school day), when the server
   * sends the split and it adds up to not due; null otherwise (R4B-5).
   */
  notDueSplit: { later: OwedAmount; today: OwedAmount } | null
  /** Collected ÷ billed by value; `rate` (0–100) is null when nothing is billed. */
  paidSoFar: { collected: number; billed: number; rate: number | null }
}

export interface OwedUnknown {
  ok: false
  /**
   * `mismatch`: the age buckets do not add up to `outstanding`. `truncated`: the server read stopped at its row ceiling.
   * `incomplete`: the summary came back without a figure owed is built from (no `outstanding`, no age buckets, a bucket
   * without an amount); a missing figure is left out, never read as 0.
   */
  reason: 'mismatch' | 'truncated' | 'incomplete'
}

export type OwedSummary = OwedFigures | OwedUnknown

const money = (n: number) => Math.round(n * 100) / 100

/** Not past its due date yet (the server's "Current" bucket). */
export const isNotDue = (b: Pick<AgingBucket, 'maxDays'>) => b.maxDays === 0
/** One day or more past due. */
export const isLate = (b: Pick<AgingBucket, 'minDays'>) => b.minDays >= 1

/** An age of what is owed: not due yet, or late by 1–30, 31–60 or 60+ days. */
export type OwedAge = 'notDue' | LateAge
export const OWED_AGES: readonly OwedAge[] = ['notDue', ...LATE_AGES]

/** The first day past due of each late age. */
const LATE_FROM: Record<LateAge, number> = { '1-30': 1, '31-60': 31, '60+': 61 }

/**
 * The one Needs-you threshold (S3-09, W2-D2): "late more than 30 days" on the
 * phone upright and on its side, on the desktop, and on Today, as the
 * server's `overdueAccounts.over30` counts it.
 */
export const NEEDS_YOU_LATE_DAYS = 30

/** The one age rule: days past due → not due (0 or fewer), 1–30, 31–60, 60+. */
export function owedAgeOfDays(days: number): OwedAge {
  return days <= 0 ? 'notDue' : days <= 30 ? '1-30' : days <= 60 ? '31-60' : '60+'
}

/** The age a late bucket sits in. */
export function lateAgeOf(b: Pick<AgingBucket, 'minDays'>): LateAge {
  const age = owedAgeOfDays(b.minDays)
  return age === 'notDue' ? '1-30' : age
}

/**
 * A server age bucket's days past due: 0 for "Current", its first day once
 * late, and null for a bucket that straddles the due date (it fits no age).
 */
export function bucketDays(b: Pick<AgingBucket, 'minDays' | 'maxDays'>): number | null {
  return isNotDue(b) ? 0 : isLate(b) ? b.minDays : null
}

/** Something owed: an invoice (its days past due) or a server bucket (`bucketDays`, its invoice count). */
export interface OwedItem {
  days: number | null
  amount: number
  /** Invoices it holds; 1 when absent (an invoice). */
  count?: number
}

/**
 * owedAges (S3-09, W2-D2): what is owed by age, with the one rule, from
 * invoices or from the server's `agingReport` alike. Amounts to the paisa;
 * an item that fits no age (days null) is left out.
 */
export function owedAges(items: Iterable<OwedItem>): Record<OwedAge, OwedAmount> {
  const out = Object.fromEntries(OWED_AGES.map((a) => [a, { amount: 0, invoices: 0 }])) as Record<OwedAge, OwedAmount>
  for (const item of items) {
    if (item.days === null) continue
    const age = out[owedAgeOfDays(item.days)]
    age.amount += item.amount
    age.invoices += item.count ?? 1
  }
  for (const a of OWED_AGES) out[a].amount = money(out[a].amount)
  return out
}

const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n)

/** A server age bucket with the days, amount and count owed is read from. */
const isBucket = (b: unknown): b is AgingBucket =>
  !!b &&
  typeof b === 'object' &&
  isNum((b as AgingBucket).minDays) &&
  isNum((b as AgingBucket).amount) &&
  isNum((b as AgingBucket).count) &&
  ((b as AgingBucket).maxDays === null || isNum((b as AgingBucket).maxDays))

/** The server's age buckets as owed items; a malformed report or bucket is left out rather than read. */
export const agingItems = (aging: readonly AgingBucket[] | null | undefined): OwedItem[] =>
  (Array.isArray(aging) ? aging : []).filter(isBucket).map((b) => ({ days: bucketDays(b), amount: b.amount, count: b.count }))

function sumAges(ages: Record<OwedAge, OwedAmount>, keep: (a: LateAge) => boolean): OwedAmount {
  const rows = LATE_AGES.filter(keep).map((a) => ages[a])
  return { amount: money(rows.reduce((n, r) => n + r.amount, 0)), invoices: rows.reduce((n, r) => n + r.invoices, 0) }
}

/** Late: every late age together. */
export const lateOf = (ages: Record<OwedAge, OwedAmount>): OwedAmount => sumAges(ages, () => true)

/** Late more than `NEEDS_YOU_LATE_DAYS`: what Needs you leads with. */
export const lateForNeedsYou = (ages: Record<OwedAge, OwedAmount>): OwedAmount => sumAges(ages, (a) => LATE_FROM[a] > NEEDS_YOU_LATE_DAYS)

/** A late age is past the Needs-you threshold. */
export const pastNeedsYou = (days: number) => days > NEEDS_YOU_LATE_DAYS

const isPart = (p: unknown): p is { count: number; amount: number } =>
  !!p && typeof p === 'object' && isNum((p as { amount: unknown }).amount) && isNum((p as { count: unknown }).count)

/** The "Current" bucket's due-later / due-today split, when sent whole and adding up to not due. */
export function notDueSplitOf(report: readonly AgingBucket[] | null | undefined, notDue: OwedAmount): OwedFigures['notDueSplit'] {
  const current = (Array.isArray(report) ? report : []).filter(isBucket).filter(isNotDue)
  if (current.length !== 1) return null
  const { notDue: later, dueToday: today } = current[0]
  if (!isPart(later) || !isPart(today)) return null
  if (Math.abs(money(later.amount + today.amount) - notDue.amount) > 0.005) return null
  return { later: { amount: money(later.amount), invoices: later.count }, today: { amount: money(today.amount), invoices: today.count } }
}

type OwedSource = Pick<DashboardSummary, 'outstanding' | 'agingReport' | 'totalInvoiced' | 'totalCollected' | 'previousBalanceOutstanding' | 'previousBalanceAccounts' | 'truncated'>

/**
 * The owed model of one dashboard summary. A partial or malformed summary
 * (an older server, a cut response) gives `incomplete` and no figure — never
 * a crash and never an owed of 0 the server did not send.
 */
export function owedSummary(s: OwedSource | null | undefined): OwedSummary {
  if (!s || typeof s !== 'object') return { ok: false, reason: 'incomplete' }
  if (s.truncated) return { ok: false, reason: 'truncated' }
  if (!isNum(s.outstanding) || !isNum(s.totalInvoiced) || !isNum(s.totalCollected)) return { ok: false, reason: 'incomplete' }
  const report: unknown = s.agingReport
  // No age buckets is only whole when nothing is owed; a bucket without its days or amount is never read as 0.
  if (report == null ? money(s.outstanding) !== 0 : !Array.isArray(report) || !report.every(isBucket)) return { ok: false, reason: 'incomplete' }
  const ages = owedAges(agingItems(s.agingReport))
  const notDue = ages.notDue
  const late = lateOf(ages)
  const owed = money(s.outstanding)
  // Parts that do not make the whole are not shown as either (half a paisa of rounding allowed).
  if (Math.abs(money(notDue.amount + late.amount) - owed) > 0.005) return { ok: false, reason: 'mismatch' }
  const lateAges = Object.fromEntries(LATE_AGES.map((age) => [age, ages[age]])) as Record<LateAge, OwedAmount>
  const prev = s.previousBalanceOutstanding
  const billed = money(s.totalInvoiced)
  const collected = money(s.totalCollected)
  return {
    ok: true,
    owed,
    notDue,
    late,
    lateAges,
    notDueSplit: notDueSplitOf(s.agingReport, notDue),
    previousDues:
      typeof prev === 'number' && money(prev) > 0
        ? { amount: money(prev), ...(typeof s.previousBalanceAccounts === 'number' ? { accounts: s.previousBalanceAccounts } : {}) }
        : null,
    paidSoFar: { collected, billed, rate: billed > 0 ? (collected / billed) * 100 : null },
  }
}
