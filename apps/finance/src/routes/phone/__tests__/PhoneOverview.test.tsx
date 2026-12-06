/**
 * Finance on a phone on its side (#717 A3, M1): three server summaries and none of the
 * whole-school lists; collected is an amount of billed, never a percentage;
 * Needs you counts only what the server counts. The title stands alone, with
 * no caption line (#756 §5), and the year's figures come from the selector
 * Today shares (L-01).
 */
import type * as OwedModule from '../../../../../../packages/finance-services/src/utils/owed'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type * as YearMoneyModule from '../../../../../../packages/finance-services/src/utils/year-money'
import { resetViewport, setLandscapePhone } from '../../../../../../test-utils/phone'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import en from '@edforge/i18n/locales/en/payments.json'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  dashboard: { data: undefined as unknown, isError: false, isPending: false, refetch: vi.fn() } as { data: unknown; isError: boolean; isPending?: boolean; refetch: () => void },
  dashboardArgs: [] as unknown[][],
  today: { data: undefined as unknown, isError: false, refetch: vi.fn() },
  todayArgs: [] as unknown[][],
  drains: vi.fn(),
}))

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../packages/finance-services/src/utils/owed')),
  yearMoneyOf: (await vi.importActual<typeof YearMoneyModule>('../../../../../../packages/finance-services/src/utils/year-money')).yearMoneyOf,
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isError: false, refetch: vi.fn() }),
  useDashboardSummary: (...args: unknown[]) => (h.dashboardArgs.push(args), h.dashboard),
  usePaymentsSummary: (...args: unknown[]) => (h.todayArgs.push(args), h.today),
  useStudentAccountSummary: () => ({ data: { totalAccounts: 140, accountsWithBalance: 132, accountsFullyPaid: 8, totalOutstanding: 425000, totalPaid: 0, truncated: false } }),
  useYearInvoices: h.drains,
  useSchoolPaymentHistory: h.drains,
  useSchoolStudentAccounts: h.drains,
  useSchoolOpenInvoices: h.drains,
  useSchoolAgreements: h.drains,
  useFeeStructures: h.drains,
}))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => ({}),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' ? parent[`${leaf}_${options.count === 1 ? 'one' : 'other'}`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }) }
})

import Overview from '../../overview'

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <Overview />
    </QueryClientProvider>,
  )
}

const SUMMARY = {
  totalInvoiced: 2150000,
  totalCollected: 1460000,
  outstanding: 690000,
  overdue: 210000,
  collectionRate: 68,
  invoicesByStatus: { issued: 200, paid: 100, partially_paid: 12, overdue: 0 },
  pastDuePartiallyPaid: { count: 0, amount: 0 },
  draftTotals: { count: 7, amount: 42000 },
  paymentsByGateway: {},
  byFeeType: [],
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 120, amount: 480000 },
    { label: '1-30 days', minDays: 1, maxDays: 30, count: 30, amount: 90000 },
    { label: '31-60 days', minDays: 31, maxDays: 60, count: 10, amount: 40000 },
    { label: '61-90 days', minDays: 61, maxDays: 90, count: 25, amount: 50000 },
    { label: '90+ days', minDays: 91, maxDays: null, count: 16, amount: 30000 },
  ],
  monthlyCollections: [],
  byGradeLevel: [],
  recentPayments: [],
  recentInvoices: [],
  agreementCoverage: { studentsCovered: 0, activeAgreements: 0, invoicedViaAgreement: { count: 0, amount: 0 } },
}
const TODAY = { completed: { count: 8, amount: 38000 }, partiallyRefunded: { count: 1, amount: 5000, refundedAmount: 1000, netAmount: 4000 }, refunded: { count: 0, amount: 0 }, voided: { count: 0, amount: 0 }, pending: { count: 0, amount: 0 }, failed: { count: 0, amount: 0 }, netCollected: 42000, totalRefunded: 1000, totalCount: 9 }

beforeAll(() => setLandscapePhone())
afterAll(() => {
  resetViewport()
  resetSchoolContext()
})
beforeEach(() => {
  cleanup()
  h.navigate.mockReset()
  h.drains.mockReset()
  h.dashboard = { data: SUMMARY, isError: false, refetch: vi.fn() }
  h.today = { data: TODAY, isError: false, refetch: vi.fn() }
  h.dashboardArgs = []
  h.todayArgs = []
  broadcastSchoolChange('s', 'active', undefined, 't1')
})

