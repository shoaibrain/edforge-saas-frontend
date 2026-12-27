/**
 * Invoices route → drafts tray: the tray shows while the list shows drafts
 * (the To do flag, the Drafts chip, or the `status=draft` link Bill students
 * sends), counts with the year's summary, and is absent otherwise. The To do
 * flag counts the whole year, so its list shows the whole year whatever
 * month the page would open on. The year is asked for by its name and shown
 * by its short label.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import { state, reset, invoice, serverList, serverTotals } from './invoices-page-harness'

const h = vi.hoisted(() => ({ summaryArgs: [] as unknown[] }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['accountant'], useIsConcessionApprover: () => true, usePermission: () => true }))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083-academic-year', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
    useInvoicesInfinite: (...a: Parameters<typeof serverList>) => serverList(...a),
    useInvoiceTotals: (...a: Parameters<typeof serverTotals>) => serverTotals(...a),
    useGradingPeriods: () => ({ data: [] }),
    useFeeStructures: () => ({ data: [] }),
    useExportInvoicesCsv: () => ({ mutate: vi.fn(), isPending: false }),
    useIssueInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCancelInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useBulkIssueInvoices: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useBulkCancelDrafts: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
    useDashboardSummary: (...args: unknown[]) => {
      h.summaryArgs = args
      return { data: { draftTotals: { count: 4, amount: 3600 }, truncated: false }, isError: false }
    },
  }
})
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }] }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', timeFormat: '12h', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, numberFormat: 'south_asian', locale: 'ne-NP', weekStartsOn: 'sunday' }),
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
const tray = () => screen.queryByRole('heading', { name: 'draftsTray.count {"count":4,"year":"2083"}' })

beforeEach(() => {
  reset()
  h.summaryArgs = []
  state.invoices = [invoice({ id: 'd1', status: 'draft', createdAt: '2026-10-01T04:00:00.000Z' }), invoice({ id: 'i1' })]
})

describe('Invoices drafts tray', () => {
  it.each([{ flag: 'drafts' }, { chip: 'draft' }, { status: 'draft' }])('shows on the drafts view %o, counted from the year summary', (search) => {
    state.search = search
    renderPage()
    expect(tray()).toBeTruthy()
    expect(h.summaryArgs).toEqual(['school-1', { academicYear: '2083-academic-year' }, { enabled: true }])
    expect(screen.getByRole('button', { name: 'draftsTray.cancelOld' })).toBeTruthy()
  })

  it('the drafts flag lists every draft of the year, not only this month, and says so', () => {
    state.search = { flag: 'drafts' }
    state.invoices = [
      invoice({ id: 'd-mangsir', invoiceNumber: 'INV-D-MANGSIR', status: 'draft', dueDate: '2026-11-25' }),
      invoice({ id: 'd-poush', invoiceNumber: 'INV-D-POUSH', status: 'draft', dueDate: '2027-01-02' }),
      invoice({ id: 'i-mangsir', invoiceNumber: 'INV-I-MANGSIR' }),
    ]
    renderPage()
    expect(screen.getByText('INV-D-MANGSIR')).toBeTruthy()
    expect(screen.getByText('INV-D-POUSH')).toBeTruthy()
    expect(screen.queryByText('INV-I-MANGSIR')).toBeNull()
    expect(screen.getByText('invoicesMonth.showing.flag.drafts')).toBeTruthy()
    expect(screen.queryByText('invoicesMonth.empty.filters')).toBeNull()
  })

  it('is not on the other views', () => {
    state.search = { chip: 'open' }
    renderPage()
    expect(tray()).toBeNull()
  })

  it("is not on an agreement's invoices", () => {
    state.search = { status: 'draft', agreementChainId: 'chain-1' }
    renderPage()
    expect(tray()).toBeNull()
  })
})
