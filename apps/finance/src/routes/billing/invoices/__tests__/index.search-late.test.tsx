/**
 * HQ QA P2: typing a search on Invoices keeps the Late chip on. The list API
 * takes `status=overdue` with `search`, so the late invoices that match are
 * what shows; a status chip still gives way to the search.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import { state, reset, invoice, navigate, serverList, serverTotals } from './invoices-page-harness'

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['accountant'], useIsConcessionApprover: () => true, usePermission: () => true }))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
    useInvoicesInfinite: (...a: Parameters<typeof serverList>) => serverList(...a),
    useInvoiceTotals: (...a: Parameters<typeof serverTotals>) => serverTotals(...a),
    useDashboardSummary: () => ({ data: state.summary, isLoading: false }),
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
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => state.search }))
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

/** The URL the last navigate call writes, from the URL before it. */
const nextSearch = (prev: Record<string, unknown>) => {
  const arg = navigate.mock.calls.at(-1)?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }
  return arg.search(prev)
}

beforeEach(() => {
  reset()
  state.invoices = [invoice({ id: 'a', invoiceNumber: 'INV-A', studentName: 'Aashik', status: 'overdue' })]
})

describe('Invoices search and the Late chip (HQ QA P2)', () => {
  it('keeps Late on when a search is typed, and drops a status chip', async () => {
    state.search = { late: true, chip: 'paid' }
    renderPage()
    fireEvent.change(screen.getByPlaceholderText('invoicesMonth.toolbar.search'), { target: { value: 'aashik' } })
    await waitFor(() => expect(navigate).toHaveBeenCalled())
    const next = nextSearch({ late: true, chip: 'paid' })
    expect(next).toMatchObject({ q: 'aashik', late: true })
    expect(next.chip).toBeUndefined()
  })

  it('sends Late and the search to the list API together', () => {
    state.search = { late: true, q: 'aashik' }
    renderPage()
    expect(state.listCalls.filter((f) => f.academicYear).at(-1)).toEqual({ academicYear: '2083', status: 'overdue', search: 'aashik' })
    expect(screen.getByRole('button', { name: /^invoicesMonth\.chips\.late/ }).getAttribute('aria-pressed')).toBe('true')
  })
})
