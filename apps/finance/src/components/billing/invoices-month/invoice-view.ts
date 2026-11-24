/**
 * Pure view logic for the Invoices page: which rows show for the URL state,
 * in what order, and the numbers the band and chips print. Everything is
 * computed from the year's invoices through `lib/finance`, so the band, the
 * chips and the list can never disagree.
 */
import type { Invoice } from '@edforge/types'
import {
  chipCounts,
  collectedPercent,
  daysPastDue,
  emptyMonthFigures,
  figuresByMonth,
  invoiceMonthKey,
  isLate,
  isListed,
  lateSummary,
  looksLikeTest,
  monthKey,
  sameFeeTwice,
  statusChip,
  type CalendarKind,
  type CalendarMonth,
  type InvoicesSearch,
  type MonthFigures,
  type MonthView,
} from '../../../lib/finance'

/** Grade on a list row: the server sends it with list items, though the shared type omits it. */
export function gradeOf(inv: Invoice): string | undefined {
  return (inv as Invoice & { gradeLevel?: string }).gradeLevel || undefined
}

export interface InvoiceSignals {
  sameFee: Map<string, string[]>
  test: Set<string>
}

export function invoiceSignals(invoices: readonly Invoice[]): InvoiceSignals {
  const test = new Set(
    invoices.filter((i) => looksLikeTest(i.studentName) || i.lineItems?.some((l) => looksLikeTest(l.description))).map((i) => i.id),
  )
  return { sameFee: sameFeeTwice(invoices), test }
}

export interface MonthBand {
  key: string
  month: CalendarMonth
  figures: MonthFigures
  percent: number
}

export interface InvoicesView {
  months: MonthBand[]
  year: MonthFigures & { percent: number }
  /** The picked month, or null for the whole year. */
  picked: MonthBand | null
  /** A query is typed: the rows are matches across the whole year, whatever the month. */
  searching: boolean
  late: ReturnType<typeof lateSummary>
  chips: ReturnType<typeof chipCounts>
  lateCount: number
  drafts: number
  rows: Invoice[]
}

export function buildInvoicesView(args: {
  invoices: readonly Invoice[]
  months: readonly CalendarMonth[]
  search: InvoicesSearch
  view: MonthView
  calendar: CalendarKind
  schoolToday: string
  signals: InvoiceSignals
}): InvoicesView {
  const { invoices, search, view, calendar, schoolToday, signals } = args
  const listed = invoices.filter(isListed)
  const { months: byMonth, all } = figuresByMonth(listed, view, calendar)
  const months = args.months.map((m) => {
    const key = monthKey(m)
    const figures = byMonth.get(key) ?? emptyMonthFigures()
    return { key, month: m, figures, percent: collectedPercent(figures) }
  })
  const monthPick = search.month && search.month !== 'all' ? search.month : null
  const picked = monthPick ? (months.find((m) => m.key === monthPick) ?? null) : null

  const q = search.q?.trim().toLowerCase()
  // A search looks for one invoice, so it must not depend on the month on screen.
  const inMonth = picked && !q ? listed.filter((i) => invoiceMonthKey(i, view, calendar) === picked.key) : listed
  const scoped = inMonth.filter((i) => {
    if (search.grade && gradeOf(i) !== search.grade) return false
    if (search.term && !(i.billingPeriod ?? '').toLowerCase().includes(search.term.toLowerCase())) return false
    if (q && !`${i.invoiceNumber} ${i.studentName} ${i.billingPeriod ?? ''}`.toLowerCase().includes(q)) return false
    if (search.flag === 'drafts' && i.status !== 'draft') return false
    if (search.flag === 'same_fee' && !signals.sameFee.has(i.id)) return false
    if (search.flag === 'test' && !signals.test.has(i.id)) return false
    return true
  })
  const chips = chipCounts(scoped)
  const lateCount = scoped.filter((i) => isLate(i, schoolToday)).length
  const legacy = search.status
  const rows = scoped.filter((i) => {
    if (search.late && !isLate(i, schoolToday)) return false
    if (search.chip && statusChip(i.status) !== search.chip) return false
    if (legacy && i.status !== legacy) return false
    return true
  })

  return {
    months,
    year: { ...all, percent: collectedPercent(all) },
    picked,
    searching: !!q,
    late: lateSummary(listed, schoolToday),
    chips,
    lateCount,
    drafts: listed.filter((i) => i.status === 'draft').length,
    rows: sortInvoices(rows, search.sort ?? 'late', schoolToday),
  }
}

export function sortInvoices(rows: readonly Invoice[], sort: NonNullable<InvoicesSearch['sort']>, schoolToday: string): Invoice[] {
  const copy = [...rows]
  const byNumber = (a: Invoice, b: Invoice) => a.invoiceNumber.localeCompare(b.invoiceNumber)
  if (sort === 'number') return copy.sort(byNumber)
  if (sort === 'owed') return copy.sort((a, b) => b.amountDue - a.amountDue || byNumber(a, b))
  if (sort === 'due') return copy.sort((a, b) => (a.dueDate === b.dueDate ? byNumber(a, b) : a.dueDate < b.dueDate ? -1 : 1))
  const lateness = (i: Invoice) => (isLate(i, schoolToday) ? daysPastDue(i.dueDate, schoolToday) : -Infinity)
  return copy.sort((a, b) => lateness(b) - lateness(a) || (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : byNumber(a, b)))
}

export interface StudentGroup {
  studentId: string
  studentName: string
  grade?: string
  owed: number
  invoices: Invoice[]
}

/** Rows grouped by student for "By student", keeping the sort inside each group; groups by most owed. */
export function groupByStudent(rows: readonly Invoice[]): StudentGroup[] {
  const map = new Map<string, StudentGroup>()
  for (const inv of rows) {
    const g = map.get(inv.studentId) ?? { studentId: inv.studentId, studentName: inv.studentName, grade: gradeOf(inv), owed: 0, invoices: [] }
    g.invoices.push(inv)
    // A draft is not owed until it is issued.
    if (inv.status !== 'draft') g.owed += inv.amountDue
    map.set(inv.studentId, g)
  }
  return [...map.values()].sort((a, b) => b.owed - a.owed || a.studentName.localeCompare(b.studentName))
}
