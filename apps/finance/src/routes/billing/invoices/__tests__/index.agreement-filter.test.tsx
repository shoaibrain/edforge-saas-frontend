/**
 * FIN-AG loose ends: `?agreementChainId=` filters the invoice list on the
 * server and shows a removable chip naming the agreement.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

const h = vi.hoisted(() => ({
  search: {} as Record<string, unknown>,
  filters: [] as unknown[],
  navigate: vi.fn(),
}))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useInvoicesInfinite: (_schoolId: string, filters: unknown) => {
      h.filters.push(filters)
      return {
      items: Array.from({ length: 20 }, (_, i) => ({
        id: `inv-${i}`,
        invoiceNumber: `INV-${i}`,
        studentId: 's1',
        studentName: 'Student',
        grandTotal: 1000,
        amountPaid: 0,
        amountDue: 1000,
        dueDate: '2026-06-01',
        status: 'issued',
      })),
      isLoading: false,
      hasMore: true,
      loadMore: vi.fn(),
      isFetchingNextPage: false,
      totalLoaded: 20,
      error: null,
      refetch: vi.fn(),
      }
    },
    useDashboardSummary: () => ({
      data: {
        totalInvoiced: 10000,
        totalCollected: 5000,
        outstanding: 5000,
        overdue: 0,
        collectionRate: 50,
        invoicesByStatus: {},
        paymentsByGateway: {},
        byFeeType: [],
        agingReport: [],
      },
      isLoading: false,
    }),
    useIssueInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCancelInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useBulkIssueInvoices: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false }),
    useFeeStructures: () => ({ data: [] }),
    useAcademicYears: () => ({ data: [] }),
  }
})

vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) =>
    sel({ activeSchoolId: 'school-1' }),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({
    currency: 'NPR',
    calendarSystem: 'gregorian',
    enableDualDateDisplay: false,
  }),
  useFinanceSettingsReady: () => true,
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o?.agreement !== undefined ? `${k}|${o.agreement}` : k), i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({
    format: (n: number) => String(n),
    formatCompact: (n: number) => String(n),
  }),
}))

import InvoicesPage from '../index'

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <InvoicesPage />
    </QueryClientProvider>,
  )

afterEach(() => {
  cleanup()
  h.search = {}
  h.filters = []
  h.navigate.mockClear()
})

describe('InvoicesPage agreement filter', () => {
  it('sends agreementChainId to the API and names the agreement on the chip', () => {
    h.search = { agreementChainId: 'chain-1234567890', agreementTitle: 'Sharma family' }
    renderPage()
    expect(h.filters.at(-1)).toMatchObject({ agreementChainId: 'chain-1234567890' })
    expect(screen.getByText('invoices.agreementFilter.chip|Sharma family')).toBeInTheDocument()
  })

  it('falls back to the chain id badge when no title is given', () => {
    h.search = { agreementChainId: 'chain-1234567890' }
    renderPage()
    expect(screen.getByText('invoices.agreementFilter.unnamed')).toBeInTheDocument()
    expect(screen.queryByText(/invoices\.agreementFilter\.chip/)).not.toBeInTheDocument()
  })

  it('removing the chip drops the filter from the URL', () => {
    h.search = { agreementChainId: 'chain-1', agreementTitle: 'Sharma family', status: 'issued' }
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: 'invoices.agreementFilter.remove' }))
    const arg = h.navigate.mock.calls.at(-1)?.[0] as { to: string; search: (p: Record<string, unknown>) => Record<string, unknown> }
    expect(arg.to).toBe('/invoices')
    expect(arg.search(h.search)).toEqual({ status: 'issued', agreementChainId: undefined, agreementTitle: undefined })
  })

  it('shows no chip and sends no agreement filter without the param', () => {
    renderPage()
    expect(h.filters.at(-1)).not.toHaveProperty('agreementChainId')
    expect(screen.queryByRole('button', { name: 'invoices.agreementFilter.remove' })).not.toBeInTheDocument()
  })
})
