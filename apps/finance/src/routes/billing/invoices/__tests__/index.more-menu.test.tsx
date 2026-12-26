/**
 * Invoices head ⋯ menu (S2-15): Credit notes and Fees billed twice left the
 * Finance sidebar, so they open from here; Fees billed twice carries the year
 * on screen to Review repeats.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { ReactNode } from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import { state, reset, invoice, navigate, serverList, serverTotals } from './invoices-page-harness'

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
  useNavigate: () => navigate,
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

beforeEach(() => {
  reset()
  h.fees = []
  state.invoices = [invoice({ id: 'i1' })]
})

describe('Invoices head menu', () => {
  it('opens Credit notes', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'invoicesMonth.actions.more' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'invoicesMonth.actions.creditNotes' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/credit-notes' })
  })

  it('opens Fees billed twice for the year on screen', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'invoicesMonth.actions.more' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'invoicesMonth.actions.billedTwice' }))
    expect(navigate).toHaveBeenCalledWith({ to: '/invoices/repeats', search: { year: 'y-2083' } })
  })
})
