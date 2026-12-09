/**
 * Shared mocks for the Invoices page tests: a school on the BS calendar, one
 * year, a few invoices. `serverList` stands in for the list API (S4-08): it
 * applies the filters the server applies (year, one status, grade, search,
 * agreement) and records each call.
 */
import { vi } from 'vitest'
import type { Invoice, InvoiceFilterDto } from '@edforge/types'
import type { InvoiceTotals, InvoiceTotalsParams } from '@edforge/finance-services'

export const navigate = vi.fn()
export const state = {
  search: {} as Record<string, unknown>,
  settingsReady: true,
  invoices: [] as Partial<Invoice>[],
  agreementItems: [] as Partial<Invoice>[],
  agreementFilters: undefined as unknown,
  yearError: false,
  /** The list API has more pages after the loaded ones. */
  hasMore: false,
  /** Every invoice in other years, for a search that finds nothing this year. */
  elsewhere: [] as Partial<Invoice>[],
  /** The year's dashboard summary; undefined while it loads. */
  summary: undefined as unknown,
  listCalls: [] as InvoiceFilterDto[],
  /** The server's invoice totals; undefined while they load. */
  totals: undefined as InvoiceTotals | undefined,
  /** The picked month's totals (a call with date bounds); undefined while they load. */
  monthTotals: undefined as InvoiceTotals | undefined,
  totalsCalls: [] as InvoiceTotalsParams[],
}

/** The totals API as `useInvoiceTotals` serves it. */
export function serverTotals(_schoolId: string, params: InvoiceTotalsParams, options: { enabled?: boolean } = {}) {
  if (options.enabled === false) return { data: undefined, isLoading: false }
  state.totalsCalls.push(params)
  const data = params.dueFrom || params.issuedFrom ? state.monthTotals : state.totals
  return { data, isLoading: data === undefined }
}

/** Whole totals for the year: 2083 on the AD calendar here, so months are AD months. */
export function totals(o: Partial<InvoiceTotals> = {}): InvoiceTotals {
  const fig = (count: number, billed: number, collected: number, owed: number) => ({ count, billed, collected, owed })
  return {
    schoolId: 'school-1',
    asOf: '2026-11-20',
    calendarSystem: 'gregorian',
    monthBy: 'due',
    ...fig(240, 2400000, 1200000, 900000),
    byStatus: [
      { status: 'draft', ...fig(12, 120000, 0, 0) },
      { status: 'issued', ...fig(80, 800000, 0, 600000) },
      { status: 'partially_paid', ...fig(20, 200000, 100000, 100000) },
      { status: 'overdue', ...fig(18, 180000, 0, 200000) },
      { status: 'paid', ...fig(100, 1000000, 1000000, 0) },
      { status: 'cancelled', ...fig(6, 60000, 0, 0) },
      { status: 'written_off', ...fig(4, 40000, 0, 0) },
    ],
    open: fig(118, 1180000, 100000, 900000),
    late: fig(31, 310000, 0, 310000),
    byMonth: [
      { month: '2026-10', startDate: '2026-10-01', endDate: '2026-10-31', ...fig(100, 1000000, 800000, 200000) },
      { month: '2026-11', startDate: '2026-11-01', endDate: '2026-11-30', ...fig(140, 1400000, 400000, 700000) },
    ],
    byPeriod: [],
    truncated: false,
    ...o,
  }
}

export const loadMore = vi.fn()

/** The list API as `useInvoicesInfinite` serves it. */
export function serverList(_schoolId: string, filters: InvoiceFilterDto = {}, options: { enabled?: boolean } = {}) {
  const base = { isLoading: false, hasMore: false, loadMore, error: null as Error | null, refetch: vi.fn(), isFetchingNextPage: false }
  if (options.enabled === false) return { ...base, items: [] as Partial<Invoice>[] }
  state.listCalls.push(filters)
  if (filters.agreementChainId) {
    state.agreementFilters = filters
    return { ...base, items: state.agreementItems }
  }
  const q = filters.search?.toLowerCase()
  const matches = (i: Partial<Invoice>) => !q || `${i.invoiceNumber} ${i.studentName}`.toLowerCase().includes(q)
  if (!filters.academicYear) return { ...base, items: state.elsewhere.filter(matches) }
  if (state.yearError) return { ...base, items: [], error: new Error('failed') }
  const items = state.invoices.filter(
    (i) =>
      (!filters.status || (Array.isArray(filters.status) ? filters.status.includes(i.status as never) : i.status === filters.status)) &&
      (!filters.gradeLevel || (i as { gradeLevel?: string }).gradeLevel === filters.gradeLevel) &&
      matches(i),
  )
  return { ...base, items, hasMore: state.hasMore }
}

export function invoice(o: Partial<Invoice>): Partial<Invoice> {
  return {
    id: o.id ?? 'inv-1',
    invoiceNumber: 'INV-420-2611-0001',
    studentId: 's-1',
    studentName: 'Aashik Chaudhary',
    billingPeriod: 'Mangsir 2083',
    status: 'issued',
    grandTotal: 900,
    amountPaid: 0,
    amountDue: 900,
    dueDate: '2026-11-18',
    issuedDate: '2026-11-01',
    lineItems: [],
    ...o,
  }
}

export function reset() {
  navigate.mockReset()
  state.search = {}
  state.settingsReady = true
  state.invoices = []
  state.agreementItems = []
  state.agreementFilters = undefined
  state.yearError = false
  state.hasMore = false
  state.elsewhere = []
  state.summary = undefined
  state.listCalls = []
  state.totals = undefined
  state.monthTotals = undefined
  state.totalsCalls = []
  loadMore.mockReset()
}
