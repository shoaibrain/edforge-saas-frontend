/**
 * The student account page (review screen "A student's account"): the
 * statement from what was brought forward to the balance, the open bills
 * split late from not due, the family, and the row of jobs by role. The credit
 * note is issued by the principal or an admin; the accountant's proposal
 * waits on the API. What waits for a second person carries Approve and
 * Decline only where the server says the reader may decide.
 */
import type * as OwedModule from '../../../../../../../packages/finance-services/src/utils/owed'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, cleanup, within, fireEvent, waitFor } from '@testing-library/react'
import type { AccountStatement, Invoice, StudentAccount } from '@edforge/types'

const h = vi.hoisted(() => ({
  accounts: [] as unknown[],
  invoices: [] as unknown[],
  statement: undefined as unknown,
  carried: undefined as string | undefined,
  statementParams: [] as unknown[],
  timezone: undefined as string | undefined,
  student: {} as { data?: unknown; isLoading?: boolean; isError?: boolean; error?: unknown },
  approver: false,
  can: { create: true, manage: true } as Record<string, boolean>,
  family: { family: null, siblings: [] } as unknown,
  summary: undefined as unknown,
  approvals: undefined as unknown,
  years: [] as unknown[],
  create: vi.fn(),
  apply: vi.fn(),
  act: vi.fn(),
}))

vi.mock('@edforge/finance-services', async () => ({
  ...(await vi.importActual<typeof OwedModule>('../../../../../../../packages/finance-services/src/utils/owed')),
  PAYABLE_INVOICE_STATUSES: ['issued', 'partially_paid', 'overdue'],
  useStudentAccounts: () => ({ data: h.accounts, isLoading: false, error: null, refetch: vi.fn() }),
  useStudentInvoiceHistory: () => ({ data: h.invoices, isLoading: false, isError: false, isSuccess: true, refetch: vi.fn() }),
  useAcademicYears: () => ({ data: h.years }),
  useAccountStatement: (_s: string, _a: string, params: unknown) => {
    h.statementParams.push(params)
    return { data: h.statement, isLoading: false, isError: false, refetch: vi.fn() }
  },
  usePayerPayments: () => ({ data: [{ id: 'pay-81', receiptNumber: 'R-0081' }] }),
  useStudentFamily: () => ({ data: h.family }),
  useStudent: () => h.student,
  useFamilySummary: () => ({ data: h.summary }),
  useCreateCollectionNote: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useSetOpeningBalance: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCreateCreditNote: () => ({ mutateAsync: h.create, isPending: false, isSuccess: false }),
  useApplyCreditNote: () => ({ mutateAsync: h.apply, isPending: false }),
  useFinanceApprovals: () => ({ data: h.approvals }),
  useFinanceApprovalAction: () => ({ mutateAsync: h.act, isPending: false }),
  useUserDisplayNames: () => ({ 'user-kishor': 'Kishor KC' }),
  usePdfErrorToast: () => vi.fn(),
  invoicesService: { downloadStatementPdf: vi.fn() },
  StatementTooLongError: class extends Error {},
}))

vi.mock('@edforge/abac', () => ({
  useIsConcessionApprover: () => h.approver,
  usePermission: (action: string) => h.can[action] ?? false,
  useFinanceFlag: () => false,
}))

vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-a' }),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useSchoolCurrency: () => 'NPR',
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
  useSearch: () => ({}),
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
    t: (k: string, o?: Record<string, unknown>) => (o ? `${k}(${Object.values(o).join('|')})` : k),
    i18n: { language: 'en' },
  }),
}))

vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => `NPR ${n}`, formatCompact: (n: number) => String(n) }),
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import Page from '../$studentId'

function StudentAccountPage() {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <Page />
    </QueryClientProvider>
  )
}

const ACCOUNT: StudentAccount = {
  id: 'acc-1',
  studentId: 'stu-1',
  schoolId: 'school-a',
  studentName: 'Aarav Sharma',
  studentFullName: 'Aarav Sharma',
  gradeLevel: '6',
  balance: 6300,
  totalPaid: 7800,
  lastPaymentDate: '2026-12-08',
  createdAt: '2026-05-12T00:00:00Z',
  updatedAt: '2026-12-16T00:00:00Z',
}

