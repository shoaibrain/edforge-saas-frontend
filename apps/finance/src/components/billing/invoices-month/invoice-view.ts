/** What the bill lists work out from invoices and totals: repeats, draft ages, the months. */
import type { InvoiceTotals, InvoiceTotalsFigure } from '@edforge/finance-services'
import type { FeeStructure, Invoice } from '@edforge/types'
import { bsRange, isoDateInTimeZone } from '@edforge/date-utils'
import {
  collectedPercent,
  daysPastDue,
  looksLikeTest,
  monthKey,
  parseMonthKey,
  repeatedFees,
  type CalendarKind,
  type CalendarMonth,
} from '../../../lib/finance'
import { collapseFees } from '../generate-invoice/catalog'

/** Grade on a list row: the server sends it with list items, though the shared type omits it. */
export function gradeOf(inv: Invoice): string | undefined {
  return (inv as Invoice & { gradeLevel?: string }).gradeLevel || undefined
}

const ONCE_FREQUENCIES = new Set(['one_time', 'annual'])

/**
 * The fees billed once a year or once ever, with every copy of each in the
 * catalog (`collapseFees`), active ones only: the `onceFees` the repeat rule
 * (`repeatedFees`) reads. One helper for the phone and desktop lists, Review
 * repeats, Accounts and the overview, so a repeat is the same everywhere
 * (S3-12, W2-D3).
 */
export function onceFeeIds(structures: readonly FeeStructure[] | unknown, today: string): Set<string> {
  const active = (Array.isArray(structures) ? (structures as FeeStructure[]) : []).filter((f) => f.isActive !== false)
  return new Set(collapseFees(active, today).filter((r) => ONCE_FREQUENCIES.has(r.fee.frequency)).flatMap((r) => r.copyIds))
}

export interface InvoiceSignals {
  /** Invoice id → the other invoices of the same student carrying a fee it repeats. */
  repeats: Map<string, string[]>
  /** The extra copies Review repeats counts: every invoice in a repeat but the copy kept, each once. */
  extraCopies: Set<string>
  test: Set<string>
}

/** Repeats by the rule Review repeats, Needs you and the student account use (`repeatedFees`), per student. */
export function invoiceSignals(invoices: readonly Invoice[], onceFees: ReadonlySet<string>): InvoiceSignals {
  const test = new Set(
    invoices.filter((i) => looksLikeTest(i.studentName) || i.lineItems?.some((l) => looksLikeTest(l.description))).map((i) => i.id),
  )
  const byStudent = new Map<string, Invoice[]>()
  for (const inv of invoices) byStudent.set(inv.studentId, [...(byStudent.get(inv.studentId) ?? []), inv])
  const others = new Map<string, Set<string>>()
  const extraCopies = new Set<string>()
  for (const mine of byStudent.values()) {
    for (const r of repeatedFees(mine, onceFees)) {
      const ids = [r.keep.id, ...r.extras.map((e) => e.id)]
      for (const id of ids) others.set(id, new Set([...(others.get(id) ?? []), ...ids.filter((o) => o !== id)]))
      for (const e of r.extras) extraCopies.add(e.id)
    }
  }
  return { repeats: new Map([...others].map(([id, set]) => [id, [...set]])), extraCopies, test }
}

/** The ages Cancel old drafts offers, in days. */
export const DRAFT_AGE_CHOICES = [7, 30, 90] as const
export type DraftAgeChoice = (typeof DRAFT_AGE_CHOICES)[number]

export interface DraftAges {
  /** Days since the oldest draft was made; null when there are none. */
  oldestDays: number | null
  /** Drafts made at least that many days ago, per choice. */
  atLeast: Record<DraftAgeChoice, number>
}

