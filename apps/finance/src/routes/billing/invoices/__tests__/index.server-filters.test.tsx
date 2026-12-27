/**
 * S4-08 (#872, L-19): the desktop Invoices list uses the list API's filters
 * and its headline is the year's dashboard summary.
 *
 * - Headline: owed and late come from the owed model of the summary
 *   (`outstanding`, `agingReport`), never from the rows on the page; no
 *   figure when the summary's parts disagree or while it loads.
 * - List: year, one status, grade and search go to the server; what the
 *   server cannot filter (Open, a term) narrows the loaded rows and says so;
 *   a sum over loaded rows says what it covers; Load more reads the next page.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import { state, reset, invoice, loadMore, serverList, serverTotals } from './invoices-page-harness'
import { paritySummary } from '../../../../../../../test-utils/fixtures/parity-school'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['accountant'], useIsConcessionApprover: () => true, usePermission: () => true }))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
    useInvoicesInfinite: (...a: Parameters<typeof serverList>) => serverList(...a),
    useInvoiceTotals: (...a: Parameters<typeof serverTotals>) => serverTotals(...a),
    useDashboardSummary: () => ({ data: state.summary, isLoading: state.summary === undefined }),
    useGradingPeriods: () => ({ data: [{ termId: 't1', name: 'First Term', termType: 'term', startDate: '2026-04-14', endDate: '2026-08-16' }] }),
    useFeeStructures: () => ({ data: [] }),
    useExportInvoicesCsv: () => ({ mutate: vi.fn(), isPending: false }),
    useIssueInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCancelInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useBulkIssueInvoices: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  }
})
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }, { value: '5', label: 'Grade 5' }] }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
  useFinanceSettingsReady: () => state.settingsReady,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => state.search }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

import InvoicesPage from '../index'

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <InvoicesPage />
    </QueryClientProvider>,
  )
const figure = (name: string) => document.querySelector(`[data-testid="figure-${name}"]`)?.getAttribute('data-value')
const lastFilters = () => state.listCalls.filter((f) => f.academicYear).at(-1)

beforeEach(() => {
  reset()
  state.summary = paritySummary()
  state.invoices = [
    invoice({ id: 'a', invoiceNumber: 'INV-A', studentId: 's-1', studentName: 'Aashik', status: 'issued', amountDue: 900, billingPeriod: 'First Term 2083' }),
    invoice({ id: 'b', invoiceNumber: 'INV-B', studentId: 's-1', studentName: 'Aashik', status: 'paid', amountDue: 0, amountPaid: 900 }),
    invoice({ id: 'c', invoiceNumber: 'INV-C', studentId: 's-2', studentName: 'Bina', status: 'draft', amountDue: 500 }),
  ]
})

describe('Invoices headline: the dashboard summary (S4-08)', () => {
  it('takes owed and late from the owed model of the year summary, not from the loaded rows', () => {
    renderPage()
    expect(figure('owed')).toBe('20000000')
    expect(figure('late')).toBe('3140000')
    expect(screen.getByRole('region', { name: 'invoicesMonth.band' }).textContent).not.toContain('900')
  })

  it('shows no owed figure, and says why, when the summary parts disagree', () => {
    state.summary = { ...paritySummary(), outstanding: 1 }
    renderPage()
    expect(figure('owed')).toBeUndefined()
    expect(screen.getByText('overviewPage.owedModel.mismatch')).toBeTruthy()
  })

  it('shows placeholders while the summary loads, never a sum of rows', () => {
    state.summary = undefined
    renderPage()
    expect(figure('owed')).toBeUndefined()
    expect(screen.getAllByText('invoicesMonth.counting').length).toBeGreaterThan(0)
  })

  it('counts the drafts to issue from the summary, and shows no count when the summary has none', () => {
    state.summary = { ...paritySummary(), draftTotals: { count: 4, amount: 6000 } }
    const { unmount } = renderPage()
    expect(screen.getByRole('button', { name: /invoicesMonth\.todo\.drafts/ }).textContent).toContain('4')
    unmount()
    state.summary = paritySummary()
    renderPage()
    expect(screen.queryByRole('button', { name: /invoicesMonth\.todo\.drafts/ })).toBeNull()
    expect(screen.queryByText('invoicesMonth.todo.none')).toBeNull()
  })
})

describe('Invoices list: the list API filters (S4-08)', () => {
  it('reads the year from the server, 50 at a time, with no status', () => {
    renderPage()
    expect(lastFilters()).toEqual({ academicYear: '2083' })
    expect(screen.getByText('INV-A')).toBeTruthy()
    expect(screen.getByText('invoicesMonth.footer.all {"count":3}')).toBeTruthy()
  })

  it('sends a status chip, the grade and a search to the server', () => {
    state.search = { chip: 'draft', grade: '5', q: 'bina' }
    renderPage()
    expect(lastFilters()).toEqual({ academicYear: '2083', status: 'draft', gradeLevel: '5', search: 'bina' })
  })

  it('Late reads the overdue invoices from the server; Drafts in To do reads the drafts', () => {
    state.search = { late: true }
    const { unmount } = renderPage()
    expect(lastFilters()).toMatchObject({ status: 'overdue' })
    unmount()
    state.search = { flag: 'drafts' }
    renderPage()
    expect(lastFilters()).toMatchObject({ status: 'draft' })
  })

  it('Open goes to the server as its status list; a term still narrows the loaded rows and says so', () => {
    state.search = { chip: 'open' }
    state.hasMore = true
    const { unmount } = renderPage()
    expect(lastFilters()).toEqual({ academicYear: '2083', status: ['issued', 'partially_paid', 'overdue'] })
    expect(screen.getByText('INV-A')).toBeTruthy()
    expect(screen.queryByText('INV-B')).toBeNull()
    expect(screen.getByText('invoicesMonth.footer.loaded {"count":1}')).toBeTruthy()
    unmount()
    state.search = { term: 'First Term' }
    renderPage()
    expect(screen.getByText('invoicesMonth.phone.filteredLoaded {"loaded":3}')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /invoicesMonth\.phone\.loadMore/ }))
    expect(loadMore).toHaveBeenCalled()
  })

  it('never says nothing matches while there are pages left to read', () => {
    state.invoices = []
    state.hasMore = true
    renderPage()
    expect(screen.getByText(/invoicesMonth\.empty\.soFar/)).toBeTruthy()
    expect(screen.queryByText(/invoicesMonth\.empty\.(month|filters)/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: /invoicesMonth\.phone\.loadMore/ }))
    expect(loadMore).toHaveBeenCalled()
  })

  it('says how many are loaded while more are left', () => {
    state.hasMore = true
    renderPage()
    expect(screen.getByText('invoicesMonth.footer.loaded {"count":3}')).toBeTruthy()
  })

  it("a student's sum says it covers the loaded invoices while more are left", () => {
    state.search = { group: 'student' }
    state.hasMore = true
    const { unmount } = renderPage()
    expect(screen.getAllByText(/invoicesMonth\.table\.groupSumLoaded .*"loaded":3/).length).toBe(2)
    unmount()
    state.hasMore = false
    renderPage()
    expect(screen.queryByText(/groupSumLoaded/)).toBeNull()
    expect(screen.getAllByText(/invoicesMonth\.table\.groupSum /).length).toBe(2)
  })

  it('a search that finds nothing this year looks in every year', () => {
    state.search = { q: 'zz-old' }
    state.elsewhere = [invoice({ id: 'old', invoiceNumber: 'INV-ZZ-OLD', academicYear: '2082', studentName: 'zz-old' })]
    renderPage()
    expect(state.listCalls.some((f) => !f.academicYear && f.search === 'zz-old')).toBe(true)
    expect(screen.getByText('INV-ZZ-OLD')).toBeTruthy()
  })
})

describe('Invoices on the list board (S8-04)', () => {
  it('says the share collected to one decimal, never 23.371647509578544% (#976 QA P2)', () => {
    // 6,100 of 26,100 invoiced collected: 23.37…% before rounding.
    state.summary = { ...paritySummary(), totalInvoiced: 26100, totalCollected: 6100 }
    renderPage()
    const caption = screen.getByText(/invoicesMonth\.owed\.caption/).textContent!
    expect(caption).toContain('"percent":"23.4"}')
  })

  it('To fix holds the drafts to issue; pressing it filters, pressing again takes it off', () => {
    state.summary = { ...paritySummary(), draftTotals: { count: 4, amount: 6000 } }
    const { unmount } = renderPage()
    expect(screen.getByRole('group', { name: 'To fix' }).textContent).toContain('4')
    unmount()
    state.search = { flag: 'drafts' }
    renderPage()
    expect(screen.getByRole('button', { name: /invoicesMonth\.todo\.drafts/ }).getAttribute('aria-pressed')).toBe('true')
  })

  it("the columns are the ListSpec's: Paid drops on a tablet and beside Quick look; the sorted column shows the arrow", () => {
    state.summary = paritySummary()
    state.invoices = [invoice({ id: 'a', invoiceNumber: 'INV-A' })]
    const { unmount } = renderPage()
    const heads = () => screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(heads()).toEqual(['', 'invoicesMonth.table.invoice', 'invoicesMonth.table.student', 'invoicesMonth.table.paid', 'invoicesMonth.table.owed', 'invoicesMonth.table.due', 'invoicesMonth.table.status'])
    expect(screen.getByRole('columnheader', { name: 'invoicesMonth.table.paid' }).className).toContain('md:max-lg:hidden')
    expect(screen.getByRole('columnheader', { name: 'invoicesMonth.table.due' }).getAttribute('aria-sort')).toBe('ascending')
    unmount()
    state.search = { sel: 'a', sort: 'owed' }
    renderPage()
    expect(heads()).not.toContain('invoicesMonth.table.paid')
    expect(screen.getByRole('columnheader', { name: 'invoicesMonth.table.owed' }).getAttribute('aria-sort')).toBe('descending')
  })
})

describe('sorting', () => {
  it('claims no order while invoices are still to load, even from a sorted link', () => {
    state.invoices = [invoice({ id: 'a' })]
    state.search = { sort: 'owed' }
    state.hasMore = true
    renderPage()
    expect(screen.queryByText('invoicesMonth.toolbar.sort')).toBeNull()
    expect(document.querySelector('th[aria-sort]')).toBeNull()
  })

  it('offers the sort once every invoice is loaded', () => {
    state.invoices = [invoice({ id: 'a' })]
    state.search = { sort: 'owed' }
    renderPage()
    expect(screen.getByRole('columnheader', { name: 'invoicesMonth.table.owed' }).getAttribute('aria-sort')).toBe('descending')
  })
})
