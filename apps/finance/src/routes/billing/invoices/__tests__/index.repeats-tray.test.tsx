/**
 * Invoices route → repeats: the To do chip and the tray count extra copies by
 * the rule Review repeats uses (a once-a-year fee billed again, any fee twice
 * in one period), the list shows those copies, and the tray opens Review
 * repeats for the year on screen; it is absent on every other view.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import { state, reset, invoice, serverList, serverTotals } from './invoices-page-harness'

const h = vi.hoisted(() => ({ fees: [] as unknown[] }))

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
    useFeeStructures: () => ({ data: h.fees }),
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
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', timeFormat: '12h', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, numberFormat: 'south_asian', locale: 'ne-NP', weekStartsOn: 'sunday' }),
  useFinanceSettingsReady: () => state.settingsReady,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  useSearch: () => state.search,
  Link: ({ children, to, search }: { children: ReactNode; to: string; search?: Record<string, unknown> }) => <a href={to} data-search={JSON.stringify(search ?? {})}>{children}</a>,
}))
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
const line = { id: 'l', feeStructureId: 'tui', description: 'Tuition', amount: 900, quantity: 1, discount: 0, taxRate: 0, taxAmount: 0, total: 900 }
const tray = () => screen.queryByRole('heading', { name: 'invoicesMonth.repeatsTray.title {"count":1}' })

beforeEach(() => {
  reset()
  h.fees = []
  state.invoices = [invoice({ id: 'i1', lineItems: [line] }), invoice({ id: 'i2', invoiceNumber: 'INV-420-2611-0002', lineItems: [line] }), invoice({ id: 'i3', studentId: 's-2' })]
})

describe('Invoices repeats tray', () => {
  it('shows on the same-fee view with the extra-copy count, and opens Review repeats for the year', () => {
    state.search = { flag: 'same_fee' }
    renderPage()
    expect(tray()).toBeTruthy()
    // The band counts only server totals (S4-08): extra copies are counted on Review repeats, not from loaded rows.
    expect(screen.queryByText(/invoicesMonth\.todo\.sameFee/)).toBeNull()
    expect(screen.getByText('INV-420-2611-0002')).toBeTruthy()
    expect(screen.queryByText('INV-420-2611-0001')).toBeNull()
    const link = screen.getByRole('link', { name: 'invoicesMonth.repeatsTray.open' })
    expect(link).toHaveAttribute('href', '/invoices/repeats')
    expect(JSON.parse(link.getAttribute('data-search') ?? '{}')).toEqual({ year: 'y-2083' })
  })

  it('counts a once-a-year fee billed again in another period, as Review repeats does', () => {
    const adm = { ...line, feeStructureId: 'adm', description: 'Admission' }
    state.invoices = [
      invoice({ id: 'a1', billingPeriod: 'Baishakh 2083', issuedDate: '2026-04-20', lineItems: [adm] }),
      invoice({ id: 'a2', invoiceNumber: 'INV-420-2611-0002', lineItems: [adm] }),
    ]
    h.fees = [{ id: 'adm', name: 'Admission', frequency: 'one_time', isActive: true, feeType: 'admission', amount: 900, academicYearId: 'y-2083' }]
    state.search = { flag: 'same_fee' }
    renderPage()
    expect(tray()).toBeTruthy()
  })

  it('is not on the other views', () => {
    state.search = { flag: 'drafts' }
    renderPage()
    expect(tray()).toBeNull()
  })
})
