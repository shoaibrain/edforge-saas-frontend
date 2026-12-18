/**
 * The wide counter's money rules, pure: the cash handed over and what to give
 * back, what the payment leaves on the payer's own account, the drawer before
 * and after, and the drawer's one-bar mix of how the day's money came in.
 * Every figure is rounded to the paisa.
 */
import { counterOwed } from '../../../lib/finance'
import { parseAmountInput, roundMoney } from '../../../utils/amount'
import type { DrawerFigures, ExpectedRow } from './counter-desk'
import type { OwedLine } from './pay-model'

export interface CashGiven {
  /** What the guardian handed over: the amount received until it is typed. */
  given: number
  /** Change to hand back, 0 when none. */
  back: number
  /** How much the cash falls short of the amount received, 0 when it covers it. */
  short: number
}

/**
 * Cash handed over against `received` (the amount typed or filled in) and
 * `applied` (what goes on the account). Typing more than is owed by cash is
 * change too, so the default is the amount received, never the amount applied.
 */
export function cashGiven(text: string, received: number, applied: number): CashGiven {
  const given = text.trim() === '' ? roundMoney(received) : parseAmountInput(text)
  const diff = roundMoney(given - applied)
  return { given, back: Math.max(0, diff), short: Math.max(0, roundMoney(-diff)) }
}

/**
 * What the payer's own bills owe after this payment (a fee billed twice
 * counted once, as the bills step counts it). Brothers' and sisters' bills
 * picked from "Also in this family" are theirs, so they don't count here.
 */
export function ownOwedAfter(lines: readonly OwedLine[], paying: ReadonlyMap<string, number>, siblingStudents: ReadonlySet<string>): number {
  const own = lines.filter((l) => !siblingStudents.has(l.studentId))
  const paid = own.reduce((n, l) => n + (paying.get(l.key) ?? 0), 0)
  return Math.max(0, roundMoney(counterOwed(own) - paid))
}

/** The drawer's figure once `amount` is added. */
export function drawerAfter(before: number, amount: number): number {
  return roundMoney(before + amount)
}

/** The kit's ink strengths for the mix bar, the largest way of paying darkest. */
const SHADES = [100, 66, 42, 24, 14, 8] as const

export interface MixPart {
  gateway: string
  amount: number
  count: number
  /** Percent of the primary ink, for the segment and its swatch. */
  shade: number
}

/** The drawer's ways of paying as bar segments, largest first; methods with no money are left out. */
export function drawerMix(methods: DrawerFigures['methods']): MixPart[] {
  return [...methods]
    .filter((m) => m.amount > 0)
    .sort((a, b) => b.amount - a.amount)
    .map((m, i) => ({ gateway: m.gateway, amount: m.amount, count: m.count, shade: SHADES[Math.min(i, SHADES.length - 1)]! }))
}

/** What is still expected at the counter today, and from how many families (a student with no family counts alone). */
export function stillExpected(rows: readonly ExpectedRow[]): { amount: number; families: number } {
  const families = new Set(rows.map((r) => r.familyId ?? `student:${r.studentId}`))
  return { amount: roundMoney(rows.reduce((n, r) => n + r.amount, 0)), families: families.size }
}
