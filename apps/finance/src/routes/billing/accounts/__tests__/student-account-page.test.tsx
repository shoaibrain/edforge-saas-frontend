/**
 * The student account page: who, what is owed, and the ledger for a period —
 * newest first, with links where the reference is certain.
 */
import type * as OwedModule from '../../../../../../../packages/finance-services/src/utils/owed'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'
import type { AccountStatement, Invoice, StudentAccount } from '@edforge/types'

const h = vi.hoisted(() => ({
  yearFailed: false,
  accounts: [] as unknown[],
  invoices: [] as unknown[],
  statement: undefined as unknown,
  search: {} as { tab?: string },
  carried: undefined as string | undefined,
  statementParams: [] as unknown[],
  timezone: undefined as string | undefined,
  student: {} as { data?: unknown; isLoading?: boolean; isError?: boolean; error?: unknown },
}))

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../../packages/finance-services/src/utils/owed')),
  PAYABLE_INVOICE_STATUSES: ['issued', 'partially_paid', 'overdue'],
  useStudentAccounts: () => ({ data: h.accounts, isLoading: false, error: null, refetch: vi.fn() }),
  useStudentInvoiceHistory: () => ({ data: h.invoices, isLoading: false, isError: false, isSuccess: true, refetch: vi.fn() }),
  useCurrentAcademicYear: () => (h.yearFailed ? { data: undefined, isError: true, refetch: vi.fn() } : { data: null }),
  useStudentFeeAssignments: () => ({ data: [], isLoading: false, isError: false }),
  useBulkFeeAssignments: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useEndFeeAssignment: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useAccountStatement: (_s: string, _a: string, params: unknown) => {
    h.statementParams.push(params)
    return { data: h.statement, isLoading: false, isError: false, refetch: vi.fn() }
  },
  useDownloadStatementPdf: () => ({ mutate: vi.fn(), isPending: false }),
  useStudentAgreementSummary: () => ({ data: undefined }),
  useStudentAgreements: () => ({ data: [], isLoading: false, isError: false }),
  useStudentCreditNotes: () => ({ data: { items: [], complete: true }, isLoading: false, isError: false }),
  useFeeStructures: () => ({ data: [] }),
  useStudentFamily: () => ({ data: { family: null, siblings: [] } }),
  useStudent: () => h.student,
  useFamilySummary: () => ({ data: undefined }),
  useSetOpeningBalance: () => ({ mutateAsync: vi.fn(), isPending: false }),
  STATEMENT_PDF_MAX_LINES: 1000,
  StatementTooLongError: class extends Error {},
}))

vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => true, usePermission: () => true, useFinanceFlag: () => false, usePersonas: () => ['admin'] }))

vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-a' }),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({
    timezone: h.timezone,
    currency: 'NPR',
    calendarSystem: 'gregorian',
    dateFormat: 'MM/DD/YYYY',
    enableDualDateDisplay: false,
    locale: 'en-US',
  }),
}))

vi.mock('@tanstack/react-router', () => ({
  useParams: () => ({ studentId: 'stu-1' }),
  useSearch: () => h.search,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { state: { studentName: h.carried } } }),
  useNavigate: () => vi.fn(),
  Link: ({ children, to, params, className }: any) => (
    <a
      className={className}
      href={String(to)
        .replace('$studentId', params?.studentId ?? '')
        .replace('$invoiceId', params?.invoiceId ?? '')
        .replace('$paymentId', params?.paymentId ?? '')}
    >
      {children}
    </a>
  ),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) =>
      o?.count !== undefined ? `${k}:${o.count}` : o?.total !== undefined ? `${k}:${o.shown}/${o.total}` : k,
    i18n: { language: 'en' },
  }),
}))

