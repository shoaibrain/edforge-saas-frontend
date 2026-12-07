/**
 * One definition for every invoice number on Invoices: what is due in a
 * month, what was collected on it, what is late, and the status chips.
 *
 * "Late" is computed here from the status, the due date and the school's own
 * today; the server's `isOverdue` flag is never read, because it also flags
 * drafts and compares against the UTC date.
 */
import { localDigits } from '@edforge/date-utils'
import { monthKey, monthOf, type CalendarKind } from './calendar'

export type InvoiceStatus = 'draft' | 'issued' | 'partially_paid' | 'paid' | 'overdue' | 'cancelled' | 'written_off'

export interface InvoiceFigures {
  id: string
  status: InvoiceStatus
  grandTotal: number
  amountPaid: number
  amountDue: number
  amountCredited?: number
  dueDate: string
  issuedDate?: string | null
}

export type StatusChip = 'draft' | 'open' | 'paid' | 'written_off'

/** Open = issued and not settled: issued, partially paid or overdue. */
const OPEN: ReadonlySet<InvoiceStatus> = new Set(['issued', 'partially_paid', 'overdue'])

/** The chip an invoice counts under; cancelled invoices count under none. */
export function statusChip(status: InvoiceStatus): StatusChip | null {
  if (status === 'draft') return 'draft'
  if (OPEN.has(status)) return 'open'
  if (status === 'paid') return 'paid'
  if (status === 'written_off') return 'written_off'
  return null
}

/** Shown on the list: everything but cancelled. */
export function isListed(inv: Pick<InvoiceFigures, 'status'>): boolean {
  return inv.status !== 'cancelled'
}

/** Drafts and issued invoices with nothing paid can be cancelled from a list; anything with money on it goes to the invoice page. */
export function canCancelFromList(inv: { status: string; amountPaid?: number | null }): boolean {
  return (inv.status === 'draft' || inv.status === 'issued' || inv.status === 'overdue') && (inv.amountPaid ?? 0) === 0
}

/** Billed to a family: issued, whether or not it has been paid since. */
export function isBilled(inv: Pick<InvoiceFigures, 'status'>): boolean {
  return OPEN.has(inv.status) || inv.status === 'paid'
}

/** Whole days from the due date to the school's today; negative while it is still to come. */
export function daysPastDue(dueDate: string, schoolToday: string): number {
  const ms = Date.parse(`${schoolToday.slice(0, 10)}T00:00:00Z`) - Date.parse(`${dueDate.slice(0, 10)}T00:00:00Z`)
  return Math.round(ms / 86_400_000)
}

/** Open, past its due date on the school's calendar, and money still owed. */
export function isLate(inv: Pick<InvoiceFigures, 'status' | 'dueDate' | 'amountDue'>, schoolToday: string): boolean {
  return OPEN.has(inv.status) && inv.amountDue > 0 && daysPastDue(inv.dueDate, schoolToday) > 0
}

export type AgeBucket = '1-30' | '31-60' | '61-90' | '90+'

export function ageBucket(days: number): AgeBucket {
  if (days <= 30) return '1-30'
  if (days <= 60) return '31-60'
  if (days <= 90) return '61-90'
  return '90+'
}

export interface LateSummary {
  count: number
  owed: number
  byAge: Record<AgeBucket, number>
}

export function lateSummary(invoices: readonly InvoiceFigures[], schoolToday: string): LateSummary {
  const byAge: Record<AgeBucket, number> = { '1-30': 0, '31-60': 0, '61-90': 0, '90+': 0 }
  let count = 0
  let owed = 0
  for (const inv of invoices) {
    if (!isLate(inv, schoolToday)) continue
    count += 1
    owed += inv.amountDue
    byAge[ageBucket(daysPastDue(inv.dueDate, schoolToday))] += inv.amountDue
  }
  return { count, owed, byAge }
}

export type MonthView = 'due' | 'issued'

/** The month key an invoice belongs to in a view, or null when it has no date for it. */
export function invoiceMonthKey(inv: Pick<InvoiceFigures, 'dueDate' | 'issuedDate'>, view: MonthView, kind: CalendarKind): string | null {
  const date = view === 'due' ? inv.dueDate : inv.issuedDate
  return date ? monthKey(monthOf(date, kind)) : null
}

export interface MonthFigures {
  /** Sum of grandTotal over billed invoices. */
  billed: number
  collected: number
  credited: number
  owed: number
  billedCount: number
  draftCount: number
  draftTotal: number
}

const EMPTY: MonthFigures = { billed: 0, collected: 0, credited: 0, owed: 0, billedCount: 0, draftCount: 0, draftTotal: 0 }

export function emptyMonthFigures(): MonthFigures {
  return { ...EMPTY }
}

function addTo(f: MonthFigures, inv: InvoiceFigures): void {
  if (inv.status === 'draft') {
    f.draftCount += 1
    f.draftTotal += inv.grandTotal
    return
  }
  if (!isBilled(inv)) return
  f.billedCount += 1
  f.billed += inv.grandTotal
  f.collected += inv.amountPaid
  f.credited += inv.amountCredited ?? 0
  f.owed += inv.amountDue
}

/** Figures per month key, plus the whole year under `all`. */
export function figuresByMonth(invoices: readonly InvoiceFigures[], view: MonthView, kind: CalendarKind): { months: Map<string, MonthFigures>; all: MonthFigures } {
  const months = new Map<string, MonthFigures>()
  const all = emptyMonthFigures()
  for (const inv of invoices) {
    const key = invoiceMonthKey(inv, view, kind)
    addTo(all, inv)
    if (!key) continue
    let f = months.get(key)
    if (!f) {
      f = emptyMonthFigures()
      months.set(key, f)
    }
    addTo(f, inv)
  }
  return { months, all }
}

/** A share (0–100) for a caption: one decimal, in the UI language's digits ("2.7", "२.७"). */
export function percentLabel(rate: number, language?: string | null): string {
  return localDigits((Math.round(rate * 10) / 10).toFixed(1), language)
}

/** Share collected, 0–100, rounded; 0 when nothing was billed. */
export function collectedPercent(f: Pick<MonthFigures, 'billed' | 'collected'>): number {
  return f.billed > 0 ? Math.round((f.collected / f.billed) * 100) : 0
}

export function chipCounts(invoices: readonly Pick<InvoiceFigures, 'status'>[]): Record<StatusChip | 'all', number> {
  const counts: Record<StatusChip | 'all', number> = { all: 0, draft: 0, open: 0, paid: 0, written_off: 0 }
  for (const inv of invoices) {
    const chip = statusChip(inv.status)
    if (!chip) continue
    counts[chip] += 1
    counts.all += 1
  }
  return counts
}
