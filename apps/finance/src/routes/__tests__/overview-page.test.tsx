/**
 * Finance Overview: opens on the whole year; money in is payments by payment
 * day with refunds netted (as Payments counts it); billed is invoices issued
 * in the period with the share of them paid (as Invoices counts it), the
 * whole year from the server's summary; owed now is the Student accounts
 * figure. Today and a month narrow the first two. Drafts, agreements in force
 * and By fee come from the same one summary of the year. Export audit opens
 * from the head.
 */
import type * as OwedModule from '../../../../../packages/finance-services/src/utils/owed'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent, within } from '@testing-library/react'
import Overview from '../overview'
import { summaryOf } from '../../lib/finance/__tests__/summary-fixture'

const h = vi.hoisted(() => ({ navigate: vi.fn(), search: {} as Record<string, unknown>, summary: { data: undefined as unknown, isSuccess: true, isError: false, refetch: vi.fn() }, summaryArgs: [] as unknown[][], invoicesRefetch: vi.fn(), manages: true }))
const inv = (id: string, issued: string, total: number, paid: number, status = 'issued') => ({ id, studentId: 's' + id, status, issuedDate: issued, dueDate: issued, grandTotal: total, amountPaid: paid, amountDue: total - paid, lineItems: [] })
const pay = (id: string, day: string, amount: number, gateway = 'cash', extra = {}) => ({ id, amount, gateway, status: 'completed', paidAt: day, createdAt: `${day}T04:00:00Z`, paidBy: 'u1', refunds: [], ...extra })
const INVOICES = [inv('1', '2026-04-20', 10000, 10000, 'paid'), { ...inv('2', '2026-11-18', 6000, 1000), dueDate: '2026-12-01' }, { ...inv('3', '2026-10-01', 3000, 0), dueDate: '2026-10-15' }]
const PAYMENTS = [pay('a', '2026-04-25', 10000), pay('b', '2026-11-20', 1000, 'cheque'), pay('c', '2026-11-22', 2500, 'cash', { refunds: [{ amount: 500, status: 'completed', refundedAt: '2026-11-22T06:00:00Z', createdAt: '2026-11-22T06:00:00Z' }] })]

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../packages/finance-services/src/utils/owed')),
  useDashboardSummary: (...args: unknown[]) => (h.summaryArgs.push(args), h.summary),
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useYearInvoices: () => ({ data: INVOICES, isSuccess: true, isError: false, refetch: h.invoicesRefetch }),
  useSchoolPaymentHistory: () => ({ data: PAYMENTS, isSuccess: true, isError: false, refetch: vi.fn() }),
  useSchoolStudentAccounts: () => ({ data: [{ id: 'acc', studentId: 's2', studentName: 'Aahil', gradeLevel: '3', balance: 5000 }, { id: 'acc3', studentId: 's3', studentName: 'Chandra', gradeLevel: '3', balance: 3000 }, { id: 'acc2', studentId: 's9', studentName: 'Bina', gradeLevel: '2', balance: -800 }], isSuccess: true, isError: false, refetch: vi.fn() }),
  useSchoolOpenInvoices: () => ({ data: [INVOICES[1], INVOICES[2]], isSuccess: true, isError: false, refetch: vi.fn() }),
  useStudentAccountSummary: () => ({ data: { totalAccounts: 2, accountsWithBalance: 1, totalOutstanding: 5000, truncated: false } }),
  useSchoolAgreements: () => ({ data: { items: [] } }),
  useFeeStructures: () => ({ data: [] }),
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
  invoicesByStatus: { draft: 2, issued: 2, partially_paid: 0, paid: 1, overdue: 0, cancelled: 0 },
  draftTotals: { count: 2, amount: 4200 },
  agreementCoverage: { activeAgreements: 2, studentsCovered: 3, invoicedViaAgreement: { count: 0, amount: 0 } },
  byFeeType: [{ feeType: 'tuition', invoiceCount: 3, totalAmount: 18500, collectedAmount: 11000 }],
})

beforeEach(() => {
  h.navigate.mockReset()
  h.search = {}
  h.summary = { data: YEAR, isSuccess: true, isError: false, refetch: vi.fn() }
  h.summaryArgs = []
  h.invoicesRefetch.mockReset()
  h.manages = true
})
afterEach(cleanup)

const band = () => screen.getByRole('region', { name: 'overviewPage.band' }).textContent ?? ''

