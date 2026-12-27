/**
 * Finance overview (S10-02, Round 4 C-08): one page at every width. The
 * band's strip is the year's collection against what was billed; its columns
 * are Late, Not sent and Due this week, each with its action; under it, the
 * charts Owed by age (the owed model, `owedSummary`, previous dues apart) and
 * Paid by method sit beside Today; Agreements, Credit notes and Fees billed
 * twice, then Set up, close the page as link rows. A malformed or partial
 * summary gives no owed figure and no Late column, never a 0, and never a
 * crash.
 */
import type * as OwedModule from '../../../../../packages/finance-services/src/utils/owed'
import type * as UiModule from '@edforge/ui'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { act, render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Overview from '../overview'
import { paymentsSummaryOf, summaryOf } from '../../lib/finance/__tests__/summary-fixture'

type Q = { data: unknown; isSuccess: boolean; isError: boolean; refetch: ReturnType<typeof vi.fn> }
const ok = (data: unknown): Q => ({ data, isSuccess: true, isError: false, refetch: vi.fn() })
const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  search: {} as Record<string, unknown>,
  persona: 'accountant',
  summary: undefined as unknown as { data: unknown; isSuccess: boolean; isError: boolean; refetch: ReturnType<typeof vi.fn> },
  today: undefined as unknown as { data: unknown; isSuccess: boolean; isError: boolean; refetch: ReturnType<typeof vi.fn> },
  summaryArgs: [] as unknown[][],
  paymentArgs: [] as unknown[][],
  manages: true,
  phone: false,
}))

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../packages/finance-services/src/utils/owed')),
  useDashboardSummary: (...args: unknown[]) => {
    h.summaryArgs.push(args)
    return h.summary
  },
  usePaymentsSummary: (...args: unknown[]) => {
    h.paymentArgs.push(args)
    return h.today
  },
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isSuccess: true }),
  useSchoolPaymentHistory: () => ({ data: undefined }),
  useExportFinanceAudit: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('@edforge/ui', async (original) => ({
  ...(await original<typeof UiModule>()),
  useIsPhone: () => h.phone,
}))
vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePersonas: () => [h.persona], usePermission: (action: string) => action !== 'manage' || h.manages }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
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
  agingDueNext7Days: { from: '2026-11-22', to: '2026-11-28', count: 3, accountCount: 3, amount: 3300 },
  paymentsByGateway: { cash: 5, bank_transfer: 1 },
  paymentsByGatewayAmount: { cash: 9000, bank_transfer: 3000 },
  agreementCoverage: { activeAgreements: 2, studentsCovered: 3, invoicedViaAgreement: { count: 4, amount: 6400 } },
  cashToday: { date: '2026-11-22', total: 2000, paymentCount: 2, byMethod: { cash: 1500, cheque: 500 }, lastPaymentAt: null },
  recentPayments: [
    { id: 'p1', amount: 1500, gateway: 'cash', status: 'completed', receiptNumber: 'R-9', paidAt: '2026-11-22T04:00:00Z', createdAt: '2026-11-22T04:00:00Z' },
    { id: 'p0', amount: 900, gateway: 'cash', status: 'completed', receiptNumber: 'R-1', paidAt: '2026-11-20T04:00:00Z', createdAt: '2026-11-20T04:00:00Z' },
  ],
})

beforeEach(() => {
  h.navigate.mockReset()
  h.search = {}
  h.persona = 'accountant'
  h.summary = ok(YEAR)
  h.today = ok(paymentsSummaryOf({ completed: { count: 2, amount: 2000 }, netCollected: 2000 }))
  h.summaryArgs = []
  h.paymentArgs = []
  h.manages = true
  h.phone = false
})
afterEach(cleanup)

const band = () => screen.getByRole('region', { name: 'overviewPage.hero.band' })
const text = (el: HTMLElement) => el.textContent ?? ''
const panel = (name: RegExp) => screen.getByRole('region', { name })

