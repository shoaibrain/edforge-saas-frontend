/**
 * Money must never paint in the fallback currency: while the finance
 * settings are unresolved the band and list show placeholders, and once
 * ready they format in the tenant currency with no decimals unless there
 * are paisa (the 2026-07-09 USD-flash bug).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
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

beforeEach(() => {
  reset()
  state.invoices = [invoice({ grandTotal: 150000, amountDue: 150000 })]
})

describe('Invoices page money gating', () => {
  it('shows placeholders, never an amount, while settings are unresolved', () => {
    state.settingsReady = false
    const { container } = renderPage()
    expect(container.textContent).not.toMatch(/\$|USD/)
    expect(container.textContent).not.toContain('1,50,000')
    expect(screen.getAllByText('—').length).toBeGreaterThan(0)
  })

  it('formats in the tenant currency, whole rupees, once ready', () => {
    const { container } = renderPage()
    expect(container.textContent).toContain('NPR 1,50,000')
    expect(container.textContent).not.toContain('1,50,000.00')
    expect(container.textContent).not.toMatch(/\$/)
  })

  it('shows an error with Retry instead of short totals when the year fails to load', () => {
    state.yearError = true
    renderPage()
    expect(screen.getByRole('alert').textContent).toContain('invoicesMonth.error.title')
    expect(screen.getByRole('button', { name: 'invoicesMonth.error.retry' })).toBeTruthy()
  })
})
