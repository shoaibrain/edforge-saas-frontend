/**
 * Invoice helpers shared by Invoices, its drafts tray and Review repeats: a
 * row's grade, the once-a-year fees, draft ages, whole totals and a month's
 * days.
 */
import type { InvoiceTotals } from '@edforge/finance-services'
import type { FeeStructure, Invoice } from '@edforge/types'
import { bsRange, isoDateInTimeZone } from '@edforge/date-utils'
import { daysPastDue, parseMonthKey, type CalendarKind } from '../../../lib/finance'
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