const INVOICES = [
  { id: 'inv-412', invoiceNumber: 'INV-2083-0412', studentId: 'stu-1', schoolId: 'school-a', status: 'overdue', dueDate: '2026-11-02', grandTotal: 5500, amountPaid: 3500, amountDue: 2000, billingPeriod: 'Kartik', lineItems: [{ description: 'Tuition' }] },
  { id: 'inv-533', invoiceNumber: 'INV-2083-0533', studentId: 'stu-1', schoolId: 'school-a', status: 'issued', dueDate: '2026-12-31', grandTotal: 4300, amountPaid: 0, amountDue: 4300, billingPeriod: 'Poush', lineItems: [{ description: 'Tuition' }] },
  { id: 'inv-900', invoiceNumber: 'INV-2083-0900', studentId: 'stu-1', schoolId: 'school-a', status: 'draft', dueDate: '2027-01-31', grandTotal: 900, amountPaid: 0, amountDue: 900, lineItems: [] },
] as unknown as Invoice[]

const STATEMENT: AccountStatement = {
  accountId: 'acc-1',
  studentId: 'stu-1',
  schoolId: 'school-a',
  studentName: 'Aarav Sharma',
  currency: 'NPR',
  periodFrom: '2026-07-17',
  periodTo: '2026-12-17',
  previousBalance: 0,
  lines: [
    { entryId: 'e1', date: '2026-10-18', entryType: 'invoice', referenceId: 'inv-412', description: 'Kartik tuition', debit: 5500, credit: 0, balance: 5500 },
    { entryId: 'e2', date: '2026-10-22', entryType: 'payment', referenceId: 'pay-81', description: 'Paid in cash', debit: 0, credit: 3500, balance: 2000 },
    { entryId: 'e3', date: '2026-12-16', entryType: 'invoice', referenceId: 'inv-533', description: 'Poush tuition', debit: 4300, credit: 0, balance: 6300 },
  ],
  periodCharges: 9800,
  periodPayments: 3500,
  closingBalance: 6300,
  truncated: false,
  generatedAt: '2026-12-17T00:00:00Z',
} as AccountStatement

const REFUND = {
  kind: 'refund',
  id: 'refund-7',
  summary: 'Paid twice at the counter',
  studentIds: ['stu-1'],
  amount: 500,
  currency: 'NPR',
  requestedBy: 'user-kishor',
  requestedAt: '2026-12-17T04:27:00Z',
  canApprove: true,
  canDecline: true,
  approve: { method: 'POST', path: '/finance/schools/school-a/refunds/refund-7/approve' },
  decline: { method: 'POST', path: '/finance/schools/school-a/refunds/refund-7/reject' },
}

