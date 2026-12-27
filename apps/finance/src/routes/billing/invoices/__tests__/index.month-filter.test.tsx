/**
 * S8-04 (#909): a picked month filters the Invoices list and the chip counts
 * by due date (Due) or issue date (Issued), as inclusive AD days. The strip
 * keeps the whole year's months. A search looks across the year.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import { state, reset, invoice, serverList, serverTotals, totals } from './invoices-page-harness'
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
    useGradingPeriods: () => ({ data: [] }),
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
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }] }) }))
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
const lastList = () => state.listCalls.filter((f) => f.academicYear).at(-1)
const chip = (name: RegExp) => screen.getByRole('button', { name })

beforeEach(() => {
  reset()
  state.summary = paritySummary()
  state.totals = totals()
  state.invoices = [invoice({ id: 'a', invoiceNumber: 'INV-A', status: 'issued' })]
})

describe('Invoices month filter (S8-04)', () => {
  it("filters the list by the picked month's due days and counts the chips for that month", () => {
    state.search = { month: '2026-11' }
    state.monthTotals = totals({ count: 9, byStatus: [{ status: 'paid', count: 5, billed: 0, collected: 0, owed: 0 }], open: { count: 4, billed: 0, collected: 0, owed: 0 }, late: { count: 2, billed: 0, collected: 0, owed: 0 } })
    renderPage()
    expect(lastList()).toEqual({ academicYear: '2083', dueFrom: '2026-11-01', dueTo: '2026-11-30' })
    // The year's totals for the strip, the month's for the chips.
    expect(state.totalsCalls).toContainEqual({ academicYear: '2083', monthBy: 'due' })
    expect(state.totalsCalls).toContainEqual({ academicYear: '2083', monthBy: 'due', dueFrom: '2026-11-01', dueTo: '2026-11-30' })
    expect(chip(/^invoicesMonth\.chips\.all/).textContent).toContain('9')
    expect(chip(/^invoicesMonth\.chips\.open/).textContent).toContain('4')
    expect(chip(/^invoicesMonth\.chips\.late/).textContent).toContain('2')
    expect(screen.getByText('invoicesMonth.showing.due {"month":"November 2026"}')).toBeTruthy()
    // The strip still shows the whole year.
    expect(screen.getAllByRole('radio').length).toBe(13)
  })

  it('filters by issue days on the Issued tab, and works out the days of a month the totals do not list', () => {
    state.search = { month: '2027-02', by: 'issued' }
    renderPage()
    expect(lastList()).toEqual({ academicYear: '2083', issuedFrom: '2027-02-01', issuedTo: '2027-02-28' })
    expect(screen.getByText('invoicesMonth.showing.issued {"month":"February 2027"}')).toBeTruthy()
  })

  it("shows no chip counts while the month's totals load", () => {
    state.search = { month: '2026-11' }
    renderPage()
    expect(chip(/^invoicesMonth\.chips\.all/).textContent).toBe('invoicesMonth.chips.all')
  })

  it('a search looks across the year, whatever the month', () => {
    state.search = { month: '2026-11', q: 'aashik' }
    renderPage()
    expect(lastList()).toEqual({ academicYear: '2083', search: 'aashik' })
    expect(state.totalsCalls.some((c) => c.dueFrom)).toBe(false)
  })

  it('the whole year sends no days', () => {
    renderPage()
    expect(lastList()).toEqual({ academicYear: '2083' })
    expect(state.totalsCalls).toEqual([{ academicYear: '2083', monthBy: 'due' }])
  })
})
