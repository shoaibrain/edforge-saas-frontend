/// <reference types="@testing-library/jest-dom" />
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import type * as Ui from '@edforge/ui'
import type { Invoice, Payment } from '@edforge/types'

const SCHOOL = 'school-1'
const server = vi.hoisted(() => ({ bills: new Map<string, unknown[]>(), billsFail: false, payments: [] as unknown[], statements: [] as unknown[], receipts: new Map<string, unknown>(), byBill: new Map<string, unknown[]>(), opened: [] as unknown[] }))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k} ${Object.values(o).join(' ')}` : k), i18n: { language: 'en' } }),
}))
const money = vi.hoisted(() => ({ currencyConfigured: true }))
const school = vi.hoisted(() => ({ timezone: 'UTC' }))
const device = vi.hoisted(() => ({ phone: false }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<typeof Ui>()), useIsPhone: () => device.phone }))
vi.mock('@edforge/identity-services', () => ({ useSchoolBranding: () => ({ data: undefined }) }))
vi.mock('@edforge/abac', () => ({ useFinanceFlag: () => false }))
vi.mock('@edforge/config/dock-place', () => ({ useFramePage: () => {} }))
vi.mock('../../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: school.timezone, currency: 'USD', ...money }) }))
vi.mock('../../../../hooks/useSchoolChoices', () => ({ useSchoolChoices: () => ({ schools: [{ id: SCHOOL }], activeSchool: { name: 'Alder Ridge School' }, isLoading: false }) }))
vi.mock('../../PageTitle', () => ({ PageTitle: ({ title, line }: { title: React.ReactNode; line?: React.ReactNode }) => <header><h1>{title}</h1>{line}</header> }))
vi.mock('../../today/useParentToday', () => ({
  useMyChildren: () => ({ children: [{ studentId: 'a', firstName: 'Ethan', lastName: 'Carter', gradeLevel: '8' }], isLoading: false, error: null, refetch: () => {} }),
}))
vi.mock('../../../../hooks/useAllStudentInvoices', async () => {
  const { useInfiniteQuery } = await import('@tanstack/react-query')
  const { paymentKeys } = await import('@edforge/finance-services')
  return {
    useAllStudentInvoices: (schoolId: string, studentId: string) =>
      useInfiniteQuery({
        queryKey: paymentKeys.invoiceList(schoolId, { studentId }),
        queryFn: () => (server.billsFail ? Promise.reject(new Error('down')) : Promise.resolve({ items: server.bills.get(studentId) ?? [], hasMore: false })),
        initialPageParam: undefined,
        getNextPageParam: () => undefined,
        retry: false,
      }),
  }
})
vi.mock('@edforge/finance-services', async (original) => ({
  ...(await original<typeof FinanceServices>()),
  getInvoicePayments: (_school: string, bill: string) => Promise.resolve(server.byBill.get(bill) ?? server.payments),
  useDownloadReceiptPdf: () => ({ mutate: (vars: unknown) => server.opened.push(vars) }),
  useDownloadStatementPdf: () => ({ mutate: (vars: unknown) => server.statements.push(vars) }),
  usePaymentReceipt: (paymentId: string) => ({ data: server.receipts.get(paymentId), isLoading: false }),
}))

import { FeesPage } from '../FeesPage'

const invoice = (over: Partial<Invoice>) =>
  ({ id: 'i1', studentAccountId: 'acc', status: 'issued', amountDue: 4500, amountPaid: 0, dueDate: '2020-01-30', lineItems: [{ id: 'l', description: 'January tuition', total: 4500 }], ...over }) as Invoice

function open() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <FeesPage schoolId={SCHOOL} />
    </QueryClientProvider>,
  )
  return client
}

afterEach(cleanup)
beforeEach(() => {
  server.bills = new Map()
  server.billsFail = false
  money.currencyConfigured = true
  server.payments = []
  server.byBill = new Map()
  server.opened = []
  server.statements = []
  server.receipts = new Map()
  device.phone = false
})

describe('a parent’s Fees', () => {
  it('says what is owed and to pay at the office, with no Pay button while online payment is off', async () => {
    server.bills.set('a', [invoice({})])
    open()
    expect(await screen.findByText(/familyFees\.forNames \$4,500 Ethan/)).toBeInTheDocument()
    expect(screen.getByText(/parent\.payAtSchool/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /familyFees\.pay / })).not.toBeInTheDocument()
    expect(screen.queryByText('familyFees.payPart')).not.toBeInTheDocument()
  })

  it('lists the receipt of a paid bill and says nothing is owed', async () => {
    device.phone = true
    server.bills.set('a', [invoice({ status: 'paid', amountDue: 0, amountPaid: 4500 })])
    server.payments = [{ id: 'p', receiptNumber: 'R-1', amount: 4500, paidAt: '2020-01-28T10:00:00Z', gateway: 'cash', status: 'completed' } as Payment]
    open()
    expect(await screen.findByText('familyFees.nothing')).toBeInTheDocument()
    fireEvent.click(await screen.findByRole('button', { name: /\$4,500.*familyFees\.receiptLine Ethan/ }))
    expect(server.opened).toEqual([{ paymentId: 'p', schoolId: SCHOOL, receiptNumber: 'R-1' }])
  })

  it('on a wide screen, shows the chosen receipt beside the list and opens it from there', async () => {
    server.bills.set('a', [invoice({ status: 'paid', amountDue: 0, amountPaid: 4500 })])
    server.payments = [
      { id: 'p1', receiptNumber: 'R-1', amount: 4000, paidAt: '2020-01-28T10:00:00Z', gateway: 'cash', status: 'completed' },
      { id: 'p2', receiptNumber: 'R-2', amount: 500, paidAt: '2020-01-20T10:00:00Z', gateway: 'cash', status: 'completed' },
    ] as Payment[]
    server.receipts.set('p2', { paymentId: 'p2', receiptNumber: 'R-2', schoolName: 'Alder Ridge School', amount: 500, currency: 'USD', lineItems: [{ description: 'Lab fee', total: 500 }] })
    open()
    fireEvent.click(await screen.findByRole('button', { name: /\$500.*familyFees\.receiptLine/ }))
    expect(server.opened).toEqual([])
    expect(screen.getByText('Lab fee')).toBeInTheDocument()
    expect(screen.getByText(/Five hundred dollars/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'familyFees.openAmount $500' }))
    expect(server.opened).toEqual([{ paymentId: 'p2', schoolId: SCHOOL, receiptNumber: 'R-2' }])
  })

  it('asks for a child’s statement from the first of last month to today, the dates its row says', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2027-02-10T12:00:00Z'))
    server.bills.set('a', [invoice({})])
    open()
    fireEvent.click(await screen.findByRole('button', { name: /familyFees\.statement.*familyFees\.period Jan 1 Feb 10/ }))
    expect(server.statements).toEqual([{ schoolId: SCHOOL, accountId: 'acc', from: '2027-01-01', to: '2027-02-10', studentName: 'Ethan' }])
    vi.useRealTimers()
  })

  it('keeps the figures when a later read fails, and no longer calls them current', async () => {
    server.bills.set('a', [invoice({})])
    const client = open()
    expect(await screen.findByText(/familyFees\.forNames/)).toBeInTheDocument()
    server.billsFail = true
    await act(() => client.refetchQueries())
    expect(await screen.findByRole('alert')).toHaveTextContent('familyFees.unreachable')
    expect(screen.getByText(/familyFees\.forNames/)).toBeInTheDocument()
    expect(screen.queryByText(/fresh\.asOf/)).not.toBeInTheDocument()
  })

  it('dates a receipt saved with only its day on that day, at a school west of UTC', async () => {
    school.timezone = 'America/Denver'
    server.bills.set('a', [invoice({ status: 'paid', amountDue: 0, amountPaid: 4500 })])
    server.payments = [{ id: 'p', receiptNumber: 'R-1', amount: 4500, paidAt: '2020-01-28', gateway: 'cash', status: 'completed' } as Payment]
    open()
    expect(await screen.findByRole('button', { name: /Jan 28/ })).toBeInTheDocument()
    school.timezone = 'UTC'
  })

  it('reaches every receipt through All, past the first year of bills', async () => {
    const months = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2019, i, 28)).toISOString().slice(0, 10))
    server.bills.set('a', months.map((due, i) => invoice({ id: `b${i}`, status: 'paid', amountDue: 0, amountPaid: 100 + i, dueDate: due })))
    months.forEach((due, i) => server.byBill.set(`b${i}`, [{ id: `p${i}`, receiptNumber: `R-${i}`, amount: 100 + i, paidAt: `${due}T10:00:00Z`, gateway: 'cash', status: 'completed' }]))
    open()
    fireEvent.click(await screen.findByRole('link', { name: 'familyFees.allLabel' }))
    // The oldest bill's receipt, which is not among the twelve read at first.
    expect(await screen.findByRole('button', { name: /\$100.*familyFees\.receiptLine/ })).toBeInTheDocument()
  })

  it('shows no symbol, never a guessed one, when neither the school nor the bill says the currency', async () => {
    money.currencyConfigured = false
    server.bills.set('a', [invoice({ currency: undefined })])
    open()
    expect(await screen.findByText(/familyFees\.forNames 4,500 Ethan/)).toBeInTheDocument()
    expect(document.body.textContent).not.toContain('$')
  })

  it('says there are no bills rather than that everything is paid', async () => {
    open()
    expect(await screen.findByText('familyFees.noBills')).toBeInTheDocument()
    expect(screen.queryByText('familyFees.nothing')).not.toBeInTheDocument()
  })

  it('says the school can’t be reached when the bills don’t load, never that nothing is owed', async () => {
    server.billsFail = true
    open()
    expect(await screen.findByText('familyFees.unreachable')).toBeInTheDocument()
    expect(screen.queryByText('familyFees.nothing')).not.toBeInTheDocument()
    expect(screen.queryByText('familyFees.noBills')).not.toBeInTheDocument()
  })
})
