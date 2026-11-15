/**
 * The expanded row stays bounded: what is overdue, at most three things to
 * collect, then a link to the account for the rest.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup } from '@testing-library/react'
import type { Invoice, StudentAccount } from '@edforge/types'

const h = vi.hoisted(() => ({
  payables: { data: undefined as unknown, isLoading: false, isError: false, isSuccess: true, refetch: vi.fn() },
}))

vi.mock('@edforge/finance-services', () => ({
  PAYABLE_INVOICE_STATUSES: ['issued', 'partially_paid', 'overdue'],
  useStudentPayables: () => h.payables,
  useCurrentAcademicYear: () => ({ data: null }),
  useDownloadStatementPdf: () => ({ mutate: vi.fn(), isPending: false }),
  STATEMENT_PDF_MAX_LINES: 1000,
  StatementTooLongError: class extends Error {},
  useAccountStatement: () => ({ data: undefined }),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', dateFormat: 'MM/DD/YYYY', enableDualDateDisplay: false, locale: 'en-US' }),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to, params, search }: any) => (
    <a
      href={String(to)
        .replace('$studentId', params?.studentId ?? '')
        .replace('$invoiceId', params?.invoiceId ?? '')
        .concat(search?.studentId ? `?studentId=${search.studentId}` : '')}
    >
      {children}
    </a>
  ),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o?.count !== undefined ? `${k}:${o.count}` : k),
    i18n: { language: 'en' },
  }),
}))

vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => n.toFixed(2) }),
}))

import { AccountOwedPanel } from '../AccountOwedPanel'

const account: StudentAccount = {
  id: 'acc-1',
  studentId: 'stu-1',
  schoolId: 'school-a',
  studentName: 'Aarohi Jaiswal',
  balance: 9000,
  totalPaid: 0,
  lastPaymentDate: null,
  createdAt: '2026-05-12T00:00:00Z',
  updatedAt: '2026-11-12T00:00:00Z',
  openingBalance: 2000,
  openingBalanceRemaining: 2000,
}

function invoice(n: number, dueDate: string, amountDue: number): Invoice {
  return {
    id: `inv-${n}`,
    invoiceNumber: `INV-${n}`,
    studentId: 'stu-1',
    schoolId: 'school-a',
    status: 'issued',
    dueDate,
    amountDue,
    amountPaid: 0,
    grandTotal: amountDue,
    lineItems: [],
  } as unknown as Invoice
}

describe('AccountOwedPanel', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-12T10:00:00Z'))
    h.payables = {
      data: {
        openInvoices: [invoice(1, '2026-06-11', 3000), invoice(2, '2026-12-12', 1000), invoice(3, '2026-12-12', 1500), invoice(4, '2026-12-30', 1500)],
        previousBalanceRemaining: 2000,
      },
      isLoading: false,
      isError: false,
      isSuccess: true,
      refetch: vi.fn(),
    }
  })
  afterEach(() => {
    vi.useRealTimers()
    cleanup()
  })

  it('leads with what is overdue and shows only the next three to collect', () => {
    render(<AccountOwedPanel account={account} schoolId="school-a" />)

    expect(screen.getByText('studentAccount.row.lateSub:1')).toBeTruthy()
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('studentAccount.row.barLabel')
    expect(screen.getByText('INV-1').getAttribute('href')).toBe('/invoices/inv-1')
    expect(screen.getByText('INV-3')).toBeTruthy()
    expect(screen.queryByText('INV-4')).toBeNull()
    // Two left over: INV-4 and the previous balance, which Record Payment fills last.
    expect(screen.getByText('studentAccount.row.more:2').getAttribute('href')).toBe('/accounts/stu-1')
  })

  it('offers Record payment for the student and a way to the account', () => {
    render(<AccountOwedPanel account={account} schoolId="school-a" />)

    expect(screen.getByText('studentAccount.row.recordPayment').closest('a')?.getAttribute('href')).toBe(
      '/payments/record?studentId=stu-1',
    )
    expect(screen.getByText('studentAccount.row.openAccount').closest('a')?.getAttribute('href')).toBe('/accounts/stu-1')
  })

  it('says nothing is owed instead of offering a payment', () => {
    h.payables = { ...h.payables, data: { openInvoices: [], previousBalanceRemaining: 0 } }
    render(<AccountOwedPanel account={{ ...account, balance: 0, openingBalance: undefined }} schoolId="school-a" />)

    expect(screen.getByText('studentAccount.row.nothingOwed')).toBeTruthy()
    expect(screen.queryByText('studentAccount.row.recordPayment')).toBeNull()
  })

  it('says so when nothing open explains a balance due', () => {
    h.payables = { ...h.payables, data: { openInvoices: [], previousBalanceRemaining: 0 } }
    render(<AccountOwedPanel account={{ ...account, balance: 5000, openingBalance: undefined }} schoolId="school-a" />)

    expect(screen.getByText('studentAccount.owed.unexplained')).toBeTruthy()
    expect(screen.getByText('5000.00')).toBeTruthy()
    expect(screen.queryByText('studentAccount.row.nothingOwed')).toBeNull()
  })

  it('shows a credit as a credit', () => {
    h.payables = { ...h.payables, data: { openInvoices: [], previousBalanceRemaining: 0 } }
    render(<AccountOwedPanel account={{ ...account, balance: -500, openingBalance: undefined }} schoolId="school-a" />)

    expect(screen.getByText('studentAccount.row.inCredit')).toBeTruthy()
    expect(screen.getByText('500.00')).toBeTruthy()
  })

  it('keeps the actions when the open invoices fail to load', () => {
    h.payables = { ...h.payables, data: undefined, isError: true, isSuccess: false }
    render(<AccountOwedPanel account={account} schoolId="school-a" />)

    expect(screen.getByRole('alert').textContent).toContain('studentAccount.row.loadFailed')
    expect(screen.getByText('studentAccount.row.recordPayment')).toBeTruthy()
    expect(screen.getByText('studentAccount.statementPicker.short')).toBeTruthy()
  })
})
