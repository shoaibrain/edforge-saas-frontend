/** A parent with two children: the fees page opens what is owed, whichever child stands first. */
/// <reference types="@testing-library/jest-dom" />
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { Invoice } from '@edforge/types'

const SCHOOL = '22222222-2222-4222-8222-222222222222'
const at = vi.hoisted(() => ({ search: {} as { child?: string }, page: null as React.ReactNode }))
const server = vi.hoisted(() => ({ bills: new Map<string, unknown[]>(), fail: new Set<string>() }))

vi.mock('@tanstack/react-router', () => ({
  Outlet: () => at.page,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { pathname: '/parent-portal/fees', search: at.search } }),
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${Object.values(o).join(' ')}` : k), i18n: { language: 'en' } }),
}))
vi.mock('@edforge/types/use-currency', () => ({ useCurrency: () => ({ format: (n: number) => `NPR ${n}` }) }))
vi.mock('../../../lib/api', () => ({
  apiGet: () => Promise.resolve({ items: [{ studentId: 'a', firstName: 'Priya', lastName: 'Rai' }, { studentId: 'b', firstName: 'Aarav', lastName: 'Rai' }] }),
}))
vi.mock('../../../lib/shell-context', () => ({ useSettings: () => ({}), useOptionalShell: () => null }))
vi.mock('../../../stores/auth.store', () => ({
  useAuthStore: (select: (s: unknown) => unknown) => select({ user: { assignments: { [SCHOOL]: 'Parent' } } }),
}))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (select: (s: unknown) => unknown) => select({ activeSchoolId: SCHOOL }) }))
vi.mock('../../../hooks/usePayments', async () => {
  const { useInfiniteQuery } = await import('@tanstack/react-query')
  const { paymentKeys } = await import('@edforge/finance-services')
  return {
    useInvoices: (schoolId: string, { studentId }: { studentId: string }) => {
      const read = useInfiniteQuery({
        queryKey: paymentKeys.invoiceList(schoolId, { studentId }),
        queryFn: () => (server.fail.has(studentId) ? Promise.reject(new Error('down')) : Promise.resolve({ items: server.bills.get(studentId) ?? [], hasMore: false })),
        initialPageParam: undefined,
        getNextPageParam: () => undefined,
        retry: false,
      })
      return { data: read.data && { items: read.data.pages[0].items }, isLoading: read.isLoading, error: read.error, refetch: read.refetch }
    },
  }
})

import ParentPortalLayout from '../ParentPortalLayout'
import FeePaymentPage from '../FeePaymentPage'

const bill = (over: Partial<Invoice>) =>
  ({ id: 'i', invoiceNumber: 'INV-1', status: 'overdue', grandTotal: 800, subtotal: 800, taxTotal: 0, discountTotal: 0, amountPaid: 0, amountDue: 800, dueDate: '2020-01-30', issuedDate: '2020-01-01', lineItems: [{ id: 'l', description: 'Tuition', total: 800 }], ...over }) as Invoice
const PAID = bill({ id: 'paid', status: 'paid', amountPaid: 800, amountDue: 0 })

function open() {
  at.page = <FeePaymentPage />
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <ParentPortalLayout />
    </QueryClientProvider>,
  )
}
const shown = () => screen.getByRole('button', { expanded: false }).textContent

beforeEach(() => {
  at.search = {}
  server.bills = new Map()
  server.fail = new Set()
})
afterEach(cleanup)

describe('a parent’s fees with two children', () => {
  it('opens on the child who owes, not the first child', async () => {
    server.bills.set('a', [PAID])
    server.bills.set('b', [bill({})])
    open()
    await vi.waitFor(() => expect(shown()).toContain('Aarav'))
    expect(screen.queryByText(/familyFees\.forNames/)).not.toBeInTheDocument()
  })

  it('keeps the child the address names and says what the other owes', async () => {
    at.search = { child: 'a' }
    server.bills.set('a', [PAID])
    server.bills.set('b', [bill({})])
    open()
    expect(await screen.findByText('familyFees.forNames NPR 800 Aarav')).toBeInTheDocument()
    expect(screen.getByText(/familyFees\.lateHead Aarav Tuition/)).toBeInTheDocument()
    expect(shown()).toContain('Priya')
    fireEvent.click(screen.getByRole('button', { name: 'familyFees.seeBills Aarav' }))
    expect(shown()).toContain('Aarav')
  })

  it('adds up both children when both owe, and leaves the parent’s pick alone', async () => {
    server.bills.set('a', [bill({ id: 'x', amountDue: 500, dueDate: '2020-02-28' })])
    server.bills.set('b', [bill({})])
    open()
    expect(await screen.findByText('familyFees.forNames NPR 1300 PriyafamilyToday.andAarav')).toBeInTheDocument()
    expect(shown()).toContain('Priya')
    fireEvent.click(screen.getByRole('button', { name: 'familyFees.seeBills Aarav' }))
    expect(shown()).toContain('Aarav')
    fireEvent.click(screen.getByRole('button', { name: 'familyFees.seeBills Priya' }))
    expect(shown()).toContain('Priya')
  })

  it('says so when the other child’s bills could not be read, never that nothing is owed there', async () => {
    server.bills.set('a', [PAID])
    server.fail.add('b')
    open()
    expect(await screen.findByText('familyFees.unreachable')).toBeInTheDocument()
    expect(shown()).toContain('Priya')
  })
})
