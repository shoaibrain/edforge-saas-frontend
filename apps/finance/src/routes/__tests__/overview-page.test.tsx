/**
 * Finance Overview: opens on the whole year. Every figure is a server
 * summary's (S4-06): money in is the period's payments summary (the days
 * Payments reads); billed is the year's dashboard summary, or the same
 * summary narrowed to a picked month or today; owed now is the owed model
 * (`owedSummary`) with the accounts that owe from the accounts summary.
 * Needs you, By fee, the latest payments and bills and the agreements in
 * force come from the year's summary; the counter from today's payments
 * summary. Export audit opens from the head.
 */
import type * as OwedModule from '../../../../../packages/finance-services/src/utils/owed'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Overview from '../overview'
import { paymentsSummaryOf, summaryOf } from '../../lib/finance/__tests__/summary-fixture'

type Q = { data: unknown; isSuccess: boolean; isError: boolean; refetch: ReturnType<typeof vi.fn> }
const ok = (data: unknown): Q => ({ data, isSuccess: true, isError: false, refetch: vi.fn() })
const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  summary: undefined as unknown as { data: unknown; isSuccess: boolean; isError: boolean; refetch: ReturnType<typeof vi.fn> },
  picked: undefined as unknown as { data: unknown; isSuccess: boolean; isError: boolean; refetch: ReturnType<typeof vi.fn> },
  payments: new Map<string, unknown>(),
  summaryArgs: [] as unknown[][],
  paymentArgs: [] as unknown[][],
  accounts: { totalAccounts: 40, accountsWithBalance: 12, accountsFullyPaid: 20, totalOutstanding: 999, totalPaid: 0, truncated: false } as Record<string, unknown> | undefined,
  manages: true,
}))

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../packages/finance-services/src/utils/owed')),
  useDashboardSummary: (...args: unknown[]) => {
    h.summaryArgs.push(args)
    const filters = args[1] as { from?: string }
    return filters.from ? h.picked : h.summary
  },
  usePaymentsSummary: (...args: unknown[]) => {
    h.paymentArgs.push(args)
    const period = args[1] as { from?: string; to?: string } | undefined
    const data = period ? h.payments.get(`${period.from}..${period.to}`) : undefined
    return { data, isSuccess: !!data, isError: false, refetch: vi.fn() }
  },
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useStudentAccountSummary: () => ({ data: h.accounts }),
  useSchoolPaymentHistory: () => ({ data: undefined }),
  useExportFinanceAudit: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePermission: (action: string) => action !== 'manage' || h.manages }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22' }))
vi.mock('../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

const YEAR = summaryOf({
  totalInvoiced: 18500,
  totalCollected: 11000,
  outstanding: 7500,
  invoicesByStatus: { draft: 2, issued: 2, partially_paid: 0, paid: 1, overdue: 0, cancelled: 0 },
  draftTotals: { count: 2, amount: 4200 },
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 1, amount: 5000 },
    { label: '31-60', minDays: 31, maxDays: 60, count: 1, amount: 2500 },
  ],
  overdueAccounts: { over30: 1, asOf: '2026-11-22' },
  agreementCoverage: { activeAgreements: 2, studentsCovered: 3, invoicedViaAgreement: { count: 4, amount: 6400 } },
  byFeeType: [{ feeType: 'tuition', invoiceCount: 3, totalAmount: 18500, collectedAmount: 11000 }],
  cashToday: { date: '2026-11-22', total: 2000, paymentCount: 2, byMethod: { cash: 1500, cheque: 500 }, lastPaymentAt: null },
  recentPayments: [{ id: 'p1', amount: 1500, gateway: 'cash', status: 'completed', receiptNumber: 'R-9', paidAt: '2026-11-22T04:00:00Z', createdAt: '2026-11-22T04:00:00Z' }],
  recentInvoices: [{ id: 'i1', invoiceNumber: 'INV-7', studentName: 'Aahil', grandTotal: 6000, amountDue: 5000, status: 'issued', issuedDate: '2026-11-18', createdAt: '2026-11-18' }],
})
const NOV = summaryOf({ totalInvoiced: 6000, totalCollected: 1000, invoicesByStatus: { issued: 1 } })

