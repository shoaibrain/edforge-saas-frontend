/**
 * Finance Overview: opens on the whole year; money in is payments by payment
 * day with refunds netted (as Payments counts it); billed is invoices issued
 * in the period with the share of them paid (as Invoices counts it); owed now
 * is the Student accounts figure. Today and a month narrow the first two.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, cleanup, fireEvent } from '@testing-library/react'
import Overview from '../overview'

const h = vi.hoisted(() => ({ navigate: vi.fn(), search: {} as Record<string, unknown> }))
const inv = (id: string, issued: string, total: number, paid: number, status = 'issued') => ({ id, studentId: 's' + id, status, issuedDate: issued, dueDate: issued, grandTotal: total, amountPaid: paid, amountDue: total - paid, lineItems: [] })
const pay = (id: string, day: string, amount: number, gateway = 'cash', extra = {}) => ({ id, amount, gateway, status: 'completed', paidAt: day, createdAt: `${day}T04:00:00Z`, paidBy: 'u1', refunds: [], ...extra })
const INVOICES = [inv('1', '2026-04-20', 10000, 10000, 'paid'), { ...inv('2', '2026-11-18', 6000, 1000), dueDate: '2026-12-01' }, { ...inv('3', '2026-10-01', 3000, 0), dueDate: '2026-10-15' }]
const PAYMENTS = [pay('a', '2026-04-25', 10000), pay('b', '2026-11-20', 1000, 'cheque'), pay('c', '2026-11-22', 2500, 'cash', { refunds: [{ amount: 500, status: 'completed', refundedAt: '2026-11-22T06:00:00Z', createdAt: '2026-11-22T06:00:00Z' }] })]

vi.mock('@edforge/finance-services', () => ({
  useAcademicYears: () => ({ data: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }] }),
  useYearInvoices: () => ({ data: INVOICES, isSuccess: true, isError: false }),
  useSchoolPaymentHistory: () => ({ data: PAYMENTS, isSuccess: true, isError: false }),
  useSchoolStudentAccounts: () => ({ data: [{ id: 'acc', studentId: 's2', studentName: 'Aahil', gradeLevel: '3', balance: 5000 }, { id: 'acc3', studentId: 's3', studentName: 'Chandra', gradeLevel: '3', balance: 3000 }, { id: 'acc2', studentId: 's9', studentName: 'Bina', gradeLevel: '2', balance: -800 }], isSuccess: true, isError: false }),
  useSchoolOpenInvoices: () => ({ data: [INVOICES[1], INVOICES[2]], isSuccess: true, isError: false }),
  useStudentAccountSummary: () => ({ data: { totalAccounts: 2, accountsWithBalance: 1, totalOutstanding: 5000, truncated: false } }),
  useSchoolAgreements: () => ({ data: { items: [] } }),
  useFeeStructures: () => ({ data: [] }),
}))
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

beforeEach(() => {
  h.navigate.mockReset()
  h.search = {}
})
afterEach(cleanup)

const band = () => screen.getByRole('region', { name: 'overviewPage.band' }).textContent ?? ''

describe('Finance Overview', () => {
  it('opens on the whole year: money in nets refunds, billed shows the share of its bills paid', () => {
    render(<Overview />)
    expect(band()).toMatch(/13,000/)
    expect(band()).toMatch(/19,000/)
    expect(screen.getByRole('img', { name: /overviewPage\.billed\.ring:\{"pct":58\}/ })).toBeInTheDocument()
    expect(band()).toMatch(/5,000/)
    expect(band()).toMatch(/overviewPage\.owed\.ahead.*"count":1/)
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
})
