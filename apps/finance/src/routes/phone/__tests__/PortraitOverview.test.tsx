/**
 * Finance on an upright phone (#756 §6.4, board F1):
 * - the search finds a student to take a payment, as before (F-1);
 * - "Not due yet" and "Overdue" are two separate stat tiles, overdue in
 *   danger ink (F-2), each counted in invoices, as the server counts;
 * - Needs you: more than 30 days late first, then drafts, each opening
 *   Invoices on the matching chip; once the server counts accounts more
 *   than 30 days late, the first row counts them and opens Accounts;
 * - "Collected today · amount" and today's latest payments;
 * - the setup row opens the account sheet, never a settings page;
 * - two summary reads, the ones Today makes, and nothing else.
 */
import type * as OwedModule from '../../../../../../packages/finance-services/src/utils/owed'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { resetViewport, setPhone } from '../../../../../../test-utils/phone'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { broadcastSchoolChange, resetSchoolContext } from '@edforge/config/school-context-channel'
import { getPhoneChrome } from '@edforge/config/phone-chrome'
import type * as AccountSheet from '@edforge/config/account-sheet'
import en from '@edforge/i18n/locales/en/payments.json'
import { applyFilters, decodeFilters, filterMatchers } from '@edforge/ui'
import type { Invoice } from '@edforge/types'
import { invoiceGroups } from '../../../lib/phone-list-filters'

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  openSheet: vi.fn(),
  years: { data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }] as unknown[], isError: false, isSuccess: true, refetch: vi.fn() },
  dashboard: { data: undefined as unknown, isError: false, isPending: false, refetch: vi.fn() } as { data: unknown; isError: boolean; isPending?: boolean; refetch: () => void },
  dashboardArgs: [] as unknown[][],
  today: { data: undefined as unknown, isError: false, refetch: vi.fn() } as { data: unknown; isError: boolean; refetch: () => void },
  todayArgs: [] as unknown[][],
  accountSummary: vi.fn(),
  drains: vi.fn(),
  history: undefined as unknown[] | undefined,
  historyArgs: [] as unknown[][],
}))

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../packages/finance-services/src/utils/owed')),
  useAcademicYears: () => h.years,
  useDashboardSummary: (...args: unknown[]) => (h.dashboardArgs.push(args), h.dashboard),
  usePaymentsSummary: (...args: unknown[]) => (h.todayArgs.push(args), h.today),
  useStudentAccountSummary: h.accountSummary,
  useYearInvoices: h.drains,
  useSchoolPaymentHistory: (...args: unknown[]) => (h.historyArgs.push(args), { data: h.history }),
  useSchoolStudentAccounts: h.drains,
  useSchoolOpenInvoices: h.drains,
  useSchoolAgreements: h.drains,
  useFeeStructures: h.drains,
}))
vi.mock('@edforge/config/account-sheet', async (actual) => ({ ...(await actual<typeof AccountSheet>()), openAccountSheet: h.openSheet }))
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
import { PARITY, paritySummary } from '../../../../../../test-utils/fixtures/parity-school'

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <Overview />
    </QueryClientProvider>,
  )
}

const pay = (id: string, name: string, at: string, amount: number, extra: Record<string, unknown> = {}) => ({
  id, studentName: name, amount, gateway: 'cash', status: 'completed', receiptNumber: `RCP-${id}`, paidAt: at, createdAt: at, ...extra,
})

const PAYMENTS = [
  pay('p1', 'Student One', '2026-11-22T04:27:00Z', 12500),
  pay('p2', 'Student Two', '2026-11-22T05:20:00Z', 8200, { gateway: 'bank_transfer' }),
  pay('p3', 'Student Three', '2026-11-22T04:46:00Z', 24000, { status: 'partially_refunded' }),
  pay('p4', 'Student Four', '2026-11-22T04:10:00Z', 3000),
  pay('p5', 'Student Five', '2026-11-22T05:40:00Z', 900, { status: 'failed' }),
  pay('p6', 'Student Six', '2026-11-22T05:41:00Z', 700, { status: 'cancelled' }),
  pay('p7', 'Student Seven', '2026-11-21T05:50:00Z', 6500),
]

