/**
 * FIN-8.10 (FE): the dashboard names its two "owed" figures apart — the
 * invoices-based "Invoiced outstanding" and "Account balances (incl. previous
 * dues)" from the Student Accounts summary — and says when figures are partial.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent } from '@testing-library/react'

const h = vi.hoisted(() => ({
  overview: {} as Record<string, unknown>,
  accounts: { data: undefined as unknown, isLoading: false, isError: false, refetch: vi.fn() },
}))

function overviewData(overrides: Record<string, unknown> = {}) {
  return {
    summary: null,
    isLoading: false,
    isError: false,
    truncated: false,
    kpi: {
      totalInvoiced: 500000,
      totalCollected: 320000,
      previousBalanceCollected: 0,
      outstanding: 180000,
      overdue: 0,
      collectionRate: 64,
      totalInvoiceCount: 12,
      currentMonthPaymentCount: 4,
      outstandingInvoiceCount: 6,
    },
    invoicesByStatus: {},
    totalInvoiceCount: 0,
    paymentsByGateway: {},
    totalPaymentCount: 0,
    byFeeType: [],
    agingReport: [],
    recentPayments: [],
    recentInvoices: [],
    filters: {},
    setFromDate: vi.fn(),
    setToDate: vi.fn(),
    setAcademicYear: vi.fn(),
    clearFilters: vi.fn(),
    hasActiveFilters: false,
    academicYears: [],
    agreementCoverage: null,
    handleExportCSV: vi.fn(),
    isExporting: false,
    ...overrides,
  }
}

vi.mock('../../hooks/useFinanceOverviewV2', () => ({ useFinanceOverviewV2: () => h.overview }))
vi.mock('@edforge/finance-services', () => ({ useStudentAccountSummary: () => h.accounts }))
vi.mock('../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }),
}))
vi.mock('../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'YYYY-MM-DD' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : k),
    i18n: { language: 'en' },
  }),
}))
vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ formatCompact: (n: number) => `Rs${n}`, formatShort: (n: number) => `Rs${n}` }),
}))

import { Overview } from '../overview'

const kpis = () => within(screen.getByTestId('finance-overview-kpis'))

beforeEach(() => {
  h.overview = overviewData()
  h.accounts = { data: undefined, isLoading: false, isError: false, refetch: vi.fn() }
})
afterEach(cleanup)

describe('Finance overview outstanding labels (FIN-8.10)', () => {
  it('labels the invoices figure "Invoiced outstanding" and shows account balances beside it', () => {
    h.accounts.data = { totalAccounts: 50, accountsWithBalance: 9, accountsFullyPaid: 30, totalOutstanding: 210000, totalPaid: 0, truncated: false }
    render(<Overview />)
    expect(kpis().queryByText('overview.kpi.outstanding')).toBeNull()
    expect(kpis().getByText('overview.kpi.invoicedOutstanding')).toBeTruthy()
    expect(kpis().getByText('overview.kpi.accountBalances')).toBeTruthy()
    expect(kpis().getByText('Rs180000')).toBeTruthy()
    expect(kpis().getByText('Rs210000')).toBeTruthy()
    expect(kpis().getByText('overview.kpi.accountBalancesSub:9')).toBeTruthy()
    expect(screen.queryByTestId('finance-overview-partial')).toBeNull()
  })

  it('a truncated dashboard shows the partial-figures notice', () => {
    h.overview = overviewData({ truncated: true })
    render(<Overview />)
    expect(screen.getByTestId('finance-overview-partial').textContent).toContain('overview.partialFigures')
  })

  it('a truncated account summary marks its figure and shows the notice', () => {
    h.accounts.data = { totalAccounts: 50, accountsWithBalance: 9, accountsFullyPaid: 30, totalOutstanding: 210000, totalPaid: 0, truncated: true }
    render(<Overview />)
    expect(kpis().getByText('Rs210000+')).toBeTruthy()
    expect(screen.getByTestId('finance-overview-partial')).toBeTruthy()
  })

  it('a body that is not a summary reads as unavailable, not NaN', () => {
    h.accounts.data = {}
    render(<Overview />)
    expect(kpis().getByText('overview.kpi.accountBalancesFailed')).toBeTruthy()
    expect(screen.getByTestId('finance-overview-kpis').textContent).not.toContain('NaN')
  })

  it('account balances loading, then failed with a retry', () => {
    h.accounts.isLoading = true
    const { unmount } = render(<Overview />)
    expect(kpis().getByText('overview.kpi.loading')).toBeTruthy()
    unmount()
    h.accounts = { data: undefined, isLoading: false, isError: true, refetch: vi.fn() }
    render(<Overview />)
    const failed = kpis().getByText('overview.kpi.accountBalancesFailed')
    fireEvent.click(failed.closest('button')!)
    expect(h.accounts.refetch).toHaveBeenCalled()
  })
})
