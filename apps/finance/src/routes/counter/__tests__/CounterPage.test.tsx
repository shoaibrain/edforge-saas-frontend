/**
 * The counter: a student opens with their own bills ticked, the amount is
 * spread oldest first, extra money is never kept, an unknown answer is checked
 * before the same money is taken again, and a failed read never reads as
 * "nobody owes".
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type * as FinanceServices from '@edforge/finance-services'
import type * as Ui from '@edforge/ui'
import type * as Abac from '@edforge/abac'
import en from '@edforge/i18n/locales/en/payments.json'

const bill = (id: string, due: string, owed: number) => ({
  id, invoiceNumber: id.toUpperCase(), studentId: 'stu-1', studentName: 'Ava Morris', status: 'issued',
  dueDate: due, issuedDate: due, amountDue: owed, amountPaid: 0, grandTotal: owed, lineItems: [{ description: `Fee ${id}`, total: owed }],
})

const h = vi.hoisted(() => ({
  record: vi.fn(),
  personas: ['accountant'] as string[],
  search: {} as Record<string, string>,
  payables: { openInvoices: [] as unknown[], previousBalanceRemaining: 0 },
  owingError: false,
  owing: [] as unknown[],
  contacts: { state: 'ready', rows: [] as unknown[] },
  history: [] as unknown[],
  archetype: null as string | null,
  approver: false,
  summary: undefined as unknown,
}))

vi.mock('@edforge/abac', async (importOriginal) => ({ ...(await importOriginal<typeof Abac>()), usePersonas: () => h.personas, useFinanceFlag: () => false, useIsConcessionApprover: () => h.approver }))
vi.mock('@edforge/finance-services', async (importOriginal) => ({
  ...(await importOriginal<typeof FinanceServices>()),
  useRecordManualPayment: () => ({ mutateAsync: h.record }),
  useStudentsPayables: (_s: string, ids: string[]) => ids.map(() => ({ data: h.payables, isLoading: false, isError: false, dataUpdatedAt: 1, refetch: vi.fn() })),
  useStudentFamily: (_s: string, id: string | null) => ({ data: id ? { family: null, siblings: [] } : undefined, isLoading: false, isError: false, refetch: vi.fn() }),
  useFamiliesMembers: () => [],
  useStudent: () => ({ data: { studentId: 'stu-1', fullName: 'Ava Morris' } }),
  useSearchStudents: () => ({ data: [], isError: false, isLoading: false, refetch: vi.fn() }),
  useStudentAccountsInfinite: () => ({ items: h.owing, isLoading: false, error: h.owingError ? new Error('down') : null, refetch: vi.fn() }),
  useSchoolPaymentsInfinite: () => ({ items: [], isLoading: false, error: null, refetch: vi.fn() }),
  useCurrentAcademicYear: () => ({ data: undefined, isLoading: false }),
  useStudentAccounts: () => ({ data: [] }),
  usePayerPayments: () => ({ data: h.history, refetch: vi.fn(async () => ({ data: h.history, isError: false })) }),
  useCollectionNotes: () => ({ data: [{ id: 'p1', text: 'coming in today' }] }),
  useCounterMethods: () => ({ data: undefined }),
  useFinanceSwitches: () => ({ data: undefined }),
  useCloseDrawer: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDownloadReceiptPdf: () => ({ mutate: vi.fn() }),
  useDashboardSummary: () => ({ data: h.summary, isLoading: false, refetch: vi.fn() }),
}))
vi.mock('../../../hooks/useSchoolArchetype', () => ({ useSchoolArchetype: () => h.archetype }))
const frame = vi.hoisted(() => ({ phone: false, shellBar: false }))
vi.mock('@edforge/ui', async (importOriginal) => ({ ...(await importOriginal<typeof Ui>()), useIsPhone: () => frame.phone, useTaskFrame: () => frame.shellBar }))
vi.mock('@edforge/config/dock-place', () => ({ useDockPlace: () => {}, useTaskFrame: () => {}, useFramePage: () => {} }))
vi.mock('@edforge/auth', () => ({ getIdTokenPayload: async () => ({ sub: 'me', name: 'Kevin Doyle' }) }))
vi.mock('@edforge/api-client', async (importOriginal) => ({ ...(await importOriginal<object>()), apiGet: async () => ({ name: 'Alder Ridge School' }) }))
vi.mock('@edforge/api-client/hooks', async (importOriginal) => ({ ...(await importOriginal<object>()), useContactList: () => ({ ...h.contacts, refetch: vi.fn() }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2027-02-10', useSchoolTimeZone: () => 'America/Denver' }))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({ currency: 'USD', timezone: 'America/Denver', dateFormat: 'MM/DD/YYYY', calendarSystem: 'gregorian', numberFormat: 'western', locale: 'en-US' }),
}))
vi.mock('@tanstack/react-router', () => ({ useSearch: () => h.search, useNavigate: () => vi.fn(), Link: ({ children }: { children: ReactNode }) => <a href="#">{children}</a> }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' ? parent[`${leaf}_${options.count === 1 ? 'one' : 'other'}`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
})


import CounterPage from '../CounterPage'

const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CounterPage /></QueryClientProvider>)
const type = (v: string) => fireEvent.change(screen.getByLabelText('Amount received'), { target: { value: v } })
const take = () => screen.getByRole('button', { name: /^Take \$/ }) as HTMLButtonElement

beforeEach(() => {
  sessionStorage.clear()
  h.record.mockReset().mockResolvedValue({ id: 'pay-1', amount: 300, receiptNumber: 'R-1' })
  h.personas = ['accountant']
  h.search = { studentId: 'stu-1' }
  h.payables = { openInvoices: [bill('a', '2027-01-01', 200), bill('b', '2027-02-01', 100)], previousBalanceRemaining: 0 }
  h.owingError = false
  h.owing = []
  h.contacts = { state: 'ready', rows: [] }
  h.history = []
  h.archetype = null
  h.approver = false
  h.summary = undefined
})

describe('who may use it', () => {
  it('is closed to a vice principal', () => {
    h.personas = ['vicePrincipal']
    show()
    expect(screen.queryByLabelText('Amount received')).toBeNull()
  })
})

describe('finding the payer', () => {
  it('says the owing list did not load, never that nobody owes', () => {
    h.search = {}
    h.owingError = true
    show()
    expect(screen.getByText('Who owes didn’t load.')).toBeTruthy()
    expect(screen.queryByText('No family owes money.')).toBeNull()
  })
})

describe('taking the money', () => {
  it('finds a student by a parent’s phone', () => {
    h.search = {}
    h.contacts = { state: 'ready', rows: [{ firstName: 'Dana', lastSurname: 'Morris', studentAssociations: [{ studentId: 'stu-1', studentName: 'Ava Morris' }] }] }
    show()
    fireEvent.change(screen.getByLabelText('Find a student by name or a parent’s phone'), { target: { value: '555 0142' } })
    expect(screen.getByText('Ava Morris')).toBeInTheDocument()
    expect(screen.getByText('Dana Morris')).toBeInTheDocument()
  })

  it('never says nobody matched a phone it could not search', () => {
    h.search = {}
    h.contacts = { state: 'off', rows: [] }
    show()
    fireEvent.change(screen.getByLabelText('Find a student by name or a parent’s phone'), { target: { value: '555 0142' } })
    expect(screen.getByText('Parents’ phone numbers couldn’t be searched.')).toBeInTheDocument()
    expect(screen.queryByText(/No student called/)).toBeNull()
  })

  it('shows who is coming and what they said for a family expected today', () => {
    h.owing = [{ studentId: 'stu-1', studentName: 'Ava Morris', balance: 500, payerContact: { name: 'Dana Morris', source: 'guardian' }, promise: { id: 'p1', state: 'pending', promisedDate: '2027-02-10', amount: 500 } }]
    h.search = {}
    show()
    expect(screen.getByText('Dana Morris · Coming in today')).toBeInTheDocument()
  })

  it('says only what was recorded when a later request is refused', async () => {
    h.payables = { openInvoices: Array.from({ length: 21 }, (_, i) => bill(`b${String(i).padStart(2, '0')}`, '2027-01-01', 10)), previousBalanceRemaining: 0 }
    h.record.mockReset().mockResolvedValueOnce({ id: 'pay-1', amount: 200, receiptNumber: 'R-1' }).mockRejectedValueOnce({ response: { status: 400 } })
    show()
    fireEvent.click(take())
    expect(await screen.findByText(/\$10 was not recorded and is still owed/)).toBeInTheDocument()
    expect(screen.getByText('$200', { selector: '.ct-hero' })).toBeInTheDocument()
    expect(screen.queryByText('Paid up')).toBeNull()
    expect(screen.queryByText('Fee b20')).toBeNull()
  })

  it('does not send the next request once the connection has gone', async () => {
    h.payables = { openInvoices: Array.from({ length: 21 }, (_, i) => bill(`b${String(i).padStart(2, '0')}`, '2027-01-01', 10)), previousBalanceRemaining: 0 }
    h.record.mockReset().mockImplementation(async () => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
      return { id: 'pay-1', amount: 200, receiptNumber: 'R-1' }
    })
    show()
    fireEvent.click(take())
    expect(await screen.findByText(/\$10 was not recorded and is still owed/)).toBeInTheDocument()
    expect(h.record).toHaveBeenCalledTimes(1)
    expect(sessionStorage.getItem('ef.held-payments:school-1')).toBeNull()
    vi.restoreAllMocks()
  })

  it('shows on the receipt what each bill gets of a part payment', () => {
    show()
    type('50')
    const paper = screen.getByLabelText('Receipt preview')
    expect(paper.textContent).toContain('Fee a')
    expect(paper.textContent).not.toContain('Fee b')
    expect(paper.textContent).not.toContain('$200')
  })

  it('records both ticked bills, oldest first, with a key', async () => {
    show()
    type('300')
    fireEvent.click(take())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(1))
    expect(h.record.mock.calls[0]![0]).toMatchObject({
      amount: 300,
      gateway: 'cash',
      paidDate: '2027-02-10',
      applications: [{ invoiceId: 'a', amount: 200 }, { invoiceId: 'b', amount: 100 }],
      idempotencyKey: expect.any(String),
    })
  })

  it('does not take more than the ticked bills unless the extra goes back', () => {
    show()
    type('500')
    expect(screen.getByText('Choose where the $200 goes')).toBeTruthy()
    expect(take().disabled).toBe(true)
  })

  it('checks an unknown answer before taking it again, with the same key', async () => {
    h.record.mockRejectedValueOnce({ response: { status: 504 } })
    show()
    type('300')
    fireEvent.click(take())
    fireEvent.click(await screen.findByRole('button', { name: 'Check if it was recorded' }))
    expect(await screen.findByText('It was not recorded. You can take it again.')).toBeTruthy()
    fireEvent.click(take())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(2))
    expect(h.record.mock.calls[1]![0].idempotencyKey).toBe(h.record.mock.calls[0]![0].idempotencyKey)
  })
})

describe('a payment whose answer was lost, after leaving the counter', () => {
  it('takes nothing more until the same request is sent again', async () => {
    h.record.mockRejectedValueOnce({ response: { status: 504 } })
    const first = show()
    type('300')
    fireEvent.click(take())
    await screen.findByRole('button', { name: 'Check if it was recorded' })
    first.unmount()

    show()
    type('300')
    expect(take().disabled).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Send the same payment again' }))
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(2))
    expect(h.record.mock.calls[1]![0]).toEqual(h.record.mock.calls[0]![0])
    await waitFor(() => expect(sessionStorage.length).toBe(0))
  })
})

describe('the way out on a phone', () => {
  afterEach(() => Object.assign(frame, { phone: false, shellBar: false }))

  // The task bar names the task and holds no button (DK-16), so the page's foot always has Cancel.
  it('is in the foot while the task bar shows', () => {
    Object.assign(frame, { phone: true, shellBar: true })
    show()
    expect(screen.getAllByRole('button', { name: 'Cancel' })).toHaveLength(1)
  })

  it('is there on the first step too', () => {
    Object.assign(frame, { phone: true, shellBar: true })
    h.search = {}
    show()
    expect(screen.getAllByRole('button', { name: 'Cancel' })).toHaveLength(1)
  })
})

describe('the bills and the ways to pay', () => {
  it('opened on one bill, ticks only that one', () => {
    h.search = { studentId: 'stu-1', invoiceId: 'b', amount: '100' }
    show()
    expect(screen.getByText('1 of 2 ticked · oldest first')).toBeTruthy()
    expect(take().textContent).toBe('Take $100')
  })

  it('a bank transfer waits for the number on their slip', () => {
    show()
    fireEvent.click(screen.getByRole('radio', { name: 'Bank' }))
    expect(screen.getByText('Enter the number from their slip')).toBeTruthy()
    expect(take().disabled).toBe(true)
  })

  it('a refusal ends the key: the next Take is a new attempt', async () => {
    h.record.mockRejectedValueOnce({ response: { status: 400, data: { message: 'no' } } })
    show()
    fireEvent.click(take())
    await screen.findByRole('alert')
    await waitFor(() => expect(take().disabled).toBe(false))
    fireEvent.click(take())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(2))
    expect(h.record.mock.calls[1]![0].idempotencyKey).not.toBe(h.record.mock.calls[0]![0].idempotencyKey)
  })

  it('offers wallets only where the school takes them', () => {
    const { unmount } = show()
    expect(screen.queryByRole('button', { name: /eSewa/i })).toBeNull()
    unmount()
    h.archetype = 'PABSON'
    show()
    expect(screen.getByRole('button', { name: /eSewa/i })).toBeTruthy()
  })
})

describe('the jobs the office could already do', () => {
  it('records an earlier day and a note with the payment', async () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Paid today' }))
    fireEvent.change(screen.getByLabelText('Paid on'), { target: { value: '2027-02-09' } })
    fireEvent.change(screen.getByRole('textbox', { name: /Note/ }), { target: { value: 'Banked yesterday' } })
    fireEvent.click(take())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(1))
    expect(h.record.mock.calls[0]![0]).toMatchObject({ paidDate: '2027-02-09', notes: 'Banked yesterday' })
  })

  it('says cash taken for an earlier day leaves today’s drawer as it was', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Paid today' }))
    fireEvent.change(screen.getByLabelText('Paid on'), { target: { value: '2027-02-09' } })
    expect(screen.getByText(/the cash counts for/)).toBeTruthy()
    expect(screen.getByText('No change')).toBeTruthy()
  })

  it('will not take money dated after today', () => {
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Paid today' }))
    fireEvent.change(screen.getByLabelText('Paid on'), { target: { value: '2027-02-11' } })
    expect(screen.getByText('Check the day it was paid')).toBeTruthy()
    expect(take().disabled).toBe(true)
  })

  it('an approver gives a discount, with its reason, and the bill drops by it', async () => {
    h.approver = true
    h.payables = {
      openInvoices: [{ ...bill('a', '2027-01-01', 200), lineItems: [{ id: 'l1', feeStructureId: 'f1', description: 'Tuition', amount: 200, quantity: 1, total: 200 }] }],
      previousBalanceRemaining: 0,
    }
    show()
    fireEvent.click(screen.getByRole('button', { name: 'Discount' }))
    fireEvent.change(screen.getByLabelText('Discount on Tuition'), { target: { value: '50' } })
    expect(screen.getByText('Finish the discount')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Reason, printed on the receipt'), { target: { value: 'Sibling' } })
    expect(take().textContent).toBe('Take $150')
    fireEvent.click(take())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(1))
    expect(h.record.mock.calls[0]![0]).toMatchObject({ invoiceId: 'a', amount: 150, discounts: [{ lineItemId: 'l1', amount: 50 }], discountReason: 'Sibling' })
  })

  it('names a bill by all its fees, on the form and on the receipt', () => {
    h.payables = {
      openInvoices: [{ ...bill('a', '2027-01-01', 200), lineItems: [{ description: 'Tuition', total: 150 }, { description: 'Admission fee', total: 50 }] }],
      previousBalanceRemaining: 0,
    }
    show()
    expect(screen.getAllByText('Tuition and Admission fee').length).toBeGreaterThan(1)
  })

  it('offers no discount to someone who cannot give one', () => {
    show()
    expect(screen.queryByRole('button', { name: 'Discount' })).toBeNull()
  })
})

describe('today’s takings beside the search', () => {
  const day = { date: '2027-02-10', total: 500, paymentCount: 2, byMethod: { cash: 500 }, lastPaymentAt: null }

  it('are the server’s figures', () => {
    h.search = {}
    h.personas = ['admin']
    h.summary = { cashToday: day, paymentsByGateway: { cash: 2 } }
    show()
    expect(screen.getByText('2 receipts')).toBeInTheDocument()
    expect(screen.getByText('$500 in cash to count before you close')).toBeInTheDocument()
  })

  it('are never shown as zero when the answer is partial', () => {
    h.search = {}
    h.summary = { cashToday: day, paymentsByGateway: { cash: 2 }, truncated: true }
    show()
    expect(screen.getByText('Today’s takings didn’t load.')).toBeInTheDocument()
    expect(screen.queryByText(/receipts?$/)).toBeNull()
  })

  it('show the counter’s cash before and after to an admin, and only what is added to an accountant', () => {
    h.summary = { cashToday: day, paymentsByGateway: { cash: 2 } }
    h.personas = ['admin']
    const first = show()
    expect(screen.getByText('Cash in your drawer').nextElementSibling?.textContent).toBe('$500 → $800')
    first.unmount()
    h.personas = ['accountant']
    show()
    expect(screen.getByText('Cash in your drawer').nextElementSibling?.textContent).toBe('+ $300')
  })
})

describe('with no internet', () => {
  const offline = () => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  afterEach(() => vi.restoreAllMocks())

  it('turns Take off, says why, and keeps what was typed', () => {
    offline()
    show()
    type('150')
    expect(take().disabled).toBe(true)
    expect(screen.getByRole('status').textContent).toContain('Taking a payment needs a connection.')
    expect((screen.getByLabelText('Amount received') as HTMLInputElement).value).toBe('150')
    expect(h.record).not.toHaveBeenCalled()
  })

  it('says what stays while there is no connection', () => {
    offline()
    show()
    expect(screen.getByRole('status').textContent).toBe('No internet. Taking a payment needs a connection. What you typed stays while this page is open.')
  })
})

describe('with the keyboard', () => {
  it('lands on what was taken once the money is recorded', async () => {
    show()
    type('300')
    fireEvent.click(take())
    const amount = await screen.findByText('$300', { selector: '.ct-hero' })
    await waitFor(() => expect(amount).toHaveFocus())
  })

  it('moves between the ways to pay with the arrows, and holds them while an answer is unknown', async () => {
    h.record.mockRejectedValueOnce({ response: { status: 504 } })
    show()
    const cash = screen.getByRole('radio', { name: 'Cash' })
    fireEvent.keyDown(cash, { key: 'ArrowRight' })
    expect(cash).not.toBeChecked()
    fireEvent.keyDown(screen.getByRole('radio', { checked: true }), { key: 'ArrowLeft' })
    expect(cash).toBeChecked()
    fireEvent.click(take())
    await screen.findByRole('button', { name: 'Check if it was recorded' })
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled()
  })
})
