/**
 * Finance overview (F-3, review screen finance-overview-home): the families
 * more than 30 days late lead, with the way to remind them (the late
 * accounts: there is no bulk reminder); the families to call first are listed
 * longest late first with the phone as a call link; the drawer is the
 * accountant's own and the counter for everyone else; the page says how old
 * its figures are. No charts.
 */
import type * as OwedModule from '../../../../../packages/finance-services/src/utils/owed'
import type * as UiModule from '@edforge/ui'
import type { Payment, StudentAccount } from '@edforge/types'
import { ABACContext } from '@edforge/abac'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Overview from '../overview'
import { summaryOf } from '../../lib/finance/__tests__/summary-fixture'

type Q = { data: unknown; isSuccess: boolean; isError: boolean; isLoading?: boolean; dataUpdatedAt: number; refetch: ReturnType<typeof vi.fn> }
const READ_AT = Date.parse('2026-11-22T04:30:00Z')
const ok = (data: unknown): Q => ({ data, isSuccess: true, isError: false, dataUpdatedAt: READ_AT, refetch: vi.fn() })
const failed = (): Q => ({ data: undefined, isSuccess: false, isError: true, dataUpdatedAt: 0, refetch: vi.fn() })
const waiting = (): Q => ({ data: undefined, isSuccess: false, isError: false, isLoading: true, dataUpdatedAt: 0, refetch: vi.fn() })

const h = vi.hoisted(() => ({
  navigate: vi.fn(),
  summary: undefined as unknown as Q,
  accounts: { items: [] as unknown[], isLoading: false, error: null as unknown, refetch: vi.fn() },
  accountArgs: [] as unknown[][],
  summaryArgs: [] as unknown[][],
  accountant: false,
  manages: true,
  phone: false,
  own: undefined as unknown as Q,
  ownArgs: [] as unknown[],
}))

vi.mock('@tanstack/react-query', () => ({
  // Only the accountant's own drawer reads through react-query here.
  useQuery: (o: { queryKey: unknown[]; enabled?: boolean }) => {
    h.ownArgs.push(o)
    return o.enabled ? h.own : { data: undefined, isError: false, isLoading: false, refetch: vi.fn() }
  },
}))

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../packages/finance-services/src/utils/owed')),
  useDashboardSummary: (...args: unknown[]) => {
    h.summaryArgs.push(args)
    return h.summary
  },
  useStudentAccountsInfinite: (...args: unknown[]) => {
    h.accountArgs.push(args)
    return h.accounts
  },
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isSuccess: true }),
  useSchoolPaymentHistory: () => ({ data: undefined }),
  getSchoolPayments: vi.fn(),
  paymentKeys: { all: ['payments'] },
  useExportFinanceAudit: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<typeof UiModule>()), useIsPhone: () => h.phone }))
vi.mock('@edforge/abac', async (original) => ({
  ...(await original<object>()),
  usePermission: (action: string) => action !== 'manage' || h.manages,
  useIsSchoolAccountant: () => h.accountant,
}))
vi.mock('../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => ({}),
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))

const YEAR = summaryOf({
  totalInvoiced: 30000,
  totalCollected: 12000,
  outstanding: 18000,
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 2, amount: 6000 },
    { label: '1-30', minDays: 1, maxDays: 30, count: 1, amount: 4000 },
    { label: '31-60', minDays: 31, maxDays: 60, count: 2, amount: 5000 },
    { label: '60+', minDays: 61, maxDays: null, count: 1, amount: 3000 },
  ],
  overdueAccounts: { over30: 3, asOf: '2026-11-22' },
  cashToday: { date: '2026-11-22', total: 2400, paymentCount: 2, byMethod: { cash: 1500, esewa: 900 }, lastPaymentAt: null },
  recentPayments: [
    { id: 'p1', amount: 1500, gateway: 'cash', status: 'completed', receiptNumber: 'R-9', paidAt: '2026-11-22T04:00:00Z', createdAt: '2026-11-22T04:00:00Z', studentName: 'Asha Rai' },
    { id: 'p2', amount: 900, gateway: 'esewa', status: 'completed', receiptNumber: 'R-10', paidAt: '2026-11-22T04:10:00Z', createdAt: '2026-11-22T04:10:00Z', studentName: 'Bina Lama' },
    { id: 'p0', amount: 700, gateway: 'cash', status: 'completed', receiptNumber: 'R-1', paidAt: '2026-11-20T04:00:00Z', createdAt: '2026-11-20T04:00:00Z' },
  ],
})

