/**
 * Shared mocks for the Invoices page tests: a school on the BS calendar, one
 * year, a few invoices. `serverList` stands in for the list API (S4-08): it
 * applies the filters the server applies (year, one status, grade, search,
 * agreement) and records each call.
 */
import { vi } from 'vitest'
import type { Invoice, InvoiceFilterDto } from '@edforge/types'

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
      (!filters.status || i.status === filters.status) &&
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
  loadMore.mockReset()
}