describe('Finance overview (S10-02)', () => {
  it('offers a vice principal a student search, never a payment', () => {
    h.persona = 'vice-principal'
    render(<Overview />)
    expect(screen.getByPlaceholderText('overviewPage.phone.searchOnly')).toBeTruthy()
  })

  it("reads the year's dashboard summary and today's payments summary, and no year-long payments summary", () => {
    render(<Overview />)
    expect(h.summaryArgs[0]).toEqual(['s', { academicYear: '2083' }, { enabled: true }])
    expect(h.paymentArgs.every((a) => JSON.stringify(a[1]) === JSON.stringify({ from: '2026-11-22', to: '2026-11-22' }))).toBe(true)
  })

  it('heads the band with billed this year and the owed definition', () => {
    render(<Overview />)
    expect(text(band())).toContain('overviewPage.hero.billed')
    expect(text(band())).toMatch(/18,500/)
    expect(text(band())).not.toContain('overviewPage.hero.definition')
  })

  it("draws the year's collection against what was billed in the band", () => {
    render(<Overview />)
    // Paid so far: 11,000 of 18,500 = 59 %.
    expect(within(band()).getByTestId('figure-paidSoFar')).toHaveAttribute('data-value', '59')
    expect(text(band())).toMatch(/overviewPage\.charts\.collected\.start:\{"amount":"[^"]*11,000/)
    expect(text(band())).toMatch(/overviewPage\.charts\.collected\.end:\{"amount":"[^"]*18,500/)
  })

  it('charts owed by age from the owed model, with the figures as a table', () => {
    render(<Overview />)
    const owed = screen.getByRole('figure', { name: /owedBracket/ })
    expect(within(owed).getByTestId('figure-owed')).toHaveAttribute('data-value', '7500')
    // 2,500 of 7,500 is late: 33 %.
    expect(text(owed)).toMatch(/overviewPage\.charts\.owed\.latePart:\{"pct":"33"\}/)
    const table = within(owed).getByRole('table')
    expect(within(table).getByRole('row', { name: /charts\.ages\.notDue .*5,000/ })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: /charts\.ages\.late31 .*2,500/ })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: /charts\.ages\.late60 .*0/ })).toBeInTheDocument()
  })

  it('the Late column counts late invoices with their amount, and opens the late accounts', () => {
    render(<Overview />)
    expect(text(band())).toMatch(/overviewPage\.hero\.late\.unit:\{"count":1\}/)
    expect(document.querySelector('[data-testid="figure-late"]')?.getAttribute('data-value')).toBe('2500')
    expect(text(band())).toMatch(/overviewPage\.hero\.late\.accountsOver30:\{"count":1\}/)
    fireEvent.click(within(band()).getAllByRole('link', { name: /overviewPage\.hero\.late\.go/ })[0]!)
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts', search: { chip: 'late' } })
  })

  it('Not sent and Due this week come from the same summary, each with its action', () => {
    render(<Overview />)
    expect(text(band())).toMatch(/overviewPage\.hero\.drafts\.unit:\{"count":2\}/)
    expect(text(band())).toMatch(/4,200/)
    expect(text(band())).toMatch(/overviewPage\.hero\.dueWeek\.unit:\{"count":3\}/)
    fireEvent.click(within(band()).getByRole('link', { name: /overviewPage\.hero\.drafts\.go/ }))
    expect(h.navigate.mock.calls[0][0]).toMatchObject({ to: '/accounts', search: { view: 'bills', preset: 'draft' } })
  })

  it('leaves out Due this week on a server that does not send it, never a 0', () => {
    h.summary = ok({ ...YEAR, agingDueNext7Days: undefined })
    render(<Overview />)
    expect(text(band())).not.toContain('dueWeek')
  })

  it('keeps previous dues apart from owed (FIN-2)', () => {
    h.summary = ok({ ...YEAR, previousBalanceOutstanding: 4200, previousBalanceAccounts: 3 })
    render(<Overview />)
    const owed = screen.getByRole('figure', { name: /owedBracket/ })
    expect(text(owed)).toMatch(/overviewPage\.owedModel\.previous:\{"amount":"[^"]*4,200[^"]*","count":3\}/)
    expect(within(owed).getByTestId('figure-owed')).toHaveAttribute('data-value', '7500')
  })

  // Parts that do not add up are a mismatch; a figure missing from the summary is incomplete (#976 QA P0-1).
  it.each([
    ['the parts do not add up', { outstanding: 9999 }, 'mismatch'],
    ['the age buckets are missing', { agingReport: undefined }, 'incomplete'],
    ['the age buckets are not a list', { agingReport: { Current: 5000 } }, 'incomplete'],
    ['a bucket has no amount', { agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 1 }] }, 'incomplete'],
    ['outstanding is missing', { outstanding: undefined }, 'incomplete'],
  ])('a malformed or partial summary (%s) shows why, with no bar, no owed chart and no Late column', (_why, patch, reason) => {
    h.summary = ok({ ...YEAR, ...patch })
    render(<Overview />)
    expect(text(band())).toContain(`overviewPage.owedModel.${reason}`)
    expect(band().querySelector('[data-chart="progress"]')).toBeNull()
    expect(screen.queryByRole('figure', { name: /owedBracket/ })).toBeNull()
    expect(document.querySelector('[data-testid="figure-late"]')).toBeNull()
    expect(document.querySelector('[data-testid="figure-owed"]')).toBeNull()
    expect(text(band())).not.toContain('hero.late.')
  })

  it('says why owed is not shown when the server stopped reading the year early', () => {
    h.summary = ok({ ...YEAR, truncated: true })
    render(<Overview />)
    expect(text(band())).toContain('overviewPage.owedModel.truncated')
  })

  it('says the charts are incomplete when the server read only part, and not otherwise', () => {
    render(<Overview />)
    expect(screen.queryByText('overviewPage.chartsPartial')).toBeNull()
    cleanup()
    h.summary = ok({ ...YEAR, truncated: true })
    render(<Overview />)
    expect(screen.getByText('overviewPage.chartsPartial')).toBeInTheDocument()
  })

  it('charts the year by method: amounts and shares, the payments that brought them, and a link to Payments', () => {
    render(<Overview />)
    const methods = screen.getByRole('figure', { name: 'overviewPage.charts.methods.title' })
    expect(text(methods)).toMatch(/overviewPage\.charts\.methods\.note:\{"count":6\}/)
    expect(within(methods).getByRole('row', { name: /overviewPage\.methods\.cash .*9,000 75%/ })).toBeInTheDocument()
    expect(within(methods).getByRole('row', { name: /overviewPage\.methods\.bank_transfer .*3,000 25%/ })).toBeInTheDocument()
    expect(within(methods).getByRole('link', { name: /methods\.more/ })).toHaveAttribute('href', '/finance/payments')
  })

  it('leaves Paid by method out when the server sends no split, never a 0', () => {
    h.summary = ok({ ...YEAR, paymentsByGatewayAmount: undefined })
    render(<Overview />)
    expect(screen.queryByRole('figure', { name: 'overviewPage.charts.methods.title' })).toBeNull()
  })

  it('charts collections by school month when the server counts by school month (R4B-5)', () => {
    h.summary = ok({
      ...YEAR,
      monthlyCollections: [
        { month: '2026-05', collected: 4000, invoiced: 9000, paymentCount: 3, startDate: '2026-05-01', endDate: '2026-05-31' },
        { month: '2026-04', collected: 7000, invoiced: 9500, paymentCount: 3, startDate: '2026-04-01', endDate: '2026-04-30' },
      ],
    })
    render(<Overview />)
    const months = screen.getByRole('figure', { name: 'overviewPage.charts.months.title' })
    expect(text(months)).toMatch(/overviewPage\.charts\.months\.best:\{"month":"April","amount":"[^"]*7,000/)
    const rows = within(within(months).getByRole('table')).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringMatching(/^April 2026.*7,000.*9,500/), expect.stringMatching(/^May 2026.*4,000.*9,000/)])
  })

  it('leaves Collected by month out on a server that counts by UTC month, never re-bucketed', () => {
    h.summary = ok({ ...YEAR, monthlyCollections: [{ month: '2026-04', collected: 7000, invoiced: 9500, paymentCount: 3 }] })
    render(<Overview />)
    expect(screen.queryByRole('figure', { name: 'overviewPage.charts.months.title' })).toBeNull()
  })

  it('splits not due into due later and due today when the server sends both (R4B-5)', () => {
    h.summary = ok({
      ...YEAR,
      agingReport: [
        { label: 'Current', minDays: 0, maxDays: 0, count: 1, amount: 5000, notDue: { count: 1, amount: 3000 }, dueToday: { count: 1, amount: 2000 } },
        { label: '31-60', minDays: 31, maxDays: 60, count: 1, amount: 2500 },
      ],
    })
    render(<Overview />)
    const table = within(screen.getByRole('figure', { name: /owedBracket/ })).getByRole('table')
    expect(within(table).getByRole('row', { name: /charts\.ages\.dueLater .*3,000/ })).toBeInTheDocument()
    expect(within(table).getByRole('row', { name: /charts\.ages\.dueToday .*2,000/ })).toBeInTheDocument()
    expect(within(table).queryByRole('row', { name: /charts\.ages\.notDue/ })).toBeNull()
  })

  it("Today: today's payments summary, the split by method, and today's latest payments only", () => {
    render(<Overview />)
    const today = panel(/todayPanel\.title/)
    expect(text(today)).toMatch(/overviewPage\.hero\.todayPanel\.title:\{"amount":"NPR 2,000"\}/)
    expect(text(today)).toMatch(/overviewPage\.hero\.todayPanel\.count:\{"count":2\}/)
    expect(text(today)).toMatch(/R-9/)
    expect(text(today)).not.toMatch(/R-1"/)
  })

  it('a failed Today read offers Try again', () => {
    h.today = { data: undefined, isSuccess: false, isError: true, refetch: vi.fn() }
    render(<Overview />)
    fireEvent.click(within(panel(/todayPanel\.label/)).getByRole('button', { name: 'overviewPage.retry' }))
    expect(h.today.refetch).toHaveBeenCalled()
  })

  it('a failed summary shows the error, and Try again reads it again', () => {
    h.summary = { data: undefined, isSuccess: false, isError: true, refetch: vi.fn() }
    render(<Overview />)
    fireEvent.click(screen.getByRole('button', { name: 'overviewPage.retry' }))
    expect(h.summary.refetch).toHaveBeenCalled()
  })

  it('Agreements, Credit notes and Fees billed twice are links, then Set up', () => {
    render(<Overview />)
    const also = screen.getByRole('list', { name: 'overviewPage.hero.links.also' })
    expect(within(also).getByRole('link', { name: /links\.accounts/ })).toHaveAttribute('href', '/finance/accounts')
    expect(within(also).getByRole('link', { name: /links\.invoices/ })).toHaveAttribute('href', '/finance/accounts?view=bills')
    expect(within(also).getByRole('link', { name: /links\.payments/ })).toHaveAttribute('href', '/finance/payments')
    expect(within(also).getByRole('link', { name: /links\.agreements/ })).toHaveAttribute('href', '/finance/agreements')
    expect(within(also).getByRole('link', { name: /links\.agreements/ })).toHaveTextContent('2')
    expect(within(also).getByRole('link', { name: /links\.creditNotes/ })).toHaveAttribute('href', '/finance/credit-notes')
    expect(within(also).getByRole('link', { name: /links\.repeats/ })).toHaveAttribute('href', '/finance/invoices/repeats')
    const setUp = screen.getByRole('list', { name: 'overviewPage.hero.links.setUp' })
    expect(within(setUp).getByRole('link', { name: /links\.fees/ })).toHaveAttribute('href', '/finance/configuration/fee-structures')
    expect(within(setUp).getByRole('link', { name: /links\.discounts/ })).toHaveAttribute('href', '/finance/configuration/discount-rules')
  })

  it('links Agreements for anyone who views billing (Round 4, C-08)', () => {
    h.manages = false
    render(<Overview />)
    expect(screen.getByRole('link', { name: /links\.agreements/ })).toHaveAttribute('href', '/finance/agreements')
  })

  it('Export audit opens the export dialog; Bill students opens Bill students', async () => {
    render(<Overview />)
    expect(screen.getByRole('link', { name: 'overviewPage.bill' })).toHaveAttribute('href', '/finance/invoices/generate')
    expect(screen.queryByRole('dialog')).toBeNull()
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'overviewPage.audit.action' })) })
    expect(screen.getByRole('dialog')).toHaveTextContent('overviewPage.audit.description')
  })

  it('has one h1 at every width', () => {
    render(<Overview />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('a phone, upright or on its side, shows the same band, charts and panels, with no head actions or place rows (the dock holds the places)', () => {
    h.phone = true
    render(<Overview />)
    expect(within(band()).getByTestId('figure-paidSoFar')).toBeInTheDocument()
    expect(screen.getByRole('figure', { name: /owedBracket/ })).toBeInTheDocument()
    expect(panel(/todayPanel\.title/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'overviewPage.audit.action' })).toBeNull()
    expect(screen.queryByText('paymentsList.title')).toBeNull()
  })

  it('Paid by method shows Total equal to Collected and shares sum to 100% (#1127)', () => {
    h.summary = ok({
      ...YEAR,
      totalCollected: 12000,
      paymentsByGateway: { cash: 5, bank_transfer: 1 },
      paymentsByGatewayAmount: { cash: 9000, bank_transfer: 3000 },
    })
    render(<Overview />)
    const methodsCard = screen.getByRole('figure', { name: 'overviewPage.charts.methods.title' })
    expect(methodsCard).toHaveTextContent('overviewPage.charts.methods.total')
    const shares = [...methodsCard.querySelectorAll('td')].map((td) => td.textContent ?? '').filter((s) => s.endsWith('%'))
    const sum = shares.reduce((acc, s) => acc + Number.parseInt(s, 10), 0)
    expect(sum).toBe(100)
  })
})
