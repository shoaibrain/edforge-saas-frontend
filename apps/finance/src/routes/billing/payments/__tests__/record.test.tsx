/**
 * Record Payment shows everything a student (or family) owes: every open
 * invoice and what is left of a previous balance, each with its own amount.
 * These tests pin the request the page sends for each combination, because
 * the server stores a payment according to the shape it receives.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'
import type * as FinanceServices from '@edforge/finance-services'

const h = vi.hoisted(() => ({
  mutateAsync: vi.fn(),
  navigate: vi.fn(),
  refetchPayables: vi.fn(),
  refetchFamily: vi.fn(),
  payables: { openInvoices: [] as unknown[], previousBalanceRemaining: 0 },
  payablesState: { isLoading: false, isError: false },
  family: null as null | { id: string; name: string; primaryContact: { name: string } },
  familyOpenInvoices: undefined as unknown,
  search: {} as { invoiceId?: string; amount?: string; studentId?: string; studentName?: string },
}))

const ELDER = 'stu-elder'
const YOUNGER = 'stu-younger'

const invoice = (id: string, amountDue: number, studentId = ELDER) => ({
  id,
  invoiceNumber: id.toUpperCase(),
  studentId,
  studentName: 'Snapshot name',
  status: 'issued',
  amountDue,
  dueDate: '2026-10-15',
})

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useRecordManualPayment: () => ({ mutateAsync: h.mutateAsync, isPending: false }),
    useStudentPayables: (_school: string, studentId: string | null) => ({
      data: studentId ? h.payables : undefined,
      isLoading: h.payablesState.isLoading,
      isError: h.payablesState.isError,
      refetch: h.refetchPayables,
    }),
    useStudentFamily: (_school: string, studentId: string | null) => ({
      data: studentId && h.family ? { family: h.family } : undefined,
      isLoading: false,
    }),
    useFamilyOpenInvoices: (_school: string, familyId: string | null) => ({
      data: familyId ? h.familyOpenInvoices : undefined,
      isLoading: false,
      refetch: h.refetchFamily,
    }),
    useInvoice: () => ({ data: undefined }),
  }
})

vi.mock('../../../../components/billing/StudentSearchInput', () => ({
  StudentSearchInput: ({ onChange }: any) => (
    <button type="button" onClick={() => onChange({ studentId: ELDER, studentName: 'Asha Thakur' })}>
      pick student
    </button>
  ),
}))

vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({
    currency: 'NPR',
    timezone: 'Asia/Kathmandu',
    dateFormat: 'YYYY-MM-DD',
    timeFormat: '12h',
    calendarSystem: 'gregorian',
    enableDualDateDisplay: false,
    numberFormat: 'south_asian',
    locale: 'ne-NP',
    weekStartsOn: 'sunday',
  }),
}))

vi.mock('@tanstack/react-router', () => ({
  useSearch: () => h.search,
  useNavigate: () => h.navigate,
  Link: ({ children, to, params }: any) => (
    <a href={String(to).replace('$paymentId', params?.paymentId ?? '').replace('$invoiceId', params?.invoiceId ?? '')}>
      {children}
    </a>
  ),
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } }))

import { toast } from 'sonner'
import RecordPaymentPage from '../record'
import { previousBalanceKey } from '../payment-allocation'

const amountInput = (key: string) => document.getElementById(`alloc-${key}`) as HTMLInputElement
const setAmount = (key: string, value: string) => fireEvent.change(amountInput(key), { target: { value } })
const recordButton = () =>
  screen.getByRole('button', { name: /recordPayment\.(title|panel\.recordAmount)/ }) as HTMLButtonElement
const submit = () => fireEvent.click(recordButton())
const received = () => document.getElementById('amount-received') as HTMLInputElement
const sent = () => h.mutateAsync.mock.calls[0][0]

function renderForStudent() {
  render(<RecordPaymentPage />)
  fireEvent.click(screen.getByText('pick student'))
}

function renderForFamily() {
  render(<RecordPaymentPage />)
  fireEvent.click(screen.getByText('recordPayment.family.modeFamily'))
  fireEvent.click(screen.getByText('pick student'))
}

beforeEach(() => {
  h.mutateAsync.mockReset().mockResolvedValue({ id: 'pay-1', invoiceId: null, receiptNumber: 'RCP-1' })
  h.navigate.mockReset()
  h.refetchPayables.mockReset()
  h.refetchFamily.mockReset()
  h.payables = { openInvoices: [], previousBalanceRemaining: 0 }
  h.payablesState = { isLoading: false, isError: false }
  h.family = null
  h.familyOpenInvoices = undefined
  h.search = {}
  vi.mocked(toast.error).mockReset()
  vi.mocked(toast.warning).mockReset()
})
afterEach(cleanup)

describe('student mode', () => {
  it('lists every open invoice and the previous balance, filled with everything owed', () => {
    h.payables = { openInvoices: [invoice('prior', 4100), invoice('kartik', 4100)], previousBalanceRemaining: 22550 }
    renderForStudent()

    expect(amountInput('prior').value).toBe('4100')
    expect(amountInput('kartik').value).toBe('4100')
    expect(amountInput(previousBalanceKey(ELDER)).value).toBe('22550')
    expect(screen.getByText('recordPayment.allocation.previousBalance')).toBeTruthy()
  })

  it('the principal’s scenario: one payment for both invoices and the previous balance', async () => {
    h.payables = { openInvoices: [invoice('prior', 4100), invoice('kartik', 4100)], previousBalanceRemaining: 22550 }
    renderForStudent()
    submit()

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({
      amount: 30750,
      gateway: 'cash',
      applications: [
        { invoiceId: 'prior', amount: 4100 },
        { invoiceId: 'kartik', amount: 4100 },
        { targetType: 'opening_balance', studentId: ELDER, amount: 22550 },
      ],
    })
    expect(sent().invoiceId).toBeUndefined()
    expect(sent().familyId).toBeUndefined()
    expect(sent().idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('one invoice and nothing else is still the single-invoice request', async () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 0 }
    renderForStudent()
    submit()

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({ invoiceId: 'kartik', amount: 4100 })
    expect(sent().applications).toBeUndefined()
  })

  it('a previous balance can be paid when there is no invoice at all', async () => {
    h.payables = { openInvoices: [], previousBalanceRemaining: 22550 }
    renderForStudent()
    setAmount(previousBalanceKey(ELDER), '5000')
    submit()

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({
      amount: 5000,
      applications: [{ targetType: 'opening_balance', studentId: ELDER, amount: 5000 }],
    })
  })

  it('one invoice with part of the previous balance', async () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 22550 }
    renderForStudent()
    setAmount(previousBalanceKey(ELDER), '900')
    submit()

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({
      amount: 5000,
      applications: [
        { invoiceId: 'kartik', amount: 4100 },
        { targetType: 'opening_balance', studentId: ELDER, amount: 900 },
      ],
    })
  })

  it('starts with the amount received at everything owed', () => {
    h.payables = { openInvoices: [invoice('prior', 4100), invoice('kartik', 4100)], previousBalanceRemaining: 22550 }
    renderForStudent()

    expect(received().value).toBe('30750')
    expect(screen.getByText('recordPayment.panel.statusClearsAll')).toBeTruthy()
  })

  it('typing the amount received fills the rows as you type, oldest invoice first, then the previous balance', () => {
    h.payables = { openInvoices: [invoice('prior', 4100), invoice('kartik', 4100)], previousBalanceRemaining: 22550 }
    renderForStudent()

    fireEvent.change(received(), { target: { value: '10000' } })

    expect(amountInput('prior').value).toBe('4100')
    expect(amountInput('kartik').value).toBe('4100')
    expect(amountInput(previousBalanceKey(ELDER)).value).toBe('1800')
    expect(screen.getByText('recordPayment.panel.statusPartialWithPart')).toBeTruthy()
  })

  it('editing a row sets the amount received to the rows’ sum', () => {
    h.payables = { openInvoices: [invoice('prior', 4100), invoice('kartik', 4100)], previousBalanceRemaining: 22550 }
    renderForStudent()

    setAmount(previousBalanceKey(ELDER), '')
    expect(received().value).toBe('8200')
    expect(screen.getByText('recordPayment.panel.statusPartial')).toBeTruthy()
  })

  it('ticking a cleared row stops paying it; ticking it again pays it in full', () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 0 }
    renderForStudent()

    fireEvent.click(screen.getByRole('checkbox', { name: 'recordPayment.table.stopPaying' }))
    expect(amountInput('kartik').value).toBe('')
    expect(recordButton().disabled).toBe(true)

    fireEvent.click(screen.getByRole('checkbox', { name: 'recordPayment.table.payInFull' }))
    expect(amountInput('kartik').value).toBe('4100')
    expect(received().value).toBe('4100')
  })

  it('"overdue only" pays the invoices past their due date and nothing else', () => {
    h.payables = {
      openInvoices: [
        { ...invoice('late', 1000), dueDate: '2020-01-15' },
        { ...invoice('upcoming', 2000), dueDate: '2099-01-15' },
      ],
      previousBalanceRemaining: 500,
    }
    renderForStudent()

    fireEvent.click(screen.getByText('recordPayment.panel.fillOverdue'))

    expect(amountInput('late').value).toBe('1000')
    expect(amountInput('upcoming').value).toBe('')
    expect(amountInput(previousBalanceKey(ELDER)).value).toBe('')
    expect(received().value).toBe('1000')
  })

  it('says on the page when the amount received is more than everything owed', () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 0 }
    renderForStudent()

    fireEvent.change(received(), { target: { value: '5000' } })

    expect(screen.getByText('recordPayment.panel.statusExcess')).toBeTruthy()
    expect(toast.warning).not.toHaveBeenCalled()
    expect(amountInput('kartik').value).toBe('4100')
  })

  it('refuses an amount above what remains of the previous balance, before calling the server', () => {
    h.payables = { openInvoices: [], previousBalanceRemaining: 1000 }
    renderForStudent()
    setAmount(previousBalanceKey(ELDER), '1000.01')
    submit()

    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('recordPayment.family.validation.previousBalanceOverAllocated')
    // Also on the page, beside the button: the toast alone can go unseen.
    expect(screen.getByText('recordPayment.family.validation.previousBalanceOverAllocated')).toBeTruthy()
  })

  it('says so when nothing is owed, and cannot submit', () => {
    renderForStudent()
    expect(screen.getByText('recordPayment.allocation.nothingOwed')).toBeTruthy()
    expect(recordButton().disabled).toBe(true)
  })

  it('a failed load shows an error with a retry, never an empty list that looks like "nothing owed"', () => {
    h.payablesState = { isLoading: false, isError: true }
    renderForStudent()

    expect(screen.getByText('recordPayment.allocation.loadFailed')).toBeTruthy()
    expect(screen.queryByText('recordPayment.allocation.nothingOwed')).toBeNull()
    fireEvent.click(screen.getByText('recordPayment.allocation.retry'))
    expect(h.refetchPayables).toHaveBeenCalledTimes(1)
  })
})

describe('retries and stale figures', () => {
  const staleError = {
    response: {
      data: {
        code: 'PAYMENT_EXCEEDS_ALLOCATABLE',
        message: 'Previous-balance amount (22550) exceeds what remains of it (20000).',
      },
    },
  }

  it('a retry of the same payment reuses its idempotency key', async () => {
    h.payables = { openInvoices: [], previousBalanceRemaining: 22550 }
    h.mutateAsync.mockRejectedValueOnce(new Error('network'))
    renderForStudent()

    submit()
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    submit()
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(2))

    expect(h.mutateAsync.mock.calls[1][0].idempotencyKey).toBe(h.mutateAsync.mock.calls[0][0].idempotencyKey)
  })

  it('a changed payment gets a new key, so it is never mistaken for the earlier attempt', async () => {
    h.payables = { openInvoices: [], previousBalanceRemaining: 22550 }
    h.mutateAsync.mockRejectedValueOnce(new Error('network'))
    renderForStudent()

    submit()
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    setAmount(previousBalanceKey(ELDER), '5000')
    submit()
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(2))

    expect(h.mutateAsync.mock.calls[1][0].idempotencyKey).not.toBe(h.mutateAsync.mock.calls[0][0].idempotencyKey)
  })

  it('when the server says the figures are stale, it reloads them and keeps the explanation on screen', async () => {
    h.payables = { openInvoices: [], previousBalanceRemaining: 22550 }
    h.mutateAsync.mockRejectedValueOnce(staleError)
    renderForStudent()
    submit()

    await waitFor(() => expect(h.refetchPayables).toHaveBeenCalledTimes(1))
    expect(screen.getByText(staleError.response.data.message)).toBeTruthy()
    expect(screen.getByText('recordPayment.allocation.staleRefreshed')).toBeTruthy()
  })

  it('a recorded payment opens its receipt, flagged as just recorded', async () => {
    h.payables = { openInvoices: [], previousBalanceRemaining: 22550 }
    renderForStudent()
    submit()

    await waitFor(() => expect(h.navigate).toHaveBeenCalledTimes(1))
    expect(h.navigate).toHaveBeenCalledWith({
      to: '/payments/$paymentId/receipt',
      params: { paymentId: 'pay-1' },
      search: { recorded: true, invoiceId: undefined },
    })
  })

  it('a one-invoice payment carries its invoice to the receipt', async () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 0 }
    h.mutateAsync.mockResolvedValueOnce({ id: 'pay-2', invoiceId: 'kartik', receiptNumber: 'RCP-2' })
    renderForStudent()
    submit()

    await waitFor(() => expect(h.navigate).toHaveBeenCalledTimes(1))
    expect(h.navigate.mock.calls[0][0].search).toEqual({ recorded: true, invoiceId: 'kartik' })
  })
})

describe('family mode', () => {
  const familyData = (students: unknown[], openInvoices: unknown[], suggestedAllocation: unknown[]) => ({
    familyId: 'fam-1',
    familyName: 'Thakur family',
    students,
    openInvoices,
    totalDue: 0,
    suggestedAllocation,
  })
  const familyInvoice = (invoiceId: string, studentId: string, amountDue: number) => ({
    invoiceId,
    invoiceNumber: invoiceId.toUpperCase(),
    studentId,
    studentName: studentId === ELDER ? 'Asha Thakur' : 'Bikash Thakur',
    status: 'issued',
    amountDue,
    dueDate: '2026-10-15',
    currency: 'NPR',
  })

  beforeEach(() => {
    h.family = { id: 'fam-1', name: 'Thakur family', primaryContact: { name: 'R. Thakur' } }
  })

  it('offers a previous-balance row for each sibling who has one', () => {
    h.familyOpenInvoices = familyData(
      [
        { studentId: ELDER, studentName: 'Asha Thakur', previousBalanceRemaining: 22550 },
        { studentId: YOUNGER, studentName: 'Bikash Thakur', previousBalanceRemaining: 0 },
      ],
      [familyInvoice('inv-a', ELDER, 4100), familyInvoice('inv-b', YOUNGER, 2500)],
      [{ invoiceId: 'inv-a', amount: 4100 }, { invoiceId: 'inv-b', amount: 2500 }],
    )
    renderForFamily()

    expect(amountInput(previousBalanceKey(ELDER)).value).toBe('22550')
    expect(amountInput(previousBalanceKey(YOUNGER))).toBeNull()
  })

  it('sends siblings’ invoices and previous balances in one payment, stamped with the family', async () => {
    h.familyOpenInvoices = familyData(
      [
        { studentId: ELDER, studentName: 'Asha Thakur', previousBalanceRemaining: 22550 },
        { studentId: YOUNGER, studentName: 'Bikash Thakur', previousBalanceRemaining: 3000 },
      ],
      [familyInvoice('inv-a', ELDER, 4100), familyInvoice('inv-b', YOUNGER, 2500)],
      [{ invoiceId: 'inv-a', amount: 4100 }, { invoiceId: 'inv-b', amount: 2500 }],
    )
    renderForFamily()
    submit()

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({
      familyId: 'fam-1',
      amount: 32150,
      applications: [
        { invoiceId: 'inv-a', amount: 4100 },
        { invoiceId: 'inv-b', amount: 2500 },
        { targetType: 'opening_balance', studentId: ELDER, amount: 22550 },
        { targetType: 'opening_balance', studentId: YOUNGER, amount: 3000 },
      ],
    })
    expect(sent().idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('a family that owes only previous balances can still pay', async () => {
    h.familyOpenInvoices = familyData(
      [{ studentId: YOUNGER, studentName: 'Bikash Thakur', previousBalanceRemaining: 3000 }],
      [],
      [],
    )
    renderForFamily()
    submit()

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(sent().applications).toEqual([{ targetType: 'opening_balance', studentId: YOUNGER, amount: 3000 }])
  })

  it('works against a server that does not report previous balances yet', async () => {
    h.familyOpenInvoices = familyData(
      [{ studentId: ELDER, studentName: 'Asha Thakur' }, { studentId: YOUNGER, studentName: 'Bikash Thakur' }],
      [familyInvoice('inv-a', ELDER, 4100), familyInvoice('inv-b', YOUNGER, 2500)],
      [{ invoiceId: 'inv-a', amount: 4100 }, { invoiceId: 'inv-b', amount: 2500 }],
    )
    renderForFamily()
    submit()

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(sent().applications).toEqual([
      { invoiceId: 'inv-a', amount: 4100 },
      { invoiceId: 'inv-b', amount: 2500 },
    ])
  })

  it('refuses one invoice with a sibling’s previous balance, which the server cannot store', () => {
    h.familyOpenInvoices = familyData(
      [
        { studentId: ELDER, studentName: 'Asha Thakur', previousBalanceRemaining: 0 },
        { studentId: YOUNGER, studentName: 'Bikash Thakur', previousBalanceRemaining: 3000 },
      ],
      [familyInvoice('inv-a', ELDER, 4100)],
      [{ invoiceId: 'inv-a', amount: 4100 }],
    )
    renderForFamily()
    submit()

    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(toast.error).toHaveBeenCalledWith('recordPayment.family.validation.singleInvoiceOtherStudent')
    expect(screen.getByText('recordPayment.family.validation.singleInvoiceOtherStudent')).toBeTruthy()
  })

  it('a refused family payment says why on the page, and the reason clears once a row is edited', () => {
    // One invoice and nothing else: family mode needs more than one row.
    h.familyOpenInvoices = familyData(
      [{ studentId: ELDER, studentName: 'Asha Thakur', previousBalanceRemaining: 0 }],
      [familyInvoice('inv-a', ELDER, 4100)],
      [{ invoiceId: 'inv-a', amount: 4100 }],
    )
    renderForFamily()
    submit()

    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText('recordPayment.validationErrorsTitle')).toBeTruthy()
    expect(screen.getByText('recordPayment.family.validation.minTwo')).toBeTruthy()

    setAmount('inv-a', '100')
    expect(screen.queryByText('recordPayment.family.validation.minTwo')).toBeNull()
  })

  it('two siblings’ invoices with a previous balance record normally', async () => {
    h.familyOpenInvoices = familyData(
      [
        { studentId: ELDER, studentName: 'Asha Thakur', previousBalanceRemaining: 0 },
        { studentId: YOUNGER, studentName: 'Bikash Thakur', previousBalanceRemaining: 500 },
      ],
      [familyInvoice('inv-a', ELDER, 1000), familyInvoice('inv-b', YOUNGER, 2500)],
      [{ invoiceId: 'inv-a', amount: 1000 }, { invoiceId: 'inv-b', amount: 2500 }],
    )
    renderForFamily()
    submit()

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(sent().amount).toBe(4000)
  })
})

describe('amounts, references and retries', () => {
  it('an amount keeps at most two decimals and ignores exponents and signs', () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 0 }
    renderForStudent()

    fireEvent.change(received(), { target: { value: '1234.567' } })
    expect(received().value).toBe('1234.56')
    expect(amountInput('kartik').value).toBe('1234.56')

    fireEvent.change(received(), { target: { value: '1e5' } })
    expect(received().value).toBe('1234.56')

    setAmount('kartik', '-50')
    expect(amountInput('kartik').value).toBe('1234.56')
  })

  it('a cheque without its number is refused by name, and the field is marked and focused', () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 0 }
    renderForStudent()
    fireEvent.click(screen.getByRole('radio', { name: 'gateway.cheque' }))
    submit()

    expect(h.mutateAsync).not.toHaveBeenCalled()
    expect(screen.getByText('recordPayment.panel.referenceRequiredCheque')).toBeTruthy()
    const field = document.getElementById('payment-reference') as HTMLInputElement
    expect(field.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(field)

    fireEvent.change(field, { target: { value: '004512' } })
    expect(field.getAttribute('aria-invalid')).toBeNull()
  })

  it('a retry key the server reports as voided is dropped, so the next press records a new payment', async () => {
    h.payables = { openInvoices: [], previousBalanceRemaining: 22550 }
    h.mutateAsync.mockRejectedValueOnce({
      response: { data: { code: 'PAYMENT_IDEMPOTENCY_KEY_VOIDED', message: 'That payment was voided.' } },
    })
    renderForStudent()

    submit()
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(await screen.findByText('recordPayment.allocation.voidedKeyRetry')).toBeTruthy()
    submit()
    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(2))
    expect(h.mutateAsync.mock.calls[1][0].idempotencyKey).not.toBe(h.mutateAsync.mock.calls[0][0].idempotencyKey)
  })
})

describe('deep link to a student', () => {
  it('?studentId= opens on that student\'s dues, as the invoice drawer link expects', () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 22550 }
    h.search = { studentId: ELDER, studentName: 'Asha Thakur' }
    render(<RecordPaymentPage />)

    expect(screen.queryByText('recordPayment.start.who')).toBeNull()
    expect(amountInput('kartik').value).toBe('4100')
    expect(amountInput(previousBalanceKey(ELDER)).value).toBe('22550')
    expect(screen.getByText('Asha Thakur')).toBeTruthy()
  })

  it('without a name, takes it from the student\'s invoices', () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 0 }
    h.search = { studentId: ELDER }
    render(<RecordPaymentPage />)
    expect(screen.getAllByText('Snapshot name').length).toBeGreaterThan(0)
  })
})

describe('deep link to one invoice', () => {
  it('pays that invoice by the amount given, with no student chosen', async () => {
    h.search = { invoiceId: 'inv-linked', amount: '1500' }
    render(<RecordPaymentPage />)
    submit()

    await waitFor(() => expect(h.mutateAsync).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({ invoiceId: 'inv-linked', amount: 1500, gateway: 'cash' })
    expect(sent().idempotencyKey).toMatch(/^[0-9a-f-]{36}$/)
  })

  it.each([
    ['1e5', ''],
    ['-500', ''],
    ['1500.555', '1500.55'],
    ['१५००', '1500'],
  ])('an ?amount=%s in the link passes the field sanitiser (%s)', (fromLink, shown) => {
    h.search = { invoiceId: 'inv-linked', amount: fromLink }
    render(<RecordPaymentPage />)
    expect((screen.getAllByRole('textbox').find((el) => el.getAttribute('inputmode') === 'decimal') as HTMLInputElement).value).toBe(shown)
  })
})

describe('opened from an invoice with ?studentId=', () => {
  afterEach(() => {
    h.search = {}
  })

  it('shows that student’s dues without picking the student again', async () => {
    h.search = { studentId: ELDER, studentName: 'Asha Thakur' }
    h.payables = { openInvoices: [invoice('inv-kartik', 4100)], previousBalanceRemaining: 22550 }

    render(<RecordPaymentPage />)

    await waitFor(() => expect(amountInput('inv-kartik')).toBeTruthy())
    expect(amountInput(previousBalanceKey(ELDER))).toBeTruthy()
  })
})

describe('paid date (FIN-3.2)', () => {
  it("a paid date after the school's today is refused and blocks recording", () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 0 }
    renderForStudent()
    expect(recordButton().disabled).toBe(false)
    const date = document.querySelector('input[type="date"]') as HTMLInputElement
    expect(date.max).toBe(date.value)
    // happy-dom clears a value above `max`; the page's own check is under test.
    date.removeAttribute('max')
    fireEvent.change(date, { target: { value: '2099-01-01' } })

    expect(screen.getByText('recordPayment.paidDateFuture')).toBeTruthy()
    expect(recordButton().disabled).toBe(true)
    submit()
    expect(h.mutateAsync).not.toHaveBeenCalled()
  })

  it('a cleared date is refused on the page and nothing is sent', () => {
    h.payables = { openInvoices: [invoice('kartik', 4100)], previousBalanceRemaining: 0 }
    renderForStudent()
    const date = document.querySelector('input[type="date"]') as HTMLInputElement
    fireEvent.change(date, { target: { value: '' } })

    expect(screen.getByText('recordPayment.paidDateRequired')).toBeTruthy()
    expect(recordButton().disabled).toBe(true)
    submit()
    expect(h.mutateAsync).not.toHaveBeenCalled()
  })
})