describe('PhoneOverview', () => {
  it('renders the phone screen with three summary reads and none of the desktop drains', () => {
    show()
    // The shell's root header draws the title as the h1 (#756 §5); the frame publishes it.
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Finance' })
    expect(screen.queryByRole('region', { name: en.overviewPage.band })).toBeNull()
    expect(h.dashboardArgs.at(-1)).toEqual(['s', { academicYear: '2083' }, { enabled: true }])
    expect(h.todayArgs.at(-1)).toEqual(['s', { from: '2026-11-22', to: '2026-11-22' }])
    expect(h.drains).not.toHaveBeenCalled()
    expect(document.querySelector('table')).toBeNull()
  })

  it('shows collected of billed, not due and late from the owed model, and paid so far by value (S3-08)', () => {
    show()
    const year = screen.getByRole('region', { name: 'Collected this year' })
    expect(year.textContent).toMatch(/14\.6/)
    expect(year.textContent).toMatch(/of .*21\.5.* billed/)
    expect(year.textContent).toMatch(/4\.8.* not due yet/)
    expect(year.textContent).toMatch(/2\.1.* overdue/)
    // Owed = not due + late = outstanding; % paid is collected ÷ billed by value (14.6 of 21.5 = 68 %).
    expect(year.textContent).toMatch(/Owed .*6\.9 lakh · 68% paid/)
    expect(year.textContent).toMatch(/Late 1–30 days .*90,000 · 31–60 .*40,000 · 60\+ .*80,000/)
    expect(document.body.textContent?.match(/%/g)).toHaveLength(1)
    expect(screen.queryByRole('meter')).toBeNull()
    expect(screen.queryByRole('progressbar')).toBeNull()
  })

  it('shows the previous dues apart from owed, never added into it (FIN-2)', () => {
    h.dashboard = { data: { ...SUMMARY, previousBalanceOutstanding: 150000, previousBalanceAccounts: 1 }, isError: false, refetch: vi.fn() }
    show()
    const year = screen.getByRole('region', { name: 'Collected this year' })
    expect(year.textContent).toMatch(/Previous dues, kept apart: .*1\.5 lakh on 1 account/)
    expect(year.textContent).toMatch(/Owed .*6\.9 lakh/)
    expect(year.textContent).toMatch(/2\.1.* overdue/)
  })

  it('shows no owed figure when the age buckets do not add up to what is owed', () => {
    h.dashboard = { data: { ...SUMMARY, outstanding: 700000 }, isError: false, refetch: vi.fn() }
    show()
    expect(screen.queryByRole('region', { name: 'Collected this year' })).toBeNull()
    expect(screen.getByText(en.overviewPage.owedModel.mismatch)).toBeTruthy()
  })

  it('publishes a root screen whose title stands alone: no caption line (#756 §5)', () => {
    show()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root' })
    expect(getPhoneChrome()).not.toHaveProperty('caption')
  })

  it("shows today's total and count only", () => {
    show()
    expect(screen.getByRole('link', { name: /Today.*42,000 · 9 payments/ })).toBeTruthy()
  })

  it('lists the same Needs you lines as upright, with the one 30-day late threshold (S3-09)', () => {
    show()
    // 31–60, 61–90 and 90+ hold 10 + 25 + 16 invoices: late more than 30 days, as on the phone upright.
    const late = screen.getByRole('link', { name: '51 invoices late more than 30 days' })
    expect(late.getAttribute('href')).toBe('/finance/invoices?filters=status:over30')
    expect(screen.getByRole('link', { name: '7 invoices not issued yet' })).toBeTruthy()
    expect(screen.queryByText(/Families|60 days/)).toBeNull()
    fireEvent.click(late)
    expect(h.navigate).toHaveBeenCalledWith({ to: '/invoices', search: { filters: 'status:over30' } })
  })

  it('counts accounts late more than 30 days when the server sends them, and opens Accounts', () => {
    h.dashboard = { data: { ...SUMMARY, overdueAccounts: { over30: 6, asOf: '2026-11-22' } }, isError: false, refetch: vi.fn() }
    show()
    fireEvent.click(screen.getByRole('link', { name: '6 accounts late more than 30 days' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts' })
  })

  it('opens Payments, Invoices and Student accounts from the section rows', () => {
    show()
    expect(screen.getByRole('link', { name: /Student accounts\s*132 owe/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('link', { name: 'Payments' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/payments', search: {} })
  })

  it('a search opens the student accounts with the query', async () => {
    show()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'asha' } })
    await waitFor(() => expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts', search: { q: 'asha' } }))
  })

  it('a failed year read says so with a retry, and an empty day says nothing came in', () => {
    h.dashboard = { data: undefined, isError: true, refetch: vi.fn() }
    h.today = { data: { ...TODAY, netCollected: 0, completed: { count: 0, amount: 0 }, partiallyRefunded: { count: 0, amount: 0, refundedAmount: 0, netAmount: 0 } }, isError: false, refetch: vi.fn() }
    show()
    expect(screen.getByRole('alert').textContent).toContain("This year's figures could not be loaded.")
    fireEvent.click(screen.getByRole('button', { name: en.overviewPage.retry }))
    expect(h.dashboard.refetch).toHaveBeenCalled()
    expect(screen.getByText('Nothing received yet')).toBeTruthy()
    expect(screen.queryByText(en.overviewPage.phone.needs)).toBeNull()
  })

  it('holds Needs you on its skeleton while the year summary loads, then renders it once (L-10)', () => {
    h.dashboard = { data: undefined, isError: false, isPending: true, refetch: vi.fn() }
    const { rerender } = show()
    expect(screen.getByRole('status', { name: en.overviewPage.phone.needsLoading })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /late more than 30 days/ })).toBeNull()
    h.dashboard = { data: SUMMARY, isError: false, isPending: false, refetch: vi.fn() }
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <Overview />
      </QueryClientProvider>,
    )
    expect(screen.queryByRole('status', { name: en.overviewPage.phone.needsLoading })).toBeNull()
    expect(screen.getByRole('link', { name: '51 invoices late more than 30 days' })).toBeTruthy()
  })
})