/** How old the drafts are, in school-calendar days since each was made (`createdAt`, as the server ages them). */
export function draftAges(invoices: readonly Pick<Invoice, 'status' | 'createdAt'>[], schoolToday: string, timeZone: string | undefined): DraftAges {
  const days = invoices
    .filter((i) => i.status === 'draft' && !Number.isNaN(Date.parse(i.createdAt)))
    .map((i) => daysPastDue(isoDateInTimeZone(timeZone, new Date(i.createdAt)), schoolToday))
  const atLeast = (n: number) => days.filter((d) => d >= n).length
  return {
    oldestDays: days.length > 0 ? Math.max(...days) : null,
    atLeast: { 7: atLeast(7), 30: atLeast(30), 90: atLeast(90) },
  }
}

export interface BandMonths {
  months: ReadonlyArray<{ key: string; month: CalendarMonth; figures: InvoiceTotalsFigure }>
  year: InvoiceTotalsFigure
  calendar: CalendarKind
}

/**
 * The "All year" cell's billed and collected: the owed model's `paidSoFar`
 * (issued to overdue, net of credits, as the Finance overview counts it) when
 * it is there, else the totals' own year figures, which count every status.
 */
export function allYearFigures(year: InvoiceTotalsFigure, owed: { ok: true; paidSoFar: { billed: number; collected: number; rate: number | null } } | null): { billed: number; percent: number } {
  if (owed) return { billed: owed.paidSoFar.billed, percent: owed.paidSoFar.rate !== null ? Math.round(owed.paidSoFar.rate) : 0 }
  return { billed: year.billed, percent: collectedPercent(year) }
}

/**
 * The totals when they are whole: none while they load, when the read
 * failed or answered without its figures, or when `truncated` says every
 * figure is partial.
 */
export function wholeTotals(totals: InvoiceTotals | null | undefined): InvoiceTotals | null {
  if (!totals || totals.truncated !== false) return null
  if (typeof totals.count !== 'number' || !totals.open || !totals.late || !Array.isArray(totals.byStatus) || !Array.isArray(totals.byMonth)) return null
  return totals
}

/**
 * The year's twelve months in the totals' calendar, each with its `byMonth`
 * row (a month the totals leave out has no invoices). Null without totals or
 * when they are partial (`truncated`): no figure rather than a short one.
 */
export function bandMonths(totals: InvoiceTotals | null | undefined, months: (calendar: CalendarKind) => readonly CalendarMonth[]): BandMonths | null {
  if (!wholeTotals(totals) || !totals) return null
  const calendar: CalendarKind = totals.calendarSystem === 'bikram_sambat' ? 'bs' : 'ad'
  const rows = new Map(totals.byMonth.map((m) => [m.month, m]))
  const none: InvoiceTotalsFigure = { count: 0, billed: 0, collected: 0, owed: 0 }
  return {
    calendar,
    year: { count: totals.count, billed: totals.billed, collected: totals.collected, owed: totals.owed },
    months: months(calendar).map((month) => {
      const key = monthKey(month)
      const row = rows.get(key)
      return { key, month, figures: row ? { count: row.count, billed: row.billed, collected: row.collected, owed: row.owed } : none }
    }),
  }
}

/**
 * A month key ("2083-08", in the school's calendar) as inclusive AD days:
 * the totals' own `startDate`/`endDate` when they list the month, else the
 * month's days in that calendar. Null for the whole year or a bad key.
 */
export function monthRange(key: string | undefined, kind: CalendarKind, rows?: InvoiceTotals['byMonth']): { from: string; to: string } | null {
  if (!key || key === 'all') return null
  const row = Array.isArray(rows) ? rows.find((r) => r.month === key) : undefined
  if (row?.startDate && row.endDate) return { from: row.startDate, to: row.endDate }
  const m = parseMonthKey(key)
  if (!m) return null
  if (kind === 'bs') {
    const r = bsRange(m.year, m.month)
    return r ? { from: r.start, to: r.end } : null
  }
  const last = new Date(Date.UTC(m.year, m.month, 0)).getUTCDate()
  return { from: `${key}-01`, to: `${key}-${String(last).padStart(2, '0')}` }
}
