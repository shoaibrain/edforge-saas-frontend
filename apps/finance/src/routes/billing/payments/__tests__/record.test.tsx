/**
 * Take a payment on a wide screen (F-5): a child opens with what they owe
 * (fees billed twice left out) and the amount filled with what is ticked, the
 * money spreads oldest first, and Take sends the shape the server stores: one
 * invoice alone by invoiceId, a sibling's bill picked from "Also in this
 * family" together by applications with the family. A retry keeps its
 * idempotency key; a refusal ends it; bank transfers can't over-pay; a payment
 * minutes ago warns before it is taken again.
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
  share: vi.fn(),
  history: [] as unknown[],
  familyOpen: [] as unknown[],
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useRecordManualPayment: () => ({ mutateAsync: h.record }),
    useStudentsPayables: (_s: string, ids: string[]) => ids.map((id) => ({ data: h.payables[id] ?? { openInvoices: [], previousBalanceRemaining: 0 }, isLoading: false, isError: false, dataUpdatedAt: 1, refetch: h.refetch })),
    useStudentFamily: (_s: string, id: string | null) => ({ data: id ? (h.family ?? { family: null, siblings: [] }) : undefined, isLoading: false }),
    useFamiliesMembers: () => [],
    useFamilySearch: () => ({ data: undefined, isFetching: false }),
    useFamily: () => ({ data: undefined }),
    useFeeStructures: () => ({ data: [{ id: 'adm', frequency: 'one_time' }, { id: 'tui', frequency: 'monthly' }] }),
    useInvoice: (_s: string, id: string) => ({ data: id ? h.invoice : undefined }),
    usePayerPayments: () => ({ data: h.history }),
    useFamilyOpenInvoices: (_s: string, id: string | null) => ({ data: id ? { familyId: id, openInvoices: h.familyOpen } : undefined }),
    useCloseDrawer: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useSearchStudents: () => ({ data: [] }),
    useDownloadReceiptPdf: () => ({ mutate: h.pdf, isPending: false }),
  }
})
vi.mock('../../../../lib/share-receipt', () => ({ useShareReceipt: () => ({ mutate: h.share, isPending: false }) }))
vi.mock('../../../../components/billing/take-payment/useCounterDesk', () => ({
  useCounterDesk: () => ({ accountant: false, accountsLoading: false, accountsFailed: false, retryAccounts: vi.fn(), expected: [], owing: [], drawer: { total: 0, count: 0, methods: [], cash: 0, since: null, last: null, rows: [] }, drawerLoading: false, drawerFailed: false, drawerShort: false, taken: [] }),
}))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
  useSchoolCurrency: () => 'NPR',
}))
vi.mock('@tanstack/react-router', () => ({ useSearch: () => h.search, useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { state: { studentName: h.carried } } }), useNavigate: () => h.navigate, useRouter: () => ({ history: { canGoBack: () => false, back: vi.fn() } }), Link: ({ children, params }: { children: ReactNode; params?: { paymentId?: string } }) => <a href={`/payments/${params?.paymentId ?? ''}/receipt`}>{children}</a> }))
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

const amount = () => screen.getByLabelText('Amount received') as HTMLInputElement
const type = (v: string) => fireEvent.change(amount(), { target: { value: v } })
const takeButton = () => within(document.querySelector('[data-save-bar]') as HTMLElement).getByRole('button') as HTMLButtonElement
const sent = (i = 0) => h.record.mock.calls[i]![0]

beforeEach(() => {
  h.record.mockReset().mockResolvedValue({ id: 'pay-1', amount: 0, receiptNumber: 'RCP-1' })
  h.navigate.mockReset()
  h.refetch.mockReset()
  h.pdf.mockReset()
  h.share.mockReset()
  h.payables = {}
  h.family = null
  h.invoice = undefined
  h.search = { studentId: ELDER }
  h.carried = 'Asha Thakur'
  h.history = []
  h.familyOpen = []
})

describe('one child', () => {
  beforeEach(() => {
    h.payables[ELDER] = { openInvoices: [inv('inv-a', ELDER, '2026-09-01', 4000, 'tui'), inv('inv-b', ELDER, '2026-10-01', 20000, 'adm'), inv('inv-c', ELDER, '2026-10-20', 20000, 'adm')], previousBalanceRemaining: 0 }
  })

  it('opens on the child with what is ticked filled in, and the fee billed twice left out', () => {
    render(<RecordPaymentPage />)
    expect(screen.getByText('Billed twice, so left out. Tick it to pay it anyway.')).toBeTruthy()
    expect(amount().value).toBe('24000')
    expect(takeButton().textContent).toBe('Take NPR 24,000')
    expect(screen.getByRole('group', { name: 'Receipt preview' }).textContent).toContain('NPR 24,000')
  })

  it('spreads the money oldest first and records one invoice by invoiceId', async () => {
    render(<RecordPaymentPage />)
    type('4000')
    fireEvent.click(takeButton())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(1))
    expect(sent()).toMatchObject({ invoiceId: 'inv-a', amount: 4000, gateway: 'cash', paidDate: '2026-11-20' })
    expect(sent().applications).toBeUndefined()
    expect(sent().idempotencyKey).toBeTruthy()
  })

  it('cash over what is owed is change, and only what is owed is sent', async () => {
    render(<RecordPaymentPage />)
    type('30000')
    expect(screen.getByText('Give back').closest('p')?.textContent).toBe('Give back NPR 6,000')
    fireEvent.click(takeButton())
    await waitFor(() => expect(h.record).toHaveBeenCalled())
    expect(sent()).toMatchObject({ amount: 24000, applications: [{ invoiceId: 'inv-a', amount: 4000 }, { invoiceId: 'inv-b', amount: 20000 }] })
  })

  it('a bank transfer can not over-pay, and needs its reference, which goes with the payment', async () => {
    render(<RecordPaymentPage />)
    fireEvent.click(screen.getByRole('radio', { name: 'Bank' }))
    type('30000')
    expect(takeButton().textContent).toMatch(/can't pay more than is owed/)
    type('100')
    expect(takeButton().textContent).toBe('Type the bank reference')
    fireEvent.click(takeButton())
    expect(h.record).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Voucher or transfer number'), { target: { value: ' TX-2083-1 ' } })
    expect(screen.getByRole('group', { name: 'Receipt preview' }).textContent).toContain('TX-2083-1')
    fireEvent.click(takeButton())
    await waitFor(() => expect(h.record).toHaveBeenCalled())
    expect(sent()).toMatchObject({ gateway: 'bank_transfer', amount: 100, referenceNumber: 'TX-2083-1' })
  })

  it('an answer that never arrived keeps the form, and the retry sends the same key', async () => {
    h.record.mockRejectedValueOnce({ response: { status: 504 } })
    render(<RecordPaymentPage />)
    type('100')
    fireEvent.click(takeButton())
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    expect(h.refetch).toHaveBeenCalled()
    fireEvent.click(takeButton())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(2))
    expect(sent(1).idempotencyKey).toBe(sent(0).idempotencyKey)
  })

  it('Done offers Print, Share and the account, with the receipt numbered beside it', async () => {
    h.record.mockResolvedValue({ id: 'pay-9', amount: 100, receiptNumber: 'RCP-0009' })
    render(<RecordPaymentPage />)
    type('100')
    fireEvent.click(takeButton())
    expect(await screen.findByText('Received from Asha Thakur by Cash. Receipt RCP-0009 sent in the app.')).toBeTruthy()
    expect(screen.getByRole('group', { name: 'Receipt preview' }).textContent).toContain('RCP-0009')
    expect(document.querySelector('[data-save-bar]')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Print' }))
    expect(h.pdf).toHaveBeenCalledWith({ schoolId: 'school-1', paymentId: 'pay-9', receiptNumber: 'RCP-0009' })
    fireEvent.click(screen.getByRole('button', { name: 'Share' }))
    expect(h.share).toHaveBeenCalledWith(expect.objectContaining({ paymentId: 'pay-9', schoolId: 'school-1', receiptNumber: 'RCP-0009' }), expect.anything())
    expect(screen.getByRole('button', { name: 'Next payment' })).toBeTruthy()
  })
})

describe('a refusal', () => {
  it('a server answer ends the key: taking it again is a new attempt', async () => {
    h.payables[ELDER] = { openInvoices: [inv('inv-a', ELDER, '2026-09-01', 4000, 'tui')], previousBalanceRemaining: 0 }
    h.record.mockRejectedValueOnce({ response: { status: 409, data: { code: 'PAYMENT_APPLICATION_EXCEEDS_DUE', message: 'stale' } } })
    render(<RecordPaymentPage />)
    type('100')
    fireEvent.click(takeButton())
    await waitFor(() => expect(screen.getByRole('alert')).toBeTruthy())
    fireEvent.click(takeButton())
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(2))
    expect(sent(1).idempotencyKey).not.toBe(sent(0).idempotencyKey)
  })
})

describe('also in this family', () => {
  beforeEach(() => {
    h.family = { family: { id: 'fam-1', name: 'Thakur family', primaryContact: { name: 'Ram Thakur' } }, siblings: [{ studentId: ELDER, studentName: 'Asha Thakur' }, { studentId: YOUNGER, studentName: 'Bikash Thakur' }] }
    h.payables[ELDER] = { openInvoices: [inv('inv-a', ELDER, '2026-09-01', 4100, 'tui')], previousBalanceRemaining: 0 }
    h.payables[YOUNGER] = { openInvoices: [inv('inv-y', YOUNGER, '2026-09-15', 3000, 'tui')], previousBalanceRemaining: 0 }
    h.familyOpen = [{ invoiceId: 'inv-y', invoiceNumber: 'INV-Y', studentId: YOUNGER, studentName: 'Bikash Thakur', amountDue: 3000, dueDate: '2026-09-15', status: 'issued' }]
  })

  it('a sibling bill is offered unticked and is not paid', async () => {
    render(<RecordPaymentPage />)
    const sibling = screen.getByRole('checkbox', { name: 'Add Bikash’s bill INV-Y' }) as HTMLInputElement
    expect(sibling.checked).toBe(false)
    expect(screen.getByText('Ram Thakur pays for both')).toBeTruthy()
    fireEvent.click(takeButton())
    await waitFor(() => expect(h.record).toHaveBeenCalled())
    expect(sent()).toMatchObject({ invoiceId: 'inv-a', amount: 4100 })
    expect(sent().familyId).toBeUndefined()
  })

  it('a ticked sibling bill pays together on one family receipt', async () => {
    render(<RecordPaymentPage />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Add Bikash’s bill INV-Y' }))
    await waitFor(() => expect(amount().value).toBe('7100'))
    fireEvent.click(takeButton())
    await waitFor(() => expect(h.record).toHaveBeenCalled())
    expect(sent()).toMatchObject({ familyId: 'fam-1', amount: 7100, applications: [{ invoiceId: 'inv-a' }, { invoiceId: 'inv-y' }] })
  })
})

describe('opened on one invoice', () => {
  it('ticks only that invoice with the amount typed', async () => {
    h.search = { invoiceId: 'inv-b', amount: '500' }
    h.invoice = inv('inv-b', ELDER, '2026-10-01', 2000, 'tui')
    h.payables[ELDER] = { openInvoices: [inv('inv-a', ELDER, '2026-09-01', 4000, 'tui'), inv('inv-b', ELDER, '2026-10-01', 2000, 'tui')], previousBalanceRemaining: 0 }
    render(<RecordPaymentPage />)
    await waitFor(() => expect(amount().value).toBe('500'))
    fireEvent.click(takeButton())
    await waitFor(() => expect(h.record).toHaveBeenCalled())
    expect(sent()).toMatchObject({ invoiceId: 'inv-b', amount: 500 })
  })
})

describe('a payment minutes ago', () => {
  it('warns, and the button says it is taken again', () => {
    h.payables[ELDER] = { openInvoices: [inv('inv-a', ELDER, '2026-09-01', 4000, 'tui')], previousBalanceRemaining: 0 }
    h.history = [{ id: 'pay-0', receiptNumber: 'RCP-0', amount: 4000, status: 'completed', paidDate: new Date(Date.now() - 3 * 60_000).toISOString(), createdAt: new Date(Date.now() - 3 * 60_000).toISOString() }]
    render(<RecordPaymentPage />)
    expect(within(screen.getByRole('alert')).getByText('Paid 3 minutes ago')).toBeTruthy()
    expect(takeButton().textContent).toBe('Take it again · NPR 4,000')
    fireEvent.click(screen.getByRole('button', { name: 'Open RCP-0' }))
    expect(h.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: '/payments/$paymentId/receipt', params: { paymentId: 'pay-0' } }))
  })
})