const account = (id: string, days: number, amount: number, contact: Partial<StudentAccount['payerContact']> | null): Partial<StudentAccount> => ({
  id: `acc-${id}`,
  studentId: id,
  studentName: `${id} Student`,
  studentFullName: `${id} Student`,
  daysLate: days,
  overdueAmount: amount,
  payerContact: contact ? { name: `${id} Guardian`, phone: '98510 23460', source: 'guardian', ...contact } : null,
})

// The server ranks them; the page keeps its order.
const RANKED = [account('Maya', 45, 1580, {}), account('Dipesh', 33, 720, { phone: '+977 9841-255102' }), account('Rojina', 31, 590, { phone: undefined }), account('Aarav', 12, 120, null)]

beforeEach(() => {
  h.navigate.mockReset()
  h.summary = ok(YEAR)
  h.accounts = { items: RANKED, isLoading: false, error: null, refetch: vi.fn() }
  h.accountArgs = []
  h.summaryArgs = []
  h.accountant = false
  h.manages = true
  h.phone = false
  h.own = ok({ rows: [], short: false })
  h.ownArgs = []
})
afterEach(cleanup)

const region = (name: RegExp | string) => screen.getByRole('region', { name })
const text = (el: HTMLElement) => el.textContent ?? ''

describe('Finance overview (F-3)', () => {
  it('leads with the families more than 30 days late, from the server count', () => {
    render(<Overview />)
    const lead = region(/overviewPage\.home\.lead\.title/)
    expect(text(lead)).toContain('overviewPage.home.lead.title:{"count":3}')
    // 31–60 and over 60 days late: 5,000 + 3,000.
    expect(text(lead)).toMatch(/lead\.body:\{"amount":"[^"]*8,000"\}/)
  })

  it('reminds through the late accounts, since there is no bulk reminder', () => {
    render(<Overview />)
    const remind = within(region(/lead\.title/)).getByRole('link', { name: /lead\.action/ })
    expect(remind).toHaveAttribute('href', '/finance/accounts?chip=late')
    fireEvent.click(remind)
    expect(h.navigate).toHaveBeenCalledWith({ to: '/accounts', search: { chip: 'late' } })
  })

  it('names the late money alone when the server does not count the late accounts, never a 0', () => {
    h.summary = ok({ ...YEAR, overdueAccounts: undefined })
    render(<Overview />)
    const lead = region(/lead\.amountTitle/)
    expect(text(lead)).toMatch(/lead\.amountTitle:\{"amount":"[^"]*8,000"\}/)
    expect(within(lead).getByRole('link', { name: 'overviewPage.home.lead.open' })).toHaveAttribute('href', '/finance/accounts?chip=late')
    expect(screen.queryByText(/lead\.title/)).toBeNull()
    expect(screen.queryByText(/lead\.none/)).toBeNull()
  })

  it("doesn't say no family is late when the accounts lack how late they are but the ageing has late money", () => {
    h.summary = ok({ ...YEAR, overdueAccounts: undefined })
    h.accounts = { items: [{ ...account('Maya', 0, 0, {}), daysLate: undefined, overdueAmount: undefined }], isLoading: false, error: null, refetch: vi.fn() }
    render(<Overview />)
    const calls = region('overviewPage.home.call.title')
    expect(text(calls)).toContain('overviewPage.home.call.unranked')
    expect(text(calls)).not.toContain('overviewPage.home.call.none')
  })

  it('says no family is late only when the ageing has no late money', () => {
    h.summary = ok(
      summaryOf({
        ...YEAR,
        agingReport: [{ label: 'Current', minDays: 0, maxDays: 0, count: 2, amount: 6000 }],
        overdueAccounts: { over30: 0, asOf: '2026-11-22' },
      }),
    )
    h.accounts = { items: [], isLoading: false, error: null, refetch: vi.fn() }
    render(<Overview />)
    expect(text(region('overviewPage.home.call.title'))).toContain('overviewPage.home.call.none')
  })

  it('says so when no family is more than 30 days late, with nothing to send', () => {
    h.summary = ok({ ...YEAR, overdueAccounts: { over30: 0, asOf: '2026-11-22' } })
    render(<Overview />)
    expect(screen.getByRole('heading', { name: 'overviewPage.home.lead.none' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /lead\.action/ })).toBeNull()
  })

  it('reads one ranked page of late accounts with their payer contact', () => {
    render(<Overview />)
    expect(h.accountArgs[0]).toEqual(['s', { sort: 'daysLate', include: 'payerContact', enrollment: 'active' }])
  })

  it('lists the families to call longest late first, each with a call link', () => {
    render(<Overview />)
    const calls = region('overviewPage.home.call.title')
    const rows = within(calls).getAllByRole('listitem')
    const names = ['Maya Guardian', 'Dipesh Guardian', 'Rojina Guardian', 'Aarav Student']
    expect(rows).toHaveLength(4)
    rows.forEach((r, i) => expect(text(r).startsWith(names[i]!)).toBe(true))
    expect(text(rows[0]!)).toContain('call.for:{"name":"Maya"}')
    expect(text(rows[0]!)).toMatch(/98510 23460 · NPR\s?1,580 · words\.daysLate/)
    expect(within(rows[0]!).getByRole('link', { name: 'overviewPage.home.call.call:{"name":"Maya Guardian"}' })).toHaveAttribute('href', 'tel:9851023460')
    expect(within(rows[1]!).getByRole('link', { name: /Dipesh Guardian/ })).toHaveAttribute('href', 'tel:+9779841255102')
  })

  it('says when there is no phone to call, with no call link', () => {
    render(<Overview />)
    const rows = within(region('overviewPage.home.call.title')).getAllByRole('listitem')
    expect(text(rows[2]!)).toContain('overviewPage.home.call.noPhone')
    expect(within(rows[2]!).queryByRole('link')).toBeNull()
    // No payer contact at all: the student, with no "for".
    expect(text(rows[3]!)).not.toContain('call.for')
  })

  it('colours lateness past 30 days as danger and up to 30 as warning', () => {
    render(<Overview />)
    const rows = within(region('overviewPage.home.call.title')).getAllByRole('listitem')
    expect(rows[0]!.querySelector('.text-\\[rgb\\(var\\(--state-danger-fg\\)\\)\\]')).not.toBeNull()
    expect(rows[3]!.querySelector('.text-\\[rgb\\(var\\(--state-warning-fg\\)\\)\\]')).not.toBeNull()
  })

  it('opens all the late accounts from the families to call', () => {
    render(<Overview />)
    expect(within(region('overviewPage.home.call.title')).getByRole('link', { name: 'overviewPage.home.call.all:{"count":3}' })).toHaveAttribute('href', '/finance/accounts?chip=late')
  })

  it('says how old its figures are', () => {
    render(<Overview />)
    const time = document.querySelector('.ef-fresh time')
    expect(time).not.toBeNull()
    // Never earlier than the newest payment it shows (04:10), later than the reads (04:30) here.
    expect(time).toHaveAttribute('dateTime', new Date(READ_AT).toISOString())
  })

  it('is the counter for a leader, with the way to today’s payments', () => {
    render(<Overview />)
    const drawer = region('overviewPage.home.drawer.counter')
    expect(text(drawer)).toMatch(/NPR\s?2,400/)
    expect(text(drawer)).toContain('drawer.count:{"count":2}')
    expect(text(drawer)).toMatch(/drawer\.cash:\{"amount":"[^"]*1,500"\}/)
    expect(within(drawer).getByRole('link', { name: 'overviewPage.home.drawer.see' })).toHaveAttribute('href', '/finance/payments?view=today')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('overviewPage.home.title')
  })

  const pay = (id: string, paidBy: string, amount: number, gateway = 'cash', extra: Partial<Payment> = {}) =>
    ({ id, paidBy, amount, gateway, status: 'completed', paidAt: '2026-11-22', createdAt: '2026-11-22T04:00:00Z', refunds: [], ...extra }) as unknown as Payment
  // The Cognito sub and the services' user id differ for anyone who moved user pool; paidBy carries the services' id.
  const asAccountant = (who: { id: string; serviceUserId?: string } = { id: 'sub-new-pool', serviceUserId: 'me' }) => {
    h.accountant = true
    const user = { ...who, schoolRoles: [] } as unknown as NonNullable<React.ContextType<typeof ABACContext>>['user']
    return render(
      <ABACContext.Provider value={{ user, activeSchoolId: 's' } as React.ContextType<typeof ABACContext>}>
        <Overview />
      </ABACContext.Provider>,
    )
  }

  it("is the accountant's own drawer: only the payments they took today, and their Today", () => {
    h.own = ok({
      rows: [pay('a', 'me', 1000), pay('b', 'me', 500, 'esewa'), pay('c', 'someone-else', 9000), pay('d', 'me', 300, 'cash', { paidAt: '2026-11-21', createdAt: '2026-11-21T04:00:00Z' })],
      short: false,
    })
    asAccountant()
    const drawer = region('overviewPage.home.drawer.mine')
    expect(text(drawer)).toMatch(/NPR\s?1,500/)
    expect(text(drawer)).not.toMatch(/2,400|10,500/)
    expect(text(drawer)).toContain('drawer.count:{"count":2}')
    expect(text(drawer)).toMatch(/drawer\.cash:\{"amount":"[^"]*1,000"\}/)
    expect(within(drawer).getByRole('link', { name: 'overviewPage.home.drawer.see' })).toHaveAttribute('href', '/finance/payments?view=today')
    expect(text(drawer)).not.toContain('drawer.short')
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('overviewPage.home.titleAccountant')
  })

  it("matches the payments the accountant took by the services' user id, never by the Cognito sub", () => {
    h.own = ok({ rows: [pay('a', 'me', 1000), pay('b', 'sub-new-pool', 4000)], short: false })
    asAccountant()
    const drawer = region('overviewPage.home.drawer.mine')
    expect(text(drawer)).toMatch(/NPR\s?1,000/)
    expect(text(drawer)).not.toMatch(/4,000|5,000/)
    expect(text(drawer)).toContain('drawer.count:{"count":1}')
  })

  it("says the accountant's drawer was counted from their latest payments when the day is longer than it read", () => {
    h.own = ok({ rows: [pay('a', 'me', 1000)], short: true })
    asAccountant()
    expect(text(region('overviewPage.home.drawer.mine'))).toContain('overviewPage.home.drawer.short')
  })

  it("offers a retry when the accountant's payments don't load, never the school's total", () => {
    h.own = failed()
    asAccountant()
    const drawer = region('overviewPage.home.drawer.mine')
    expect(within(drawer).getByRole('alert')).toHaveTextContent('overviewPage.home.drawer.failed')
    expect(text(drawer)).not.toMatch(/2,400/)
  })

  it("reads no payments list for a leader's counter", () => {
    render(<Overview />)
    expect(h.ownArgs.every((o) => !(o as { enabled?: boolean }).enabled)).toBe(true)
  })

  it('lists what was received today, methods by name, each opening its receipt', () => {
    render(<Overview />)
    const today = region(/today\.title/)
    const rows = within(today).getAllByRole('link', { name: /Student|Rai|Lama/ })
    expect(rows.map((r) => r.getAttribute('href'))).toEqual(['/finance/payments/p2/receipt', '/finance/payments/p1/receipt'])
    expect(text(today)).toContain('R-10 · words.method.esewa')
    expect(text(today)).not.toContain('R-1 ·')
  })

  it("never reads another day's counter as today's: the drawer and Today offer a retry", () => {
    h.summary = ok({ ...YEAR, cashToday: { date: '2026-11-21', total: 9000, paymentCount: 4, byMethod: { cash: 9000 }, lastPaymentAt: null } })
    render(<Overview />)
    const drawer = region('overviewPage.home.drawer.counter')
    expect(within(drawer).getByRole('alert')).toHaveTextContent('overviewPage.home.drawer.failed')
    expect(text(drawer)).not.toMatch(/9,000/)
    expect(screen.getByText('overviewPage.home.today.failed')).toBeInTheDocument()
  })

  it('shows how late the money still to come in is, each age opening its list', () => {
    render(<Overview />)
    const age = region(/age\.title/)
    expect(text(age)).toMatch(/age\.title:\{"amount":"[^"]*18,000"\}/)
    expect(within(age).getByRole('link', { name: /age\.notDue/ })).toHaveAttribute('href', '/finance/invoices?status=issued')
    expect(within(age).getByRole('link', { name: /age\.late30/ })).toHaveAttribute('href', '/finance/invoices?status=overdue')
    expect(within(age).getByRole('link', { name: /age\.over60/ })).toHaveAttribute('href', '/finance/accounts?chip=late')
  })

  it('says what was collected this year in one line, and draws no charts', () => {
    render(<Overview />)
    expect(screen.getByRole('progressbar', { name: /facts\.meter/ })).toHaveAttribute('aria-valuenow', '40')
    expect(screen.queryByRole('figure')).toBeNull()
  })

  it('offers the usual jobs', () => {
    render(<Overview />)
    const jobs = screen.getByRole('navigation', { name: 'overviewPage.home.jobs.label' })
    expect(within(jobs).getByRole('link', { name: 'overviewPage.home.jobs.take' })).toHaveAttribute('href', '/finance/payments/record')
    expect(within(jobs).getByRole('link', { name: 'overviewPage.home.jobs.bill' })).toHaveAttribute('href', '/finance/invoices/generate')
  })

  it('stacks the drawer before the calls on a phone', () => {
    h.phone = true
    render(<Overview />)
    const order = screen.getAllByRole('region').map((r) => r.getAttribute('aria-labelledby'))
    expect(order.indexOf('ov-drawer')).toBeLessThan(order.indexOf('ov-call'))
    expect(order.indexOf('ov-lead')).toBe(0)
  })

  it('waits with placeholders while the summary loads', () => {
    h.summary = waiting()
    render(<Overview />)
    expect(screen.getByRole('status', { name: 'overviewPage.home.loading' })).toBeInTheDocument()
    expect(screen.queryByText(/lead\.title/)).toBeNull()
  })

  it("says when the year's figures fail, keeps the jobs and today, and retries", () => {
    h.summary = failed()
    render(<Overview />)
    expect(screen.getByText('overviewPage.home.error.title')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'overviewPage.home.jobs.label' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'overviewPage.home.retry' }))
    expect(h.summary.refetch).toHaveBeenCalled()
  })

  it('says when the families to call fail, with a retry', () => {
    h.accounts = { items: [], isLoading: false, error: new Error('x'), refetch: vi.fn() }
    render(<Overview />)
    const calls = region('overviewPage.home.call.title')
    fireEvent.click(within(calls).getByRole('button', { name: 'overviewPage.home.retry' }))
    expect(h.accounts.refetch).toHaveBeenCalled()
  })

  it('a school that has billed nothing is asked to set up its fees', () => {
    h.summary = ok(summaryOf({ totalInvoiced: 0, totalCollected: 0 }))
    render(<Overview />)
    expect(screen.getByRole('heading', { name: 'overviewPage.home.setup.title' })).toBeInTheDocument()
    expect(screen.getByText('overviewPage.home.setup.canBody')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'overviewPage.home.setup.action' })).toHaveAttribute('href', '/finance/configuration/fee-structures')
  })

  it('someone who cannot set fees up is told who does', () => {
    h.manages = false
    h.summary = ok(summaryOf({ totalInvoiced: 0, totalCollected: 0 }))
    render(<Overview />)
    expect(screen.getByText('overviewPage.home.setup.otherBody')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'overviewPage.home.setup.action' })).toBeNull()
  })
})