beforeEach(() => {
  h.navigate.mockReset()
  h.search = {}
  h.summary = ok(YEAR)
  h.picked = ok(NOV)
  h.summaryArgs = []
  h.paymentArgs = []
  h.payments = new Map<string, unknown>([
    ['2026-04-14..2027-03-31', paymentsSummaryOf({ completed: { count: 3, amount: 13000 }, netCollected: 13000 })],
    ['2026-11-01..2026-11-30', paymentsSummaryOf({ completed: { count: 2, amount: 3500 }, netCollected: 3500 })],
    ['2026-11-22..2026-11-22', paymentsSummaryOf({ completed: { count: 2, amount: 2000 }, netCollected: 2000 })],
  ])
  h.accounts = { totalAccounts: 40, accountsWithBalance: 12, accountsFullyPaid: 20, totalOutstanding: 999, totalPaid: 0, truncated: false }
  h.manages = true
})
afterEach(cleanup)

const band = () => screen.getByRole('region', { name: 'overviewPage.band' }).textContent ?? ''
const region = (name: string) => screen.getByRole('region', { name }).textContent ?? ''

describe('Finance Overview', () => {
  it("opens on the whole year: money in is the year's payments summary, billed the year's dashboard summary with the share paid", () => {
    render(<Overview />)
    expect(h.summaryArgs[0]).toEqual(['s', { academicYear: '2083' }, { enabled: true }])
    expect(band()).toMatch(/13,000/)
    expect(band()).toMatch(/overviewPage\.in\.unit:\{"count":3\}/)
    expect(band()).toMatch(/18,500/)
    expect(band()).toMatch(/overviewPage\.billed\.unit:\{"count":3\}/)
    expect(screen.getByRole('img', { name: /overviewPage\.billed\.ring:\{"pct":59\}/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /overviewPage\.strip\.allAria:.*18,500.*"pct":59/ })).toBeInTheDocument()
  })

  it('owed is the owed model of the year summary, not the accounts summary total, with the accounts that owe', () => {
    render(<Overview />)
    const owed = document.querySelector('[data-testid="figure-owed"]')
    expect(owed?.getAttribute('data-value')).toBe('7500')
    expect(band()).toMatch(/overviewPage\.owed\.unit:\{"count":12,"total":40\}/)
    expect(band()).not.toMatch(/999/)
  })

  it('leaves out the accounts that owe when the accounts summary is partial', () => {
    h.accounts = { ...h.accounts, truncated: true }
    render(<Overview />)
    expect(band()).not.toContain('owed.unit')
  })

  it("says why owed is not shown when the summary's parts do not add up", () => {
    h.summary = ok({ ...YEAR, outstanding: 9999 })
    render(<Overview />)
    expect(document.querySelector('[data-testid="figure-owed"]')).toBeNull()
    expect(band()).toContain('overviewPage.owedModel.mismatch')
  })

  it("a picked month takes billed from the summary narrowed to its days and money in from its payments summary; other months show no figure", () => {
    h.search = { period: '2026-11' }
    render(<Overview />)
    expect(h.summaryArgs.some((a) => JSON.stringify(a[1]) === JSON.stringify({ from: '2026-11-01', to: '2026-11-30', academicYear: '2083' }))).toBe(true)
    expect(band()).toMatch(/3,500/)
    expect(band()).toMatch(/6,000/)
    expect(screen.getByRole('img', { name: /overviewPage\.billed\.ring:\{"pct":17\}/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /overviewPage\.strip\.aria:.*"month":"November"/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: 'October' })).toHaveTextContent('—')
  })

  it('labels the strip with short month names, the full name kept for screen readers (L-19)', () => {
    render(<Overview />)
    const nov = screen.getByRole('radio', { name: 'November' })
    expect(nov).toHaveTextContent(/Nov/)
    expect(nov).not.toHaveTextContent('November')
  })

  it("today's money in is today's payments summary, split by method from the summary's cash today", () => {
    h.search = { period: 'today' }
    h.picked = ok(summaryOf())
    render(<Overview />)
    expect(band()).toMatch(/2,000/)
    expect(band()).toMatch(/overviewPage\.methods\.cash 75%/)
    expect(band()).toContain('overviewPage.in.cheques')
    expect(screen.getByText('overviewPage.billed.noneToday')).toBeInTheDocument()
  })

  it('shows today at the counter from the payments summary, by method', () => {
    render(<Overview />)
    const counter = region('overviewPage.counter.title')
    expect(counter).toMatch(/2,000/)
    expect(counter).toMatch(/overviewPage\.counter\.count:\{"count":2\}/)
    expect(counter).toMatch(/overviewPage\.methods\.cash/)
    expect(counter).toMatch(/1,500/)
  })

  it("Needs you, the agreements in force and By fee come from the year's summary", () => {
    render(<Overview />)
    const needs = region('overviewPage.needs.title')
    expect(needs).toMatch(/overviewPage\.portrait\.late30Accounts:\{"count":1\}/)
    expect(needs).toMatch(/overviewPage\.portrait\.drafts:\{"count":2\}/)
    const agreements = region('overviewPage.agreements.title')
    expect(agreements).toMatch(/overviewPage\.agreements\.inForceValue:\{"count":2,"children":3\}/)
    expect(agreements).toMatch(/overviewPage\.agreements\.billedYearValue:\{"amount":"[^"]*6,400[^"]*","count":4\}/)
    expect(screen.getByRole('img', { name: /overviewPage\.byFee\.aria:.*"pct":59/ })).toBeInTheDocument()
  })

  it("lists the summary's latest payments and bills, a payment without a student titled by its receipt", () => {
    render(<Overview />)
    const latest = region('overviewPage.latest.title')
    expect(latest).toMatch(/overviewPage\.portrait\.receiptTitle:\{"receipt":"R-9"\}/)
    expect(latest).toMatch(/Aahil/)
  })

  it('says when the server stopped reading the year early', () => {
    h.summary = ok({ ...YEAR, truncated: true })
    render(<Overview />)
    expect(screen.getByText(/overviewPage\.truncated/)).toBeInTheDocument()
  })

  it('a failed summary shows the error, and Try again reads it again', () => {
    h.summary = { data: undefined, isSuccess: false, isError: true, refetch: vi.fn() }
    render(<Overview />)
    fireEvent.click(screen.getByRole('button', { name: 'overviewPage.retry' }))
    expect(h.summary.refetch).toHaveBeenCalled()
  })

  it('shows the previous dues beside what is owed, never added into it (FIN-2)', () => {
    h.summary = ok({ ...YEAR, previousBalanceOutstanding: 4200, previousBalanceAccounts: 3 })
    render(<Overview />)
    expect(document.querySelector('[data-testid="figure-owed"]')?.getAttribute('data-value')).toBe('7500')
    expect(band()).toMatch(/owed\.previousDues:\{"amount":"[^"]*4,200[^"]*","count":3/)
  })

  it('says nothing of previous dues when the server sends none', () => {
    render(<Overview />)
    expect(band()).not.toContain('previousDues')
  })

  it('the Today button writes the period to the URL', () => {
    render(<Overview />)
    fireEvent.click(screen.getByRole('button', { name: /overviewPage\.today/ }))
    expect(h.navigate.mock.calls[0][0].search({})).toMatchObject({ period: 'today' })
  })

  it('Export audit opens the export dialog', () => {
    render(<Overview />)
    expect(screen.queryByRole('dialog')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'overviewPage.audit.action' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('overviewPage.audit.description')
  })

  it('links to Agreements from the head now it is off the sidebar (S2-15)', () => {
    render(<Overview />)
    const actions = screen.getByRole('group', { name: 'overviewPage.actions' })
    expect(within(actions).getByRole('link', { name: 'overviewPage.agreements.title' })).toHaveAttribute('href', '/agreements')
  })

  it('has no Agreements link for someone who cannot manage billing (S2-15)', () => {
    h.manages = false
    render(<Overview />)
    const actions = screen.getByRole('group', { name: 'overviewPage.actions' })
    expect(within(actions).queryByRole('link', { name: 'overviewPage.agreements.title' })).not.toBeInTheDocument()
  })
})