vi.mock('@edforge/types/use-currency', async (importActual) => ({
  ...(await importActual<object>()),
  useCurrency: () => ({ format: (n: number) => n.toFixed(2), formatCompact: (n: number) => String(n) }),
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import StudentAccountPage from '../$studentId'

const ACCOUNT: StudentAccount = {
  id: 'acc-1',
  studentId: 'stu-1',
  schoolId: 'school-a',
  studentName: 'Aarohi Jaiswal',
  studentFullName: 'Aarohi Kumari Jaiswal',
  gradeLevel: '1',
  balance: 21500,
  totalPaid: 2000,
  lastPaymentDate: '2026-11-12',
  createdAt: '2026-05-12T00:00:00Z',
  updatedAt: '2026-11-12T00:00:00Z',
  openingBalance: 2000,
  openingBalanceRemaining: 2000,
  openingBalanceAsOf: '2026-10-29',
  openingBalanceNote: 'Previous due',
}

const INVOICES = [
  { id: 'inv-29', invoiceNumber: 'INV-0029', studentId: 'stu-1', studentName: 'Aarohi Jaiswal', schoolId: 'school-a', status: 'overdue', dueDate: '2026-06-11', grandTotal: 20000, amountPaid: 500, amountDue: 19500, lineItems: [{ description: 'Annual Fee' }] },
  { id: 'inv-85', invoiceNumber: 'INV-0085', studentId: 'stu-1', studentName: 'Aarohi Jaiswal', schoolId: 'school-a', status: 'paid', dueDate: '2026-12-12', grandTotal: 2000, amountPaid: 2000, amountDue: 0, lineItems: [] },
  { id: 'inv-87', invoiceNumber: 'INV-0087', studentId: 'stu-1', studentName: 'Aarohi Jaiswal', schoolId: 'school-a', status: 'draft', dueDate: '2026-12-12', grandTotal: 2000, amountPaid: 0, amountDue: 2000, lineItems: [] },
] as unknown as Invoice[]

const STATEMENT: AccountStatement = {
  accountId: 'acc-1',
  studentId: 'stu-1',
  schoolId: 'school-a',
  studentName: 'Aarohi Jaiswal',
  currency: 'NPR',
  periodFrom: '2026-11-01',
  periodTo: '2026-11-12',
  previousBalance: 21500,
  lines: [
    { entryId: 'e1', date: '2026-11-11', entryType: 'invoice', referenceId: 'inv-85', description: 'Invoice INV-0085 issued', debit: 2000, credit: 0, balance: 23500, createdAt: 'a' },
    { entryId: 'e2', date: '2026-11-12', entryType: 'payment', referenceId: 'pay-81', description: 'Payment RCP-0081 via cash → invoice INV-0085', debit: 0, credit: 2000, balance: 21500, createdAt: 'b' },
  ],
  periodCharges: 2000,
  periodPayments: 2000,
  closingBalance: 21500,
  truncated: false,
  generatedAt: '2026-11-12T00:00:00Z',
}

describe('StudentAccountPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-11-12T10:00:00'))
    h.accounts = [ACCOUNT]
    h.invoices = INVOICES
    h.statement = STATEMENT
    h.search = {}
    h.carried = undefined
    h.statementParams = []
    h.timezone = undefined
    h.student = { data: { studentId: 'stu-1', firstName: 'Ritesh', lastName: 'Karki' }, isLoading: false, isError: false, error: null }
  })
  afterEach(() => {
    vi.useRealTimers()
    cleanup()
  })

  it('names the student and links their profile', () => {
    render(<StudentAccountPage />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Aarohi Kumari Jaiswal')
    expect(screen.getAllByText('studentAccount.page.studentProfile')[0].closest('a')?.getAttribute('href')).toBe(
      '/academics/students/stu-1',
    )
  })

  it('lists what is owed: open invoices, then the previous balance, and not drafts or paid ones', () => {
    render(<StudentAccountPage />)
    const owed = screen.getByRole('region', { name: 'studentAccount.owed.title' })
    expect(within(owed).getByText('INV-0029').getAttribute('href')).toBe('/invoices/inv-29')
    expect(within(owed).getByText('studentAccount.owed.previousBalance')).toBeTruthy()
    expect(within(owed).queryByText('INV-0087')).toBeNull()
    expect(within(owed).queryByText('INV-0085')).toBeNull()
    expect(within(owed).getByText('19500.00')).toBeTruthy()
  })

  it('shows the last three months oldest first from the balance brought forward, with each paper linked', () => {
    render(<StudentAccountPage />)
    expect(h.statementParams[0]).toEqual({ from: '2026-08-01', to: '2026-11-12' })
    // Oldest first, ending on the balance.
    const titles = screen.getAllByRole('row').slice(1).map((row) => (row as HTMLTableRowElement).cells[1]!.textContent)
    expect(titles[0]).toBe('studentAccount.ledger.broughtForward')
    expect(titles[1]).toContain('studentAccount.ledger.kinds.invoice')
    expect(titles[2]).toContain('studentAccount.ledger.paidBy')
    const receipt = screen.getByRole('link', { name: 'RCP-0081' })
    expect(receipt.getAttribute('href')).toBe('/payments/pay-81/receipt')
    expect(within(receipt.closest('tr')!).getByText('2,000')).toBeTruthy()
  })

  // 19:00 UTC: 13:00 in a Chicago browser, already 00:45 tomorrow at a Kathmandu
  // school. The device zone is set per case, so a runner that happens to be in
  // Kathmandu cannot make the device's day and the school's day agree.
  it.each(['UTC', 'America/Chicago', 'Asia/Kathmandu'])(
    "asks for the ledger up to the school's date, not the device's (device in %s)",
    (deviceZone) => {
      const original = process.env.TZ
      process.env.TZ = deviceZone
      try {
        vi.setSystemTime(new Date('2026-11-12T19:00:00Z'))
        h.timezone = 'Asia/Kathmandu'
        render(<StudentAccountPage />)
        expect(h.statementParams[0]).toEqual({ from: '2026-08-01', to: '2026-11-13' })
      } finally {
        process.env.TZ = original
      }
    },
  )

  it('says the school year did not load instead of adding up all years', () => {
    h.yearFailed = true
    render(<StudentAccountPage />)
    expect(screen.getByText('loadFailed.year')).toBeInTheDocument()
    h.yearFailed = false
  })

  it('counts every invoice on the Invoices tab', () => {
    h.search = { tab: 'invoices' }
    render(<StudentAccountPage />)
    expect(screen.getByText('INV-0087')).toBeTruthy()
    expect(screen.getByText('studentAccount.invoices.count:3/3')).toBeTruthy()
  })

  it('says so when nothing open explains the balance due', () => {
    h.accounts = [{ ...ACCOUNT, openingBalanceRemaining: 0 }]
    h.invoices = []
    render(<StudentAccountPage />)
    const owed = screen.getByRole('region', { name: 'studentAccount.owed.title' })
    expect(within(owed).getByText('studentAccount.owed.unexplained')).toBeTruthy()
  })

  it('says when the student has no account at this school yet', () => {
    h.accounts = []
    h.invoices = []
    h.carried = 'Ritesh Karki'
    render(<StudentAccountPage />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ritesh Karki')
    expect(screen.getByText('studentAccount.page.noAccount')).toBeTruthy()
  })

  it('names a student without an account from the student record when the link carries no name', () => {
    h.accounts = []
    h.invoices = []
    render(<StudentAccountPage />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Ritesh Karki')
    expect(screen.getByText('studentAccount.page.noAccount')).toBeTruthy()
  })

  it('says the account was not found when the id is no student of this school', () => {
    h.accounts = []
    h.invoices = []
    h.student = { data: undefined, isLoading: false, isError: true, error: { response: { status: 404, data: { statusCode: 404, message: 'Student not found' } } } }
    render(<StudentAccountPage />)
    expect(screen.getByRole('heading', { name: 'studentAccount.page.notFound' })).toBeTruthy()
    expect(screen.getByText('studentAccount.page.back').closest('a')?.getAttribute('href')).toBe('/accounts')
    expect(screen.queryByText('studentAccount.page.noAccount')).toBeNull()
    expect(screen.queryByText('studentAccount.page.unknownStudent')).toBeNull()
  })

  it('keeps the no-account copy when the reader may not look students up', () => {
    h.accounts = []
    h.invoices = []
    h.student = { data: undefined, isLoading: false, isError: true, error: { response: { status: 403, data: { statusCode: 403, message: 'Forbidden' } } } }
    render(<StudentAccountPage />)
    expect(screen.getByText('studentAccount.page.noAccount')).toBeTruthy()
    expect(screen.queryByText('studentAccount.page.notFound')).toBeNull()
  })
})