const SUMMARY = {
  totalInvoiced: 2150000,
  totalCollected: 1460000,
  // Owed = not due + late, as the server buckets it (S3-08): 22.4 lakh + 2.1 lakh.
  outstanding: 2450000,
  overdue: 210000,
  collectionRate: 68,
  invoicesByStatus: { issued: 200, paid: 100, partially_paid: 12, overdue: 0 },
  pastDuePartiallyPaid: { count: 0, amount: 0 },
  draftTotals: { count: 7, amount: 42000 },
  paymentsByGateway: {},
  byFeeType: [],
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 120, amount: 2240000 },
    { label: '1-30 days', minDays: 1, maxDays: 30, count: 30, amount: 90000 },
    { label: '31-60 days', minDays: 31, maxDays: 60, count: 10, amount: 40000 },
    { label: '61-90 days', minDays: 61, maxDays: 90, count: 25, amount: 50000 },
    { label: '90+ days', minDays: 91, maxDays: null, count: 16, amount: 30000 },
  ],
  monthlyCollections: [],
  byGradeLevel: [],
  // Kathmandu is UTC+5:45: 05:20Z is 11:05 there.
  // As the server sends them: no student on a recent payment (shoaibrain/edforge#1612).
  recentPayments: PAYMENTS.map(({ studentName: _name, ...rest }) => rest),
  recentInvoices: [],
  agreementCoverage: { studentsCovered: 0, activeAgreements: 0, invoicedViaAgreement: { count: 0, amount: 0 } },
}
const empty = { count: 0, amount: 0 }
const TODAY = { completed: { count: 8, amount: 38000 }, partiallyRefunded: { count: 1, amount: 5000, refundedAmount: 1000, netAmount: 4000 }, refunded: empty, voided: empty, pending: empty, failed: empty, netCollected: 184500, totalRefunded: 1000, totalCount: 9 }
const QUIET = { ...TODAY, completed: empty, partiallyRefunded: { ...empty, refundedAmount: 0, netAmount: 0 }, netCollected: 0, totalCount: 0 }

beforeAll(() => setPhone())
afterAll(() => {
  resetViewport()
  resetSchoolContext()
})
beforeEach(() => {
  cleanup()
  h.navigate.mockReset()
  h.openSheet.mockReset()
  h.drains.mockReset()
  h.history = PAYMENTS
  h.historyArgs = []
  h.accountSummary.mockReset()
  h.years = { data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isError: false, isSuccess: true, refetch: vi.fn() }
  h.dashboard = { data: SUMMARY, isError: false, refetch: vi.fn() }
  h.today = { data: TODAY, isError: false, refetch: vi.fn() }
  h.dashboardArgs = []
  h.todayArgs = []
  broadcastSchoolChange('s', 'active', undefined, 't1')
})

const P = { ...en.overviewPage.portrait, overdue: en.overviewPage.owedModel.late }

