/**
 * The payment plan, worked out on the screen (review screen "Set up a payment
 * plan"): what each part is, when the parts fall, how the family has paid,
 * and whether the parts fit that and finish before the next term begins.
 *
 * Dates are ISO school days (AD), as the server takes them; "the 5th" is the
 * 5th in the school's own calendar, so a Bikram Sambat school's parts fall on
 * the 5th of Poush, Magh and so on.
 */
import { addIsoDays, bsOf } from '@edforge/date-utils'
import { monthFirstDay, monthOf, monthKey, nextMonth, type CalendarKind, type CalendarMonth } from '../../../lib/finance'

/** The choices of parts the screen offers. */
export const PART_CHOICES = [2, 3, 4, 5] as const
/** Parts fall on this day of each month: the day most families are paid. */
const PART_DAY = 5
/** The server keeps a plan within 180 days of today. */
const MAX_PLAN_DAYS = 180

const round2 = (n: number) => Math.round(n * 100) / 100

/** The step a part rounds down to: 50 for parts in the thousands, 5 in the hundreds, else whole units. */
function stepOf(each: number): number {
  return each >= 1000 ? 50 : each >= 100 ? 5 : 1
}

/** Equal parts, rounded down to a tidy step; the last part takes what is left, so the parts add up to the total. */
export function splitParts(total: number, parts: number): number[] {
  if (parts < 1 || !(total > 0)) return []
  const raw = total / parts
  const each = Math.floor(raw / stepOf(raw)) * stepOf(raw)
  return Array.from({ length: parts }, (_, i) => (i === parts - 1 ? round2(total - each * (parts - 1)) : each))
}

/** What a part rounds to for `parts` parts (the amount shown under each choice). */
export function partAmount(total: number, parts: number): number {
  return splitParts(total, parts)[0] ?? 0
}

function dayInMonth(m: CalendarMonth, kind: CalendarKind, day: number): string {
  return addIsoDays(monthFirstDay(m, kind), day - 1)
}

/** One date a month, on the 5th, from the first 5th after today. */
export function partDates(today: string, parts: number, kind: CalendarKind): string[] {
  let month = monthOf(today, kind)
  if (dayInMonth(month, kind, PART_DAY) <= today) month = nextMonth(month)
  const dates: string[] = []
  for (let i = 0; i < parts; i++) {
    dates.push(dayInMonth(month, kind, PART_DAY))
    month = nextMonth(month)
  }
  return dates
}

/** Whether the server would take these dates: ascending, from today, the last within 180 days. */
export function datesInRange(today: string, dates: readonly string[]): boolean {
  if (dates.length === 0 || dates[0]! < today) return false
  return dates[dates.length - 1]! <= addIsoDays(today, MAX_PLAN_DAYS) && dates.every((d, i) => i === 0 || d > dates[i - 1]!)
}

interface PaidMonth {
  month: CalendarMonth
  amount: number
  /** The days of the month payments came in, in the school's calendar. */
  days: number[]
}

export interface Rhythm {
  /** The five months before this one, oldest first, with what came in. */
  months: PaidMonth[]
  /** About what they pay in a month they pay, to the nearest 100; null when nothing came in. */
  usual: number | null
  /** The most they paid in any one month. */
  most: number
  /** The earliest and latest day of the month they paid on, when they paid. */
  daySpan: [number, number] | null
  /** The months something came in. */
  paidMonths: number
  /** Enough months paid (3 of the 5) for "about X a month" to describe them. */
  steady: boolean
}

/** Fewer paid months than this and a month's figure says nothing of how they pay. */
const STEADY_MONTHS = 3

function dayOfMonth(iso: string, kind: CalendarKind): number {
  if (kind === 'bs') {
    const bs = bsOf(iso)
    if (bs) return bs.day
  }
  return Number(iso.slice(8, 10))
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

/** How a family has paid over the five months before this one, from its payments (day + amount). */
export function familyRhythm(payments: readonly { day: string; amount: number }[], today: string, kind: CalendarKind): Rhythm {
  const now = monthOf(today, kind)
  const months: PaidMonth[] = []
  let m = now
  for (let i = 0; i < 5; i++) {
    m = m.month === 1 ? { year: m.year - 1, month: 12 } : { year: m.year, month: m.month - 1 }
    months.unshift({ month: m, amount: 0, days: [] })
  }
  const byKey = new Map(months.map((pm) => [monthKey(pm.month), pm]))
  for (const p of payments) {
    const pm = byKey.get(monthKey(monthOf(p.day, kind)))
    if (!pm || !(p.amount > 0)) continue
    pm.amount = round2(pm.amount + p.amount)
    pm.days.push(dayOfMonth(p.day, kind))
  }
  const paid = months.filter((pm) => pm.amount > 0)
  const days = paid.flatMap((pm) => pm.days)
  return {
    months,
    usual: paid.length ? Math.round(median(paid.map((pm) => pm.amount)) / 100) * 100 : null,
    most: paid.reduce((top, pm) => Math.max(top, pm.amount), 0),
    daySpan: days.length ? [Math.min(...days), Math.max(...days)] : null,
    paidMonths: paid.length,
    steady: paid.length >= STEADY_MONTHS,
  }
}

export type Fit =
  | { kind: 'tooMuch'; each: number }
  | { kind: 'afterTerm'; lastDate: string }
  | { kind: 'fits'; each: number; beforeTerm: boolean }

/**
 * One line on the parts chosen: more than the family has paid in any month
 * (when they have paid), the last part after the next term begins, or it fits.
 */
export function planFit(parts: readonly number[], dates: readonly string[], rhythm: Rhythm, nextTermStart: string | null): Fit {
  const each = Math.max(...parts)
  if (rhythm.most > 0 && each > rhythm.most) return { kind: 'tooMuch', each }
  const lastDate = dates[dates.length - 1] ?? ''
  if (nextTermStart && lastDate >= nextTermStart) return { kind: 'afterTerm', lastDate }
  return { kind: 'fits', each: parts[0] ?? 0, beforeTerm: !!nextTermStart }
}

/** What the parts add to against what is owed: `short` is left on the account as owed now, `over` cannot be sent. */
export function partsBalance(parts: readonly number[], owed: number): { sum: number; short: number; over: number } {
  const sum = round2(parts.reduce((a, b) => a + b, 0))
  return { sum, short: Math.max(0, round2(owed - sum)), over: Math.max(0, round2(sum - owed)) }
}
