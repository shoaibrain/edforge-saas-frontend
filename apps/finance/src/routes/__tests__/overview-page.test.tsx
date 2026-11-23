/**
 * Finance Overview: every figure is the server's. The year and each school
 * month up to this one are one dashboard summary each; owed now is the
 * student accounts summary, aged by the whole-school summary; today at the
 * counter is today's payments from one page of the latest. No list is read
 * page by page.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import { bsToGregorian, getBsMonthDays } from '@aibrains/shared-types'
import type { DashboardSummary } from '@edforge/types'
import Overview from '../overview'
import { summaryOf } from '../../lib/finance/__tests__/summary-fixture'

type Filters = { from?: string; to?: string; academicYear?: string } | undefined

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  calendarSystem: 'gregorian',
  summaryCalls: [] as unknown[],
  monthPeriods: [] as unknown[],
  yearError: null as unknown,
  truncated: false,
}))

const YEAR = summaryOf({
  totalInvoiced: 19000,
  totalCollected: 11000,
  invoicesByStatus: { draft: 2, issued: 1, partially_paid: 1, paid: 1, overdue: 1, cancelled: 0 },
  pastDuePartiallyPaid: { count: 1, amount: 3000 },
  draftTotals: { count: 2, amount: 4500 },
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 1, amount: 5000 },
    { label: '1-30 days', minDays: 1, maxDays: 30, count: 1, amount: 3000 },
    { label: '31-60 days', minDays: 31, maxDays: 60, count: 0, amount: 0 },
    { label: '61-90 days', minDays: 61, maxDays: 90, count: 0, amount: 0 },
    { label: '90+ days', minDays: 91, maxDays: null, count: 0, amount: 0 },
  ],
  paymentsByGateway: { cash: 2, cheque: 1 },
  monthlyCollections: [
    { month: '2026-04', collected: 10000, invoiced: 10000, paymentCount: 1 },
    { month: '2026-11', collected: 3500, invoiced: 9000, paymentCount: 2 },
  ],
  byFeeType: [{ feeType: 'tuition', invoiceCount: 3, totalAmount: 19000, collectedAmount: 11000 }],
  recentInvoices: [{ id: 'i2', invoiceNumber: 'INV-2', studentName: 'Aahil', grandTotal: 6000, amountDue: 5000, status: 'partially_paid', issuedDate: '2026-11-18', createdAt: '2026-11-18T05:00:00Z' }],
  agreementCoverage: { studentsCovered: 3, activeAgreements: 2, invoicedViaAgreement: { count: 1, amount: 2000 } },
})
const MONTHS: Record<string, DashboardSummary> = {
  '2026-04-01': summaryOf({ totalInvoiced: 10000, totalCollected: 10000, invoicesByStatus: { paid: 1 }, monthlyCollections: [{ month: '2026-04', collected: 10000, invoiced: 10000, paymentCount: 1 }], paymentsByGateway: { cash: 1 } }),
  '2026-10-01': summaryOf({ totalInvoiced: 3000, totalCollected: 0, invoicesByStatus: { overdue: 1 } }),
  '2026-11-01': summaryOf({ totalInvoiced: 6000, totalCollected: 1000, invoicesByStatus: { partially_paid: 1 }, monthlyCollections: [{ month: '2026-11', collected: 3500, invoiced: 6000, paymentCount: 2 }], paymentsByGateway: { cash: 1, cheque: 1 } }),
}
const SCHOOL = summaryOf({
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 1, amount: 5000 },
    { label: '1-30 days', minDays: 1, maxDays: 30, count: 1, amount: 3000 },
    { label: '31-60 days', minDays: 31, maxDays: 60, count: 0, amount: 0 },
    { label: '61-90 days', minDays: 61, maxDays: 90, count: 1, amount: 2000 },
    { label: '90+ days', minDays: 91, maxDays: null, count: 0, amount: 0 },
  ],
  byGradeLevel: [
    { gradeLevel: '2', invoiceCount: 1, totalInvoiced: 2000, totalCollected: 0, outstanding: 2000 },
    { gradeLevel: '3', invoiceCount: 2, totalInvoiced: 9000, totalCollected: 1000, outstanding: 8000 },
  ],
})
const pay = (id: string, day: string, amount: number, gateway = 'cash') => ({ id, amount, gateway, status: 'completed', paidAt: day, createdAt: `${day}T04:00:00Z`, paidBy: 'u1', studentName: 'Aahil', refunds: [] })
const RECENT = { items: [pay('c', '2026-11-22', 2500), pay('b', '2026-11-20', 1000, 'cheque')], hasMore: false }
const OPEN = [{ id: 'i2', studentId: 's2', status: 'partially_paid', dueDate: '2026-12-01', amountDue: 5000 }]

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useDashboardSummary: (_schoolId: string, filters: Filters, options: { enabled?: boolean } = {}) => {
    if (options.enabled === false) return { data: undefined, isError: false }
    h.summaryCalls.push(filters ?? null)
    if (!filters) return { data: SCHOOL, isError: false }
    if (filters.from && filters.from === filters.to) return { data: summaryOf(), isError: false }
    if (h.yearError) return { data: undefined, isError: true, error: h.yearError, refetch: vi.fn() }
    return { data: { ...YEAR, truncated: h.truncated }, isError: false }
  },
  useDashboardSummaries: (_schoolId: string, periods: { filters: Filters }[]) => {
    h.monthPeriods = periods
    return periods.map((p) => ({ data: MONTHS[p.filters?.from ?? ''] ?? summaryOf(), isError: false }))
  },
  useStudentAccountSummary: () => ({ data: { totalAccounts: 5, accountsWithBalance: 3, accountsFullyPaid: 1, totalOutstanding: 14000, totalPaid: 20000, truncated: false }, isError: false }),
  useRecentPayments: () => ({ data: RECENT, isError: false }),
  useActiveAgreements: () => ({ data: { items: [], hasMore: false } }),
  useSchoolOpenInvoices: () => ({ data: OPEN, isSuccess: true }),
  useFeeStructures: () => ({ data: [] }),
}))
vi.mock('../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22' }))
vi.mock('../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: h.calendarSystem, locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
  Link: ({ children, to, 'aria-label': label }: { children: React.ReactNode; to: string; 'aria-label'?: string }) => <a href={to} aria-label={label}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

beforeEach(() => {
  h.navigate.mockReset()
  h.search = {}
  h.calendarSystem = 'gregorian'
  h.summaryCalls = []
  h.monthPeriods = []
  h.yearError = null
  h.truncated = false
})
afterEach(cleanup)

const band = () => screen.getByRole('region', { name: 'overviewPage.band' }).textContent ?? ''

describe('Finance Overview', () => {
  it('opens on the whole year: money in is what the server received, billed is what it issued and the share paid', () => {
    render(<Overview />)
    expect(band()).toMatch(/13,500/)
    expect(band()).toMatch(/19,000/)
    expect(band()).toMatch(/overviewPage\.billed\.unit:\{"count":3\}/)
    expect(screen.getByRole('img', { name: /overviewPage\.billed\.ring:\{"pct":58\}/ })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /overviewPage\.in\.byCount:\{"method":"overviewPage\.methods\.cash","count":2\}/ })).toBeInTheDocument()
  })

  it('reads the year as one summary over its school months, and each month up to this one as its own', () => {
    render(<Overview />)
    expect(h.summaryCalls).toContainEqual({ academicYear: '2083', from: '2026-04-01', to: '2027-03-31' })
    const periods = (h.monthPeriods as { filters: Filters }[]).map((p) => p.filters)
    expect(periods).toHaveLength(8)
    expect(periods[0]).toEqual({ academicYear: '2083', from: '2026-04-01', to: '2026-04-30' })
    expect(periods[7]).toEqual({ academicYear: '2083', from: '2026-11-01', to: '2026-11-30' })
  })

  it('on the BS calendar, each month is the AD days of that BS month', () => {
    h.calendarSystem = 'bikram_sambat'
    render(<Overview />)
    const periods = (h.monthPeriods as { filters: Filters }[]).map((p) => p.filters)
    expect(periods[0]).toEqual({ academicYear: '2083', from: bsToGregorian(2083, 1, 1), to: bsToGregorian(2083, 1, getBsMonthDays(2083, 1)) })
    expect(periods).toHaveLength(8)
  })

  it('a month on the chart reads that month\'s summary', () => {
    h.search = { period: '2026-11' }
    render(<Overview />)
    expect(band()).toMatch(/6,000/)
    expect(band()).toMatch(/3,500/)
    expect(screen.getByRole('img', { name: /overviewPage\.billed\.ring:\{"pct":17\}/ })).toBeInTheDocument()
  })

  it("today counts today's payments and asks the server what was billed today", () => {
    h.search = { period: 'today' }
    render(<Overview />)
    expect(band()).toMatch(/2,500/)
    expect(screen.getByText('overviewPage.billed.noneToday')).toBeInTheDocument()
    expect(h.summaryCalls).toContainEqual({ academicYear: '2083', from: '2026-11-22', to: '2026-11-22' })
  })

  it('owed now is the accounts figure, aged by the open invoices of the whole school', () => {
    render(<Overview />)
    expect(band()).toMatch(/14,000/)
    expect(band()).toMatch(/overviewPage\.owed\.unit:\{"count":3,"total":5\}/)
    expect(band()).toMatch(/overviewPage\.owed\.rest/)
    const grades = screen.getAllByRole('link', { name: /overviewPage\.grades\.aria/ }).map((a) => a.getAttribute('aria-label'))
    expect(grades).toHaveLength(2)
    expect(grades[0]).toMatch(/8,000/)
  })

  it('shows today at the counter and the cash drawer from the latest payments', () => {
    render(<Overview />)
    const counter = screen.getByRole('region', { name: 'overviewPage.counter.title' }).textContent ?? ''
    expect(counter).toMatch(/2,500/)
    expect(counter).toMatch(/overviewPage\.counter\.drawer:\{"amount":"[^"]*2,500/)
  })

  it("lists the year's drafts and late invoices, most money first", () => {
    render(<Overview />)
    const needs = screen.getByRole('region', { name: 'overviewPage.needs.title' }).textContent ?? ''
    expect(needs.indexOf('overviewPage.needs.drafts.title')).toBeGreaterThanOrEqual(0)
    expect(needs.indexOf('overviewPage.needs.drafts.title')).toBeLessThan(needs.indexOf('overviewPage.needs.late.title'))
  })

  it('says quietly when a server figure may be incomplete', () => {
    render(<Overview />)
    expect(screen.queryByText('overviewPage.truncated')).not.toBeInTheDocument()
    cleanup()
    h.truncated = true
    render(<Overview />)
    expect(screen.getByText('overviewPage.truncated')).toBeInTheDocument()
  })

  it('tells a user without a finance role why, rather than offering a retry', () => {
    h.yearError = { response: { status: 403, data: { statusCode: 403, code: 'FINANCE_STAFF_REQUIRED', message: 'This needs a finance staff role at this school' } } }
    render(<Overview />)
    expect(screen.getByText('overviewPage.noAccess')).toBeInTheDocument()
    expect(screen.queryByText('overviewPage.retry')).not.toBeInTheDocument()
  })

  it('a due date on Coming due is kept in the URL', () => {
    render(<Overview />)
    const pin = screen.getAllByRole('button', { name: /overviewPage\.due\.pin/ })[0]
    fireEvent.click(pin)
    expect(h.navigate.mock.calls[0][0].search({})).toHaveProperty('due')
  })

  it('the Today button writes the period to the URL', () => {
    render(<Overview />)
    fireEvent.click(screen.getByRole('button', { name: /overviewPage\.today/ }))
    expect(h.navigate.mock.calls[0][0].search({})).toMatchObject({ period: 'today' })
  })
})