describe('PortraitOverview', () => {
  it('is a root screen that reads the two summaries Today reads, and none of the whole-school lists', () => {
    show()
    expect(getPhoneChrome()).toMatchObject({ chrome: 'root', title: 'Finance' })
    expect(h.dashboardArgs.at(-1)).toEqual(['s', { academicYear: '2083' }, { enabled: true }])
    expect(h.todayArgs.at(-1)).toEqual(['s', { from: '2026-11-22', to: '2026-11-22' }])
    expect(h.accountSummary).not.toHaveBeenCalled()
    expect(h.drains).not.toHaveBeenCalled()
    // The Payments history is only read from its cache, for the names on today's rows: never fetched here.
    expect(h.historyArgs.length).toBeGreaterThan(0)
    for (const args of h.historyArgs) expect(args).toEqual(['s', { enabled: false }])
    // The phone on its side keeps its year card; upright it is gone.
    expect(screen.queryByRole('region', { name: en.overviewPage.phone.collected })).toBeNull()
  })

  it('keeps the search that finds a student to take a payment (F-1)', async () => {
    show()
    const box = screen.getByRole('searchbox', { name: en.overviewPage.phone.search })
    fireEvent.change(box, { target: { value: 'ab' } })
    await waitFor(() => expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts', search: { q: 'ab' } }))
  })

  it('shows not due and late as two separate tiles from the owed model, late in danger ink, counted in invoices (F-2, S3-08)', () => {
    show()
    const notDue = screen.getByText(P.notDue).parentElement as HTMLElement
    const overdue = screen.getByText(P.overdue).parentElement as HTMLElement
    expect(notDue).not.toBe(overdue)
    expect(notDue.contains(overdue)).toBe(false)
    expect(within(notDue).getByText(/22\.4 lakh/)).not.toHaveClass('text-[rgb(var(--state-danger-fg))]')
    expect(within(notDue).getByText('120 invoices')).toBeTruthy()
    expect(within(overdue).getByText(/2\.1 lakh/).parentElement).toHaveClass('text-[rgb(var(--state-danger-fg))]')
    expect(within(overdue).getByText('81 invoices')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/accounts?\b/i)
    // Owed is the two tiles together; paid so far by value (14.6 of 21.5 lakh).
    expect(screen.getByText(/^Owed .*24\.5 lakh$/)).toBeTruthy()
    expect(screen.getByText(/68% paid/)).toBeTruthy()
    expect(screen.getByText(/^Late 1–30 days .*90,000 · 31–60 .*40,000 · 60\+ .*80,000$/)).toBeTruthy()
  })

  it('the parity school reads the same owed and late as Today and Student accounts (S3-08)', () => {
    h.dashboard = { data: { ...SUMMARY, ...paritySummary() }, isError: false, refetch: vi.fn() }
    show()
    const late = screen.getByText(P.overdue).parentElement as HTMLElement
    expect(within(late).getByText(/31\.4 lakh/)).toBeTruthy()
    expect(within(late).getByText(`${PARITY.lateInvoices1to30 + PARITY.lateInvoices31to60 + PARITY.lateInvoicesOver60} invoices`)).toBeTruthy()
    expect(within(screen.getByText(P.notDue).parentElement as HTMLElement).getByText(/1\.7 crore/)).toBeTruthy()
    expect(screen.getByText('Owed NPR 2.0 crore')).toBeTruthy()
    expect(screen.getByText(/23% paid/)).toBeTruthy()
  })

  it('shows no owed tiles when the age buckets do not add up to what is owed', () => {
    h.dashboard = { data: { ...SUMMARY, outstanding: 690000 }, isError: false, refetch: vi.fn() }
    show()
    expect(screen.queryByText(P.notDue)).toBeNull()
    expect(screen.getByText(en.overviewPage.owedModel.mismatch)).toBeTruthy()
  })

  it('notes a tile in accounts where the server counts them exactly, else in invoices (edforge#1611)', () => {
    const counts = [90, 20, 8, 15, 11]
    const agingReport = SUMMARY.agingReport.map((b, n) => ({ ...b, accountCount: counts[n] }))
    h.dashboard = { data: { ...SUMMARY, agingReport }, isError: false, refetch: vi.fn() }
    const { unmount } = show()
    let notDue = screen.getByText(P.notDue).parentElement as HTMLElement
    let overdue = screen.getByText(P.overdue).parentElement as HTMLElement
    expect(within(notDue).getByText('90 accounts')).toBeTruthy()
    // Four overdue buckets hold invoices: their account counts can overlap, so the tile keeps invoices.
    expect(within(overdue).getByText('81 invoices')).toBeTruthy()
    unmount()

    // Only the 1 to 30 days bucket is late: its accounts are the overdue accounts.
    const oneLate = agingReport.map((b) => (b.minDays > 1 ? { ...b, count: 0, amount: 0, accountCount: 0 } : b))
    h.dashboard = { data: { ...SUMMARY, outstanding: 2330000, agingReport: oneLate }, isError: false, refetch: vi.fn() }
    show()
    notDue = screen.getByText(P.notDue).parentElement as HTMLElement
    overdue = screen.getByText(P.overdue).parentElement as HTMLElement
    expect(within(notDue).getByText('90 accounts')).toBeTruthy()
    expect(within(overdue).getByText('20 accounts')).toBeTruthy()
  })

  it('shows the previous dues apart from owed, never added into it (FIN-2)', () => {
    h.dashboard = { data: { ...SUMMARY, previousBalanceOutstanding: 150000, previousBalanceAccounts: 12 }, isError: false, refetch: vi.fn() }
    show()
    expect(screen.getByText(/^Previous dues, kept apart: .*1\.5 lakh on 12 accounts$/)).toBeTruthy()
    expect(screen.getByText(/^Owed .*24\.5 lakh$/)).toBeTruthy()
    // The tiles keep the invoices' own figures.
    expect(within(screen.getByText(P.notDue).parentElement as HTMLElement).getByText(/22\.4 lakh/)).toBeTruthy()
    expect(within(screen.getByText(P.overdue).parentElement as HTMLElement).getByText(/2\.1 lakh/)).toBeTruthy()
  })

  it('says nothing of previous dues when the server sends none (FIN-2)', () => {
    show()
    expect(screen.queryByText(/Previous dues/)).toBeNull()
  })

  it('draws nothing owed as a plain zero, not in danger ink', () => {
    h.dashboard = { data: { ...SUMMARY, outstanding: 0, agingReport: [] }, isError: false, refetch: vi.fn() }
    show()
    const overdue = screen.getByText(P.overdue).parentElement as HTMLElement
    expect(within(overdue).getByText(/NPR\s?0/)).not.toHaveClass('text-[rgb(var(--state-danger-fg))]')
    expect(within(overdue).getByText(P.noInvoices)).toBeTruthy()
  })

  it('lists Needs you in the board order, each opening Invoices on its chip', () => {
    show()
    const needs = screen.getByRole('region', { name: en.overviewPage.phone.needs })
    const rows = within(needs).getAllByRole('link')
    expect(rows.map((r) => r.textContent)).toEqual(['51 invoices late more than 30 days', '7 invoices not issued yet'])
    fireEvent.click(rows[0])
    expect(rows[0].getAttribute('href')).toBe('/finance/invoices?filters=status:over30')
    expect(h.navigate).toHaveBeenLastCalledWith({ to: '/invoices', search: { filters: 'status:over30' } })
    fireEvent.click(rows[1])
    expect(h.navigate).toHaveBeenLastCalledWith({ to: '/invoices', search: { filters: 'status:draft' } })
  })

  it('counts accounts more than 30 days late when the server sends them, and opens Accounts (board F1)', () => {
    h.dashboard = { data: { ...SUMMARY, overdueAccounts: { over30: 6, asOf: '2026-11-22' } }, isError: false, refetch: vi.fn() }
    show()
    const rows = within(screen.getByRole('region', { name: en.overviewPage.phone.needs })).getAllByRole('link')
    expect(rows.map((r) => r.textContent)).toEqual(['6 accounts late more than 30 days', '7 invoices not issued yet'])
    expect(rows[0].getAttribute('href')).toBe('/finance/accounts')
    fireEvent.click(rows[0])
    expect(h.navigate).toHaveBeenLastCalledWith({ to: '/accounts' })
  })

  it('ends Needs you with the accounts that have an invoice due this week, opening Accounts (edforge#1611)', () => {
    h.dashboard = { data: { ...SUMMARY, agingDueNext7Days: { from: '2026-11-22', to: '2026-11-28', count: 14, accountCount: 12, amount: 96000 } }, isError: false, refetch: vi.fn() }
    show()
    const rows = within(screen.getByRole('region', { name: en.overviewPage.phone.needs })).getAllByRole('link')
    expect(rows.map((r) => r.textContent)).toEqual(['51 invoices late more than 30 days', '7 invoices not issued yet', '12 accounts have an invoice due this week'])
    expect(rows[2].getAttribute('href')).toBe('/finance/accounts')
  })

  it('counts as many invoices more than 30 days late as its link then lists', () => {
    // The year's invoices as Invoices loads them: 4 more than 30 days late, 10 from 1 to 30 days late, 3 not due.
    const inv = (id: string, dueDate: string, status = 'issued') =>
      ({ id, status, dueDate, issuedDate: '2026-07-01', amountDue: 100, grandTotal: 100, amountPaid: 0 }) as unknown as Invoice
    const invoices = [
      ...['2026-10-21', '2026-10-01', '2026-09-15', '2026-08-01'].map((d, n) => inv(`o${n}`, d, n === 1 ? 'partially_paid' : 'issued')),
      ...Array.from({ length: 10 }, (_, n) => inv(`u${n}`, `2026-11-${String(12 + n).padStart(2, '0')}`)),
      ...['2026-11-25', '2026-12-10', '2027-01-10'].map((d, n) => inv(`n${n}`, d)),
    ]
    // The server's buckets for the same invoices.
    h.dashboard = {
      data: {
        ...SUMMARY,
        agingReport: [
          { label: 'Current', minDays: 0, maxDays: 0, count: 3, amount: 300 },
          { label: '1-30 days', minDays: 1, maxDays: 30, count: 10, amount: 1000 },
          { label: '31-60 days', minDays: 31, maxDays: 60, count: 2, amount: 200 },
          { label: '61-90 days', minDays: 61, maxDays: 90, count: 1, amount: 100 },
          { label: '90+ days', minDays: 91, maxDays: null, count: 1, amount: 100 },
        ],
      },
      isError: false,
      refetch: vi.fn(),
    }
    show()
    const row = within(screen.getByRole('region', { name: en.overviewPage.phone.needs })).getAllByRole('link')[0]
    const count = Number(/^(\d+) invoices late more than 30 days$/.exec(row.textContent ?? '')?.[1])
    expect(count).toBe(4)
    fireEvent.click(row)
    const { filters } = (h.navigate.mock.lastCall?.[0] as { search: { filters: string } }).search
    const groups = invoiceGroups((k) => k, { invoices, months: [], calendar: 'ad', today: '2026-11-22', monthLabel: () => '' })
    expect(applyFilters(invoices, decodeFilters(filters), filterMatchers(groups))).toHaveLength(count)
  })

  it("titles today's takings with the amount and lists today's three latest kept payments, each opening its receipt", () => {
    show()
    expect(screen.getByRole('heading', { level: 2, name: 'Collected today · NPR 1,84,500' })).toBeTruthy()
    const list = screen.getByRole('region', { name: P.collected })
    const rows = within(list).getAllByRole('link')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^STStudent TwoBank · 11:05NPR 8,200$/),
      expect.stringMatching(/^STStudent Three.*NPR 24,000$/),
      expect.stringMatching(/^SOStudent One.*NPR 12,500$/),
    ])
    fireEvent.click(rows[0])
    expect(h.navigate).toHaveBeenCalledWith({ to: '/payments/$paymentId/receipt', params: { paymentId: 'p2' } })
  })

  it('puts the grade snapshotted on a payment before its method, and leaves it out on older payments (edforge#1612)', () => {
    const recentPayments = SUMMARY.recentPayments.map((r) => (r.id === 'p2' ? { ...r, gradeLevel: '6' } : r.id === 'p3' ? { ...r, gradeLevel: 'Nursery' } : r))
    h.dashboard = { data: { ...SUMMARY, recentPayments }, isError: false, refetch: vi.fn() }
    show()
    const rows = within(screen.getByRole('region', { name: P.collected })).getAllByRole('link')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^STStudent TwoGrade 6 · Bank · 11:05NPR 8,200$/),
      expect.stringMatching(/^STStudent ThreeNursery · Cash · .*NPR 24,000$/),
      expect.stringMatching(/^SOStudent OneCash · .*NPR 12,500$/),
    ])
  })

  it("titles a payment by its receipt when Payments hasn't been opened, never a dash (#777 QA 3)", () => {
    h.history = undefined
    show()
    const rows = within(screen.getByRole('region', { name: P.collected })).getAllByRole('link')
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^Receipt RCP-p2Bank · 11:05NPR 8,200$/),
      expect.stringMatching(/^Receipt RCP-p3.*NPR 24,000$/),
      expect.stringMatching(/^Receipt RCP-p1.*NPR 12,500$/),
    ])
    expect(rows.some((r) => r.textContent?.includes('—'))).toBe(false)
  })

  it('says nothing came in on a quiet day, and lists the count when the year summary has not caught up', () => {
    h.today = { data: QUIET, isError: false, refetch: vi.fn() }
    h.dashboard = { data: { ...SUMMARY, recentPayments: SUMMARY.recentPayments.filter((r) => r.id === 'p7') }, isError: false, refetch: vi.fn() }
    const { unmount } = show()
    expect(screen.getByRole('heading', { level: 2, name: P.collected })).toBeTruthy()
    expect(screen.getByText(en.overviewPage.phone.todayNone)).toBeTruthy()
    unmount()

    h.dashboard = { data: { ...SUMMARY, recentPayments: [] }, isError: false, refetch: vi.fn() }
    h.today = { data: TODAY, isError: false, refetch: vi.fn() }
    show()
    fireEvent.click(screen.getByRole('link', { name: '9 payments today' }))
    expect(h.navigate).toHaveBeenCalledWith({ to: '/payments', search: { filters: 'day:today' } })
  })

  it('says fees are set up in Finance, not Settings (S2-18)', () => {
    show()
    expect(screen.getByRole('button', { name: 'Fee structures and discount rules are set up in Finance › Setup' })).toBeTruthy()
    expect(screen.queryByText(/set up in Settings/)).toBeNull()
  })

  it('opens the account sheet from the setup row, never a settings page', () => {
    show()
    const row = screen.getByRole('button', { name: P.setup })
    fireEvent.click(row)
    expect(h.openSheet).toHaveBeenCalledTimes(1)
    expect(h.navigate).not.toHaveBeenCalled()
  })

  it('holds the tiles and Needs you on skeletons while the year loads, and offers a retry when it fails', () => {
    h.dashboard = { data: undefined, isError: false, isPending: true, refetch: vi.fn() }
    const { unmount } = show()
    expect(screen.getByRole('status', { name: P.figuresLoading })).toBeTruthy()
    expect(screen.getByRole('status', { name: en.overviewPage.phone.needsLoading })).toBeTruthy()
    unmount()

    h.dashboard = { data: undefined, isError: true, refetch: vi.fn() }
    show()
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: en.overviewPage.retry }))
    expect(h.dashboard.refetch).toHaveBeenCalled()
    expect(screen.queryByRole('region', { name: en.overviewPage.phone.needs })).toBeNull()
  })

  it('says when no school year is open, with the setup row still in reach', () => {
    h.years = { data: [], isError: false, isSuccess: true, refetch: vi.fn() }
    h.dashboard = { data: undefined, isError: false, isPending: false, refetch: vi.fn() }
    show()
    expect(screen.getByText(P.noYear)).toBeTruthy()
    expect(screen.queryByRole('status', { name: P.figuresLoading })).toBeNull()
    expect(screen.getByRole('button', { name: P.setup })).toBeTruthy()
  })
})
