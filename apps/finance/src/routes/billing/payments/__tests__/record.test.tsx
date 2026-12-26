/**
 * Take a payment: a child opens with what they owe (fees billed twice left
 * out), the amount starts empty and spreads oldest first, and Record sends
 * the shape the server stores: one invoice alone by invoiceId, brothers and
 * sisters together by applications with the family, a sibling's earlier
 * balance on its own receipt. A retry keeps its idempotency key; a refusal
 * keeps the form; bank transfers can't over-pay; cheques need their number.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render as rtlRender, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type * as FinanceServices from '@edforge/finance-services'
import en from '@edforge/i18n/locales/en/payments.json'

const ELDER = 'stu-elder'
const YOUNGER = 'stu-younger'
const inv = (id: string, studentId: string, due: string, owed: number, fee: string, extra: Record<string, unknown> = {}) => ({
  id, invoiceNumber: id.toUpperCase(), studentId, studentName: studentId === ELDER ? 'Asha Thakur' : 'Bikash Thakur', status: 'issued',
  dueDate: due, issuedDate: due, amountDue: owed, amountPaid: 0, grandTotal: owed, lineItems: [{ feeStructureId: fee, description: fee === 'adm' ? 'Admission Fee' : 'Tuition', total: owed }], ...extra,
})

const h = vi.hoisted(() => ({
  record: vi.fn(),
  navigate: vi.fn(),
  refetch: vi.fn(),
  payables: {} as Record<string, { openInvoices: unknown[]; previousBalanceRemaining: number; account?: unknown }>,
  family: null as null | { family: { id: string; name: string; primaryContact: { name: string } }; siblings: Array<{ studentId: string; studentName: string }> },
  invoice: undefined as unknown,
  search: {} as Record<string, string>,
  carried: undefined as string | undefined,
  pdf: vi.fn(),
  today: { data: undefined as unknown, isError: false, refetch: vi.fn() },
  todayArgs: [] as unknown[][],
  history: [] as unknown[],
  historyArgs: [] as unknown[][],
}))

vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePermission: () => true, usePersonas: () => ['accountant'] }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useRecordManualPayment: () => ({ mutateAsync: h.record }),
    useStudentsPayables: (_s: string, ids: string[]) => ids.map((id) => ({ data: h.payables[id] ?? { openInvoices: [], previousBalanceRemaining: 0 }, isLoading: false, isError: false, dataUpdatedAt: 1, refetch: h.refetch })),
    useStudentFamily: (_s: string, id: string | null) => ({ data: id ? (h.family ?? { family: null, siblings: [] }) : undefined, isLoading: false }),
    useFamiliesMembers: () => [],
    useSchoolFamilies: () => ({ data: [] }),
    useLoadSchoolFamilies: () => () => {},
    useFeeStructures: () => ({ data: [{ id: 'adm', frequency: 'one_time' }, { id: 'tui', frequency: 'monthly' }] }),
    useInvoice: (_s: string, id: string) => ({ data: id ? h.invoice : undefined }),
    useSchoolPaymentHistory: (...args: unknown[]) => (h.historyArgs.push(args), { data: h.history }),
    usePaymentsSummary: (...args: unknown[]) => (h.todayArgs.push(args), h.today),
    useSearchStudents: () => ({ data: [] }),
    useDownloadReceiptPdf: () => ({ mutate: h.pdf, isPending: false }),
  }
})
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
}))
vi.mock('@tanstack/react-router', () => ({ useSearch: () => h.search, useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { state: { studentName: h.carried } } }), useNavigate: () => h.navigate, Link: ({ children, params }: { children: ReactNode; params?: { paymentId?: string } }) => <a href={`/payments/${params?.paymentId ?? ''}/receipt`}>{children}</a> }))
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

import RecordPaymentPage from '../record'

const render = (ui: ReactNode) => rtlRender(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>)
import { paymentsSummaryOf } from '../../../../lib/finance/__tests__/summary-fixture'

const amount = () => screen.getByLabelText('Amount received') as HTMLInputElement
const type = (v: string) => fireEvent.change(amount(), { target: { value: v } })
const recordButton = () => screen.getByRole('button', { name: /^Record|^Type|^Tick|^Pick|^A |^Loading/ }) as HTMLButtonElement
const sent = (i = 0) => h.record.mock.calls[i]![0]

beforeEach(() => {
  sessionStorage.clear()
  h.record.mockReset().mockResolvedValue({ id: 'pay-1', amount: 0, receiptNumber: 'RCP-1' })
  h.navigate.mockReset()
  h.refetch.mockReset()
  h.payables = {}
  h.family = null
  h.invoice = undefined
  h.search = { studentId: ELDER }
  h.carried = 'Asha Thakur'
  h.today = { data: undefined, isError: false, refetch: vi.fn() }
  h.todayArgs = []
  h.history = []
  h.historyArgs = []
})

describe('one child', () => {
  beforeEach(() => {
    h.payables[ELDER] = { openInvoices: [inv('inv-a', ELDER, '2026-09-01', 4000, 'tui'), inv('inv-b', ELDER, '2026-10-01', 20000, 'adm'), inv('inv-c', ELDER, '2026-10-20', 20000, 'adm')], previousBalanceRemaining: 0 }
  })

  it('opens on the child with the amount empty and the repeated fee left out', () => {
    render(<RecordPaymentPage />)
    expect(amount().value).toBe('')
    expect(screen.getByText('1 duplicate left out · NPR 20,000 · not collecting')).toBeTruthy()
    expect(recordButton().textContent).toBe('Type the amount received')
  })

  it('spreads the money oldest first and records one invoice by invoiceId', async () => {
    render(<RecordPaymentPage />)
    fireEvent.click(screen.getAllByRole('button', { name: 'Only this' })[0]!)
    type('4000')
    fireEvent.click(recordButton())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({ invoiceId: 'inv-a', amount: 4000, gateway: 'cash', paidDate: '2026-11-20' })
    expect(sent().applications).toBeUndefined()
    expect(sent().idempotencyKey).toBeTruthy()
  })

  it('cash over what is owed is change, and only what is owed is sent', async () => {
    render(<RecordPaymentPage />)
    type('30000')
    expect(screen.getByText(/Give back NPR 6,000 in change/)).toBeTruthy()
    fireEvent.click(recordButton())
    await waitFor(() => expect(h.record).toHaveBeenCalled())
    expect(sent()).toMatchObject({ amount: 24000, applications: [{ invoiceId: 'inv-a', amount: 4000 }, { invoiceId: 'inv-b', amount: 20000 }] })
  })

  it('a bank transfer can not over-pay, and needs its reference', () => {
    render(<RecordPaymentPage />)
    fireEvent.click(screen.getByRole('radio', { name: /Bank/ }))
    type('30000')
    expect(recordButton().textContent).toMatch(/can't pay more than is owed/)
    type('100')
    expect(recordButton().textContent).toBe('Type the bank reference')
  })

  it('an answer that never arrived keeps the form, and only the same payment can go again', async () => {
    h.record.mockRejectedValueOnce({ response: { status: 504 } })
    render(<RecordPaymentPage />)
    type('100')
    fireEvent.click(recordButton())
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('This payment may have been recorded'))
    expect(h.refetch).toHaveBeenCalled()
    // Recording waits; the held notice sends that same payment.
    fireEvent.click(screen.getByRole('button', { name: 'Settle the payment above first.' }))
    expect(h.record).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Send the same payment again' }))
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(2))
    expect(sent(1)).toEqual(sent(0))
  })

  it('a recorded payment links to its receipt and offers the PDF', async () => {
    h.record.mockResolvedValue({ id: 'pay-9', amount: 100, receiptNumber: 'RCP-0009' })
    render(<RecordPaymentPage />)
    type('100')
    fireEvent.click(recordButton())
    expect((await screen.findByRole('link', { name: 'RCP-0009' })).getAttribute('href')).toBe('/payments/pay-9/receipt')
    fireEvent.click(screen.getByRole('button', { name: 'Open receipt' }))
    expect(h.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/payments/$paymentId/receipt', params: { paymentId: 'pay-9' } }))
    fireEvent.click(screen.getByRole('button', { name: 'Receipt PDF' }))
    expect(h.pdf).toHaveBeenCalledWith({ schoolId: 'school-1', paymentId: 'pay-9', receiptNumber: 'RCP-0009' })
  })
})

describe('a refusal', () => {
  it('a server answer ends the key: pressing Record again is a new attempt', async () => {
    h.payables[ELDER] = { openInvoices: [inv('inv-a', ELDER, '2026-09-01', 4000, 'tui')], previousBalanceRemaining: 0 }
    h.record.mockRejectedValueOnce({ response: { status: 409, data: { code: 'PAYMENT_APPLICATION_EXCEEDS_DUE', message: 'stale' } } })
    render(<RecordPaymentPage />)
    type('100')
    fireEvent.click(recordButton())
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    fireEvent.click(recordButton())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(2))
    expect(sent(1).idempotencyKey).not.toBe(sent(0).idempotencyKey)
  })
})

describe('brothers and sisters', () => {
  beforeEach(() => {
    h.family = { family: { id: 'fam-1', name: 'Thakur family', primaryContact: { name: 'Ram Thakur' } }, siblings: [{ studentId: ELDER, studentName: 'Asha Thakur' }, { studentId: YOUNGER, studentName: 'Bikash Thakur' }] }
    h.payables[ELDER] = { openInvoices: [inv('inv-a', ELDER, '2026-09-01', 4100, 'tui')], previousBalanceRemaining: 0 }
    h.payables[YOUNGER] = { openInvoices: [inv('inv-y', YOUNGER, '2026-09-15', 3000, 'tui')], previousBalanceRemaining: 0 }
  })

  it('come along as chips and pay together on one family receipt', async () => {
    render(<RecordPaymentPage />)
    expect(screen.getByRole('heading', { name: 'Thakur family' })).toBeTruthy()
    expect(within(screen.getByRole('group', { name: 'Brothers and sisters' })).getAllByRole('checkbox')).toHaveLength(2)
    type('7100')
    fireEvent.click(recordButton())
    await waitFor(() => expect(h.record).toHaveBeenCalled())
    expect(sent()).toMatchObject({ familyId: 'fam-1', amount: 7100, applications: [{ invoiceId: 'inv-a' }, { invoiceId: 'inv-y' }] })
  })

  it('one invoice with a sibling\'s earlier balance records as two receipts, never a refusal', async () => {
    h.payables[YOUNGER] = { openInvoices: [], previousBalanceRemaining: 3000 }
    render(<RecordPaymentPage />)
    type('7100')
    fireEvent.click(recordButton())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(2))
    expect(sent(0)).toMatchObject({ invoiceId: 'inv-a', amount: 4100 })
    expect(sent(1)).toMatchObject({ amount: 3000, applications: [{ targetType: 'opening_balance', studentId: YOUNGER, amount: 3000 }] })
  })

  it('a child left out is not paid', async () => {
    render(<RecordPaymentPage />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Include Bikash Thakur' }))
    type('7100')
    fireEvent.click(recordButton())
    await waitFor(() => expect(h.record).toHaveBeenCalled())
    expect(sent()).toMatchObject({ invoiceId: 'inv-a', amount: 4100 })
  })
})

describe('opened on one invoice', () => {
  it('ticks only that invoice with the amount typed', async () => {
    h.search = { invoiceId: 'inv-b', amount: '500' }
    h.invoice = inv('inv-b', ELDER, '2026-10-01', 2000, 'tui')
    h.payables[ELDER] = { openInvoices: [inv('inv-a', ELDER, '2026-09-01', 4000, 'tui'), inv('inv-b', ELDER, '2026-10-01', 2000, 'tui')], previousBalanceRemaining: 0 }
    render(<RecordPaymentPage />)
    await waitFor(() => expect(amount().value).toBe('500'))
    fireEvent.click(recordButton())
    await waitFor(() => expect(h.record).toHaveBeenCalled())
    expect(sent()).toMatchObject({ invoiceId: 'inv-b', amount: 500 })
  })
})

describe('today, in the header', () => {
  it("shows what came in today after refunds and how many payments, from the server's school day", () => {
    h.today = { data: paymentsSummaryOf({ netCollected: 6500, completed: { count: 2, amount: 4500 }, partiallyRefunded: { count: 1, amount: 3000, refundedAmount: 1000, netAmount: 2000 } }), isError: false, refetch: vi.fn() }
    render(<RecordPaymentPage />)
    expect(h.todayArgs[0]).toEqual(['school-1', { from: '2026-11-20', to: '2026-11-20' }, { enabled: true }])
    const header = screen.getAllByRole('banner')[0]!
    expect(within(header).getByText('NPR 6,500')).toBeTruthy()
    expect(within(header).getByText('3 payments today, after refunds')).toBeTruthy()
    expect(within(header).queryByText(/drawer/i)).toBeNull()
  })

  it('a failed total says so and reads it again on Try again', () => {
    h.today = { data: undefined, isError: true, refetch: vi.fn() }
    render(<RecordPaymentPage />)
    const header = screen.getAllByRole('banner')[0]!
    fireEvent.click(within(header).getByRole('button', { name: en.takePayment.today.retry }))
    expect(h.today.refetch).toHaveBeenCalled()
  })

  it("warns that they already paid today from the payer's account, and reads no payment list (S3-11)", () => {
    h.payables[ELDER] = { openInvoices: [inv('inv-a', ELDER, '2026-09-01', 4000, 'tui')], previousBalanceRemaining: 0, account: { studentId: ELDER, studentName: 'Asha Thakur', lastPaymentDate: '2026-11-20T04:15:00Z' } }
    render(<RecordPaymentPage />)
    expect(screen.getByText(/A payment was already recorded for .* today\./)).toBeTruthy()
    expect(h.historyArgs).toEqual([])
  })

  it('reads no payment list before or after anyone is picked', () => {
    h.search = {}
    render(<RecordPaymentPage />)
    expect(h.historyArgs).toEqual([])
  })
})
