/**
 * FIN-1.10: the parent's fee page reads invoices and nothing more. Online
 * payments are off in V1 and the Parent role holds billing:view only, so no
 * Pay action is offered in the list or on an invoice.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render as renderPage, screen, cleanup, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import type { Invoice } from '@edforge/types'
import FeePaymentPage from '../FeePaymentPage'

const useInvoices = vi.fn()
// An enabled gateway: before FIN-1.10 this alone made the page offer Pay.
const useEnabledGateways = vi.fn(() => ({ data: [{ gateway: 'khalti', displayName: 'Khalti' }] }))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
}))
vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => String(n) }),
}))
vi.mock('../../../lib/shell-context', () => ({ useSettings: () => ({}) }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (select: (s: { activeSchoolId: string }) => unknown) => select({ activeSchoolId: 'school-1' }),
}))
const portal = vi.hoisted(() => ({ children: [] as { studentId: string }[] }))
vi.mock('../ParentPortalLayout', () => ({
  useParentPortal: () => ({ activeChild: { studentId: 'stu-1', firstName: 'Aarav' }, children: portal.children }),
}))
vi.mock('@edforge/finance-services', async (original) => ({
  ...(await original<typeof FinanceServices>()),
  useEnabledGateways: () => useEnabledGateways(),
}))
vi.mock('../../../hooks/usePayments', () => ({
  useInvoices: (...args: unknown[]) => useInvoices(...args),
}))

const invoice = (id: string, status: Invoice['status']): Invoice =>
  ({
    id,
    invoiceNumber: id.toUpperCase(),
    status,
    grandTotal: 4100,
    amountPaid: 0,
    amountDue: 4100,
    subtotal: 4100,
    taxTotal: 0,
    discountTotal: 0,
    dueDate: '2099-01-01',
    issuedDate: '2026-11-01',
    lineItems: [],
  }) as unknown as Invoice

const render = (page: React.ReactElement) => renderPage(<QueryClientProvider client={new QueryClient()}>{page}</QueryClientProvider>)

afterEach(cleanup)

describe('FeePaymentPage (parent)', () => {
  it('lists the child invoices with no Pay action', () => {
    useInvoices.mockReturnValue({
      data: { items: [invoice('inv-issued', 'issued'), invoice('inv-part', 'partially_paid')] },
      isLoading: false,
      error: null,
    })
    render(<FeePaymentPage />)

    expect(useInvoices).toHaveBeenCalledWith('school-1', { studentId: 'stu-1' })
    expect(screen.getAllByText('INV-ISSUED').length).toBeGreaterThan(0)
    expect(screen.queryAllByRole('button', { name: 'Pay' })).toHaveLength(0)
    expect(useEnabledGateways).not.toHaveBeenCalled()
  })

  it('reads each sibling’s bills too, so the figure on Fees counts every child', () => {
    portal.children = [{ studentId: 'stu-1' }, { studentId: 'stu-2' }]
    useInvoices.mockClear()
    useInvoices.mockReturnValue({ data: { items: [] }, isLoading: false, error: null })
    render(<FeePaymentPage />)

    expect([...new Set(useInvoices.mock.calls.map((c) => c[1].studentId))].sort()).toEqual(['stu-1', 'stu-2'])
    portal.children = []
  })

  it('an owed invoice says to pay at the school office and offers no Pay now button', () => {
    useInvoices.mockReturnValue({
      data: { items: [invoice('inv-issued', 'issued')] },
      isLoading: false,
      error: null,
    })
    render(<FeePaymentPage />)

    fireEvent.click(screen.getAllByRole('button', { name: /INV-ISSUED/ })[0])

    expect(screen.getByText('parent.payAtSchool')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /actions\.payNow/ })).toBeNull()
  })

  it('never reads as nothing owed when the bills did not arrive', () => {
    const refetch = vi.fn()
    useInvoices.mockReturnValue({ data: undefined, isLoading: false, error: new Error('offline'), refetch })
    render(<FeePaymentPage />)

    expect(screen.queryByText('empty.noData')).toBeNull()
    expect(screen.queryByText('stats.invoicesPaid')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalled()
  })
})