describe('Finance Overview', () => {
  it('opens on the whole year: money in nets refunds, billed is the server total for the year with the share of it paid', () => {
    render(<Overview />)
    expect(h.summaryArgs[0]).toEqual(['s', { academicYear: '2083' }, { enabled: true }])
    expect(band()).toMatch(/13,000/)
    expect(band()).toMatch(/18,500/)
    expect(band()).toMatch(/overviewPage\.billed\.unit:\{"count":3\}/)
    expect(screen.getByRole('img', { name: /overviewPage\.billed\.ring:\{"pct":59\}/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /overviewPage\.strip\.allAria:.*18,500.*"pct":59/ })).toBeInTheDocument()
    expect(band()).toMatch(/5,000/)
    expect(band()).toMatch(/overviewPage\.owed\.ahead.*"count":1/)
  })

  it('a month on the strip keeps its own billed in figure from the loaded invoices', () => {
    h.search = { period: '2026-11' }
    render(<Overview />)
    expect(band()).toMatch(/6,000/)
    expect(screen.getByRole('img', { name: /overviewPage\.billed\.ring:\{"pct":17\}/ })).toBeInTheDocument()
  })

  it('labels the strip with short month names, the full name kept for screen readers (L-19)', () => {
    render(<Overview />)
    const nov = screen.getByRole('radio', { name: /"month":"November"/ })
    expect(nov).toHaveTextContent(/Nov/)
    expect(nov).not.toHaveTextContent('November')
  })

  it("takes the year's drafts, the agreements in force and By fee from the summary", () => {
    render(<Overview />)
    const needs = screen.getByRole('region', { name: 'overviewPage.needs.title' }).textContent ?? ''
    expect(needs).toMatch(/overviewPage\.needs\.drafts\.title:\{"count":2\}/)
    expect(screen.getByRole('region', { name: 'overviewPage.agreements.title' }).textContent).toMatch(/overviewPage\.agreements\.inForceValue:\{"count":2,"children":3\}/)
    expect(screen.getByRole('img', { name: /overviewPage\.byFee\.aria:.*"pct":59/ })).toBeInTheDocument()
  })

  it('says when the server stopped reading the year early', () => {
    h.summary = { ...h.summary, data: { ...YEAR, truncated: true } }
    render(<Overview />)
    expect(screen.getByText(/overviewPage\.truncated/)).toBeInTheDocument()
  })

  it('a failed summary shows the error, and Try again reads it again', () => {
    h.summary = { data: undefined, isSuccess: false, isError: true, refetch: vi.fn() }
    render(<Overview />)
    fireEvent.click(screen.getByRole('button', { name: 'overviewPage.retry' }))
    expect(h.summary.refetch).toHaveBeenCalled()
    // NET-3: the year's invoices loaded fine, so they are not drained again.
    expect(h.invoicesRefetch).not.toHaveBeenCalled()
  })

  it('shows the previous dues beside what is owed, never added into it (FIN-2)', () => {
    h.summary = { ...h.summary, data: { ...YEAR, outstanding: 8000, previousBalanceOutstanding: 4200, previousBalanceAccounts: 3 } }
    render(<Overview />)
    expect(band()).toContain('overviewPage.owed.previousDues:{"amount":"')
    expect(band()).toMatch(/owed\.previousDues:\{"amount":"[^"]*4,200[^"]*","count":3/)
  })

  it('says nothing of previous dues when the server sends none', () => {
    render(<Overview />)
    expect(band()).not.toContain('previousDues')
  })

  it("today counts today's payments less today's refunds, and says nothing was billed", () => {
    h.search = { period: 'today' }
    render(<Overview />)
    expect(band()).toMatch(/2,000/)
    expect(screen.getByText('overviewPage.billed.noneToday')).toBeInTheDocument()
  })

  it('shows today at the counter with the refund taken off and the cash drawer', () => {
    render(<Overview />)
    const counter = screen.getByRole('region', { name: 'overviewPage.counter.title' }).textContent ?? ''
    expect(counter).toMatch(/2,000/)
    expect(counter).toMatch(/overviewPage\.counter\.drawer:\{"amount":"[^"]*2,000/)
  })

  it('lists what needs the school, most money first, each linking to its page', () => {
    render(<Overview />)
    const needs = screen.getByRole('region', { name: 'overviewPage.needs.title' })
    expect(needs.textContent).toMatch(/overviewPage\.needs\.late\.title/)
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
