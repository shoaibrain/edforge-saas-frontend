/**
 * `?agreementChainId=` (from an agreement page) lists only the invoices that
 * agreement priced, filtered on the server, with a notice that names the
 * agreement and a way back to all invoices.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import { state, reset, invoice, navigate, serverList, serverTotals } from './invoices-page-harness'

vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePermission: () => true, usePersonas: () => ['accountant'] }))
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
  }
})
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }] }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', timeFormat: '12h', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, numberFormat: 'south_asian', locale: 'ne-NP', weekStartsOn: 'sunday' }),
  useFinanceSettingsReady: () => state.settingsReady,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => navigate, useSearch: () => state.search }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

import InvoicesPage from '../index'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <InvoicesPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => reset())

describe('Invoices page agreement filter', () => {
  it('lists the invoices the agreement priced, from the server filter, and names it', () => {
    state.search = { agreementChainId: 'chain-1', agreementTitle: 'Ansel 2083' }
    state.agreementItems = [invoice({ id: 'a1', invoiceNumber: 'INV-AG-1', studentName: 'Andy Ansel' })]
    state.invoices = [invoice({ id: 'other', invoiceNumber: 'INV-OTHER', dueDate: '2026-11-18' })]
    renderPage()
    expect(state.agreementFilters).toEqual({ agreementChainId: 'chain-1' })
    expect(screen.getByText(/invoicesMonth.agreement.only/).textContent).toContain('Ansel 2083')
    expect(screen.queryByText('INV-OTHER')).toBeNull()
  })

  it('falls back to the chain id when no title is given', () => {
    state.search = { agreementChainId: 'chain-1' }
    renderPage()
    expect(screen.getByText(/invoicesMonth.agreement.only/).textContent).toContain('chain-1')
  })

  it('clearing drops the filter from the URL', () => {
    state.search = { agreementChainId: 'chain-1', agreementTitle: 'Ansel 2083' }
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'invoicesMonth.agreement.clear' }))
    const call = navigate.mock.calls.at(-1)?.[0] as { search: (prev: Record<string, unknown>) => Record<string, unknown> }
    expect(call.search({ agreementChainId: 'chain-1', agreementTitle: 'x', month: '2083-08' })).toEqual({ agreementChainId: undefined, agreementTitle: undefined, month: '2083-08' })
  })

  it('sends no agreement filter and shows no notice without the param', () => {
    state.invoices = [invoice({ invoiceNumber: 'INV-MANGSIR' })]
    renderPage()
    expect(state.agreementFilters).toBeUndefined()
    expect(screen.queryByText(/invoicesMonth.agreement.only/)).toBeNull()
    expect(screen.getByText('INV-MANGSIR')).toBeTruthy()
  })
})