describe('StudentAccountPage', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-17T10:00:00'))
    h.accounts = [ACCOUNT]
    h.invoices = INVOICES
    h.statement = STATEMENT
    h.carried = undefined
    h.statementParams = []
    h.timezone = undefined
    h.student = { data: { studentId: 'stu-1', firstName: 'Ritesh', lastName: 'Karki' }, isLoading: false, isError: false, error: null }
    h.approver = false
    h.can = { create: true, manage: true }
    h.family = { family: null, siblings: [] }
    h.summary = undefined
    h.approvals = undefined
    h.years = [{ yearId: 'y83', name: '2083', status: 'active', isCurrent: true, startDate: '2026-07-17', endDate: '2027-07-16' }, { yearId: 'y82', name: '2082', status: 'completed', isCurrent: false, startDate: '2025-07-17', endDate: '2026-07-16' }]
    h.create.mockReset()
    h.apply.mockReset()
    h.act.mockReset()
  })
  afterEach(() => {
    vi.useRealTimers()
    cleanup()
  })

  it('names the student and says what they owe, the late part apart from what is not due', () => {
    render(<StudentAccountPage />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Aarav Sharma')
    expect(screen.getByText('accountStatement.lateFor(NPR 2000|45)')).toBeTruthy()
    expect(screen.getByText(/accountStatement\.dueOn\(NPR 4300\|31 December\)/)).toBeTruthy()
  })

  it('reads the current school year, up to the school’s today', () => {
    render(<StudentAccountPage />)
    expect(h.statementParams[0]).toEqual({ from: '2026-07-17', to: '2026-12-17' })
  })

  it('draws the statement from what was brought forward to the balance, with each code linked', () => {
    render(<StudentAccountPage />)
    const table = screen.getByRole('table', { name: 'accountStatement.statement' })
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows.map((r) => within(r).getAllByRole('cell').slice(2).map((c) => c.textContent))).toEqual([
      ['', '', '0'],
      ['5500', '', '5500'],
      ['', '3500', '2000'],
      ['4300', '', '6300'],
    ])
    expect(within(rows[0]).getByText('accountStatement.broughtForwardFrom(2082)')).toBeTruthy()
    expect(within(table).getByText('INV-2083-0412').getAttribute('href')).toBe('/invoices/inv-412')
    expect(within(table).getByText('R-0081').getAttribute('href')).toBe('/payments/pay-81/receipt')
  })

  it('lists the open bills, never a draft', () => {
    render(<StudentAccountPage />)
    const bills = screen.getByRole('region', { name: 'accountStatement.openBills' })
    expect(within(bills).getByText('accountStatement.daysLate(45)')).toBeTruthy()
    expect(within(bills).getByText('accountStatement.notDueYet')).toBeTruthy()
    expect(within(bills).queryByText(/INV-2083-0900/)).toBeNull()
  })

  it('totals the year: billed, paid, owes', () => {
    render(<StudentAccountPage />)
    const terms = screen.getAllByRole('term').map((d) => d.textContent)
    const values = screen.getAllByRole('definition').map((d) => d.textContent)
    expect(terms).toEqual(['accountStatement.billed', 'accountStatement.paid', 'accountStatement.owes'])
    expect(values).toEqual(['9800', '3500', '6300'])
  })

  it('names the family once and each sibling with what they owe', () => {
    h.family = { family: { id: 'fam-1', name: 'Sharma family', primaryContact: { name: 'Sarita Sharma', phone: '98510 23456' } }, siblings: [{ studentId: 'stu-2', studentName: 'Aditi Sharma', gradeLevel: '2' }] }
    h.summary = { familyId: 'fam-1', familyName: 'Sharma family', members: [{ studentId: 'stu-1', studentName: 'Aarav Sharma', balance: 6300 }, { studentId: 'stu-2', studentName: 'Aditi Sharma', balance: 2200 }], totals: { balance: 8500 } }
    render(<StudentAccountPage />)
    const family = screen.getByRole('region', { name: 'accountStatement.family' })
    expect(within(family).getByText('Sarita Sharma')).toBeTruthy()
    expect(within(family).getByText('98510 23456')).toBeTruthy()
    expect(within(family).getByText(/accountStatement\.siblingOwes\(NPR 2200\)/)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/family family/)
  })

  it('gives the accountant Payment plan and Share, and no credit note while the API cannot take a proposal', () => {
    render(<StudentAccountPage />)
    expect(screen.getByText('accountStatement.paymentPlan')).toBeTruthy()
    expect(screen.getByText('accountStatement.share')).toBeTruthy()
    expect(screen.queryByText('accountStatement.creditNote')).toBeNull()
    expect(document.body.textContent).not.toMatch(/Principal|principal/)
    expect(screen.getByRole('button', { name: 'accountStatement.take(NPR 6300)' })).toBeTruthy()
  })

  it('gives a reader who may not take money or manage billing only Share', () => {
    h.can = {}
    render(<StudentAccountPage />)
    expect(screen.queryByText('accountStatement.paymentPlan')).toBeNull()
    expect(screen.queryByText(/accountStatement\.take/)).toBeNull()
    expect(screen.getByText('accountStatement.share')).toBeTruthy()
  })

  it('lets the principal issue a credit note against an open bill: made, then taken off that bill', async () => {
    h.approver = true
    h.create.mockResolvedValue({ id: 'cn-31' })
    h.apply.mockResolvedValue({ id: 'cn-31' })
    render(<StudentAccountPage />)
    fireEvent.click(screen.getByText('accountStatement.creditNote'))
    const dialog = screen.getByRole('dialog')
    expect((within(dialog).getByLabelText('accountStatement.credit.against') as HTMLSelectElement).value).toBe('inv-533')
    fireEvent.change(within(dialog).getByLabelText('accountStatement.credit.amount'), { target: { value: '350' } })
    expect(within(dialog).getByText('NPR 5950')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'accountStatement.credit.button(NPR 350)' }))
    fireEvent.click(screen.getByRole('button', { name: 'accountStatement.credit.issue' }))
    await waitFor(() => expect(h.apply).toHaveBeenCalled())
    expect(h.create).toHaveBeenCalledWith({
      studentId: 'stu-1',
      amount: 350,
      currency: 'NPR',
      type: 'fee_waiver',
      description: 'accountStatement.credit.reason.sibling · INV-2083-0533',
      effectiveDate: '2026-12-17',
    })
    expect(h.apply).toHaveBeenCalledWith({ creditNoteId: 'cn-31', invoiceId: 'inv-533', amount: 350 })
  })

  it('never takes off more than the bill still owes, and a scholarship is its own kind', async () => {
    h.approver = true
    h.create.mockResolvedValue({ id: 'cn-32' })
    h.apply.mockResolvedValue({ id: 'cn-32' })
    render(<StudentAccountPage />)
    fireEvent.click(screen.getByText('accountStatement.creditNote'))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('accountStatement.credit.against'), { target: { value: 'inv-412' } })
    fireEvent.change(within(dialog).getByLabelText('accountStatement.credit.amount'), { target: { value: '2500' } })
    expect(within(dialog).getByText('accountStatement.credit.tooMuch(NPR 2000)')).toBeTruthy()
    expect((within(dialog).getByRole('button', { name: 'accountStatement.credit.button(NPR 2500)' }) as HTMLButtonElement).disabled).toBe(true)
    fireEvent.change(within(dialog).getByLabelText('accountStatement.credit.amount'), { target: { value: '2000' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'accountStatement.credit.reason.scholarship' }))
    fireEvent.click(within(dialog).getByRole('button', { name: 'accountStatement.credit.button(NPR 2000)' }))
    fireEvent.click(screen.getByRole('button', { name: 'accountStatement.credit.issue' }))
    await waitFor(() => expect(h.apply).toHaveBeenCalledWith({ creditNoteId: 'cn-32', invoiceId: 'inv-412', amount: 2000 }))
    expect(h.create.mock.calls[0][0].type).toBe('scholarship')
  })

  it('applies a note already made when the apply did not answer, never making a second', async () => {
    h.approver = true
    h.create.mockResolvedValue({ id: 'cn-33' })
    h.apply.mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ id: 'cn-33' })
    render(<StudentAccountPage />)
    fireEvent.click(screen.getByText('accountStatement.creditNote'))
    const dialog = screen.getByRole('dialog')
    fireEvent.change(within(dialog).getByLabelText('accountStatement.credit.amount'), { target: { value: '100' } })
    fireEvent.click(within(dialog).getByRole('button', { name: 'accountStatement.credit.button(NPR 100)' }))
    fireEvent.click(screen.getByRole('button', { name: 'accountStatement.credit.issue' }))
    expect(await screen.findByText('accountStatement.credit.notApplied(INV-2083-0533)')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'accountStatement.credit.button(NPR 100)' }))
    fireEvent.click(screen.getByRole('button', { name: 'accountStatement.credit.issue' }))
    await waitFor(() => expect(h.apply).toHaveBeenCalledTimes(2))
    expect(h.create).toHaveBeenCalledTimes(1)
  })

  it('lets whoever the server allows approve or decline a waiting refund, by the route it names', async () => {
    h.approvals = { schoolId: 'school-a', items: [REFUND, { ...REFUND, id: 'other', studentIds: ['stu-9'] }], counts: { refund: 2 }, kinds: ['refund'], truncated: false }
    h.act.mockResolvedValue({})
    render(<StudentAccountPage />)
    expect(screen.getAllByRole('heading', { name: 'accountStatement.waiting.titleYou' })).toHaveLength(1)
    expect(screen.getByText(/accountStatement\.waiting\.askedBy\(Kishor KC/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'accountStatement.waiting.approve(NPR 500)' }))
    await waitFor(() => expect(h.act).toHaveBeenCalledWith({ item: REFUND, action: 'approve', body: {} }))
    fireEvent.click(screen.getByRole('button', { name: 'accountStatement.waiting.decline' }))
    const send = screen.getByRole('button', { name: 'accountStatement.waiting.declineSend' }) as HTMLButtonElement
    expect(send.disabled).toBe(true)
    fireEvent.change(screen.getByLabelText('accountStatement.waiting.reason'), { target: { value: 'Not paid twice' } })
    fireEvent.click(send)
    await waitFor(() => expect(h.act).toHaveBeenCalledWith({ item: REFUND, action: 'decline', body: { reason: 'Not paid twice' } }))
  })

  it('shows who a refund waits for, without buttons, when the server says the reader may not decide', () => {
    h.approvals = { schoolId: 'school-a', items: [{ ...REFUND, canApprove: false, canDecline: false }], counts: { refund: 1 }, kinds: ['refund'], truncated: false }
    render(<StudentAccountPage />)
    expect(screen.getByRole('heading', { name: 'accountStatement.waiting.title' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /accountStatement\.waiting\.approve/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'accountStatement.waiting.decline' })).toBeNull()
  })

  it('never lets the one who asked approve their own refund', () => {
    h.approvals = { schoolId: 'school-a', items: [{ ...REFUND, canApprove: false, canDecline: true }], counts: { refund: 1 }, kinds: ['refund'], truncated: false }
    render(<StudentAccountPage />)
    expect(screen.queryByRole('button', { name: /accountStatement\.waiting\.approve/ })).toBeNull()
    expect(screen.getByRole('button', { name: 'accountStatement.waiting.decline' })).toBeTruthy()
  })

  it('says when the student has no account at this school yet', () => {
    h.accounts = []
    h.invoices = []
    h.carried = 'Ritesh Karki'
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
    expect(screen.queryByText('studentAccount.page.noAccount')).toBeNull()
  })
})
