/**
 * The phone counter (#717 spec §5.2) on the same route and the same rules as
 * the desktop one: no school-wide reads, oldest first, the button says the
 * amount and how, the reference a bank transfer needs, "already paid today"
 * from the account, then the receipt into the parent's hand and the next
 * student.
 */
import { describe, it, expect, vi, beforeEach, beforeAll, afterAll } from 'vitest'
import { resetViewport, setPhone } from '../../../../../../../test-utils/phone'
import { render as rtlRender, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import type * as FinanceServices from '@edforge/finance-services'
import en from '@edforge/i18n/locales/en/payments.json'

const STUDENT = 'stu-1'
const inv = (id: string, due: string, owed: number) => ({
  id, invoiceNumber: id.toUpperCase(), studentId: STUDENT, studentName: 'Asha Thakur', status: 'issued',
  dueDate: due, issuedDate: due, amountDue: owed, amountPaid: 0, grandTotal: owed, lineItems: [{ feeStructureId: 'tui', description: 'Tuition', total: owed }],
  // Each month's tuition is its own bill; without a period the counter reads them as one fee billed twice (S1-11).
  billingPeriod: due.slice(0, 7),
})

const h = vi.hoisted(() => ({
  record: vi.fn(),
  navigate: vi.fn(),
  share: vi.fn(),
  pdf: vi.fn(),
  payables: {} as Record<string, { openInvoices: unknown[]; previousBalanceRemaining: number }>,
  search: {} as Record<string, string>,
  carried: undefined as string | undefined,
  account: null as null | Record<string, unknown>,
  found: [] as unknown[],
  todayArgs: [] as unknown[][],
  historyArgs: [] as unknown[][],
  familiesArgs: [] as unknown[][],
}))

vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePermission: () => true, usePersonas: () => ['accountant'] }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    getStudentAccounts: vi.fn(async () => ({ items: h.account ? [h.account] : [], hasMore: false })),
    useRecordManualPayment: () => ({ mutateAsync: h.record }),
    // The payer's account comes with what they owe (S3-11): no separate account read.
    useStudentsPayables: (_s: string, ids: string[]) => ids.map((id) => ({ data: { ...(h.payables[id] ?? { openInvoices: [], previousBalanceRemaining: 0 }), account: h.account?.studentId === id ? h.account : null }, isLoading: false, isError: false, dataUpdatedAt: 1, refetch: vi.fn() })),
    useStudentFamily: (_s: string, id: string | null) => ({ data: id ? { family: null, siblings: [] } : undefined, isLoading: false }),
    useFamiliesMembers: () => [],
    useSchoolFamilies: (...args: unknown[]) => (h.familiesArgs.push(args), { data: [] }),
    useLoadSchoolFamilies: () => () => {},
    useFeeStructures: () => ({ data: [{ id: 'tui', frequency: 'monthly' }] }),
    useInvoice: () => ({ data: undefined }),
    useSchoolPaymentHistory: (...args: unknown[]) => (h.historyArgs.push(args), { data: [] }),
    usePaymentsSummary: (...args: unknown[]) => (h.todayArgs.push(args), { data: undefined, isError: false, refetch: vi.fn() }),
    useSearchStudents: (_s: string, q: string) => ({ data: q.length >= 2 ? h.found : [], isLoading: false, isError: false, refetch: vi.fn() }),
    useDownloadReceiptPdf: () => ({ mutate: h.pdf, isPending: false }),
  }
})
vi.mock('../../../../lib/share-receipt', () => ({ useShareReceipt: () => ({ mutate: h.share, isPending: false }) }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettingsReady: () => true,
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', dateFormat: 'YYYY-MM-DD', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
}))
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => h.search,
  useRouterState: ({ select }: { select: (s: unknown) => unknown }) => select({ location: { state: { studentName: h.carried } } }),
  useNavigate: () => h.navigate,
  useRouter: () => ({ history: { canGoBack: () => false, back: vi.fn() } }),
  Link: ({ children }: { children: ReactNode }) => <a href="/">{children}</a>,
}))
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

beforeAll(() => setPhone())
afterAll(() => resetViewport())

beforeEach(() => {
  h.record.mockReset().mockResolvedValue({ id: 'pay-1', amount: 4000, receiptNumber: 'RCP-1' })
  h.navigate.mockReset()
  h.share.mockReset()
  h.payables = { [STUDENT]: { openInvoices: [inv('inv-a', '2026-09-01', 4000), inv('inv-b', '2026-12-01', 6000)], previousBalanceRemaining: 0 } }
  h.search = { studentId: STUDENT }
  h.carried = 'Asha Thakur'
  h.account = { id: 'acc-1', studentId: STUDENT, studentName: 'Asha Thakur', balance: 10000, lastPaymentDate: null }
  h.found = []
  h.todayArgs = []
  h.historyArgs = []
  h.familiesArgs = []
})

describe('the phone counter', () => {
  it('opens on the student with what they owe and makes no school-wide reads', () => {
    render(<RecordPaymentPage />)
    expect(screen.getByRole('heading', { level: 1, name: 'Take a payment' })).toBeTruthy()
    expect(screen.getByText('Asha Thakur')).toBeTruthy()
    // What they owe, and both months ticked to pay ("All ticked").
    expect(screen.getAllByText('NPR 10,000')).toHaveLength(2)
    expect(screen.getByRole('button', { name: /^All ticked\s*NPR 10,000$/ })).toBeTruthy()
    expect(screen.getByText(/NPR 4,000 late · 80 days/)).toBeTruthy()
    expect(h.historyArgs.every((args) => (args[1] as { enabled: boolean }).enabled === false)).toBe(true)
    expect(h.todayArgs.every((args) => (args[2] as { enabled: boolean }).enabled === false)).toBe(true)
    expect(h.familiesArgs.every((args) => args[0] === '')).toBe(true)
    expect(document.querySelector('table')).toBeNull()
  })

  it('records oldest first, then hands over the receipt and starts the next student', async () => {
    render(<RecordPaymentPage />)
    type('4000')
    expect(screen.getByText('Still owed after this: NPR 6,000')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Record NPR 4,000 in cash' }))
    await waitFor(() => expect(h.record).toHaveBeenCalledTimes(1))
    expect(h.record.mock.calls[0]![0]).toMatchObject({ invoiceId: 'inv-a', amount: 4000, gateway: 'cash', paidDate: '2026-11-20' })
    expect(h.record.mock.calls[0]![0].idempotencyKey).toBeTruthy()

    expect(await screen.findByText('received in cash from Asha Thakur')).toBeTruthy()
    expect(screen.getByText(/Receipt RCP-1/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Share on Viber or WhatsApp' }))
    expect(h.share).toHaveBeenCalledWith(expect.objectContaining({ paymentId: 'pay-1', schoolId: 'school-1', receiptNumber: 'RCP-1' }), expect.anything())
    fireEvent.click(screen.getByRole('button', { name: 'Download PDF to print' }))
    expect(h.pdf).toHaveBeenCalledWith({ schoolId: 'school-1', paymentId: 'pay-1', receiptNumber: 'RCP-1' })

    fireEvent.click(screen.getByRole('button', { name: 'Next student' }))
    expect(await screen.findByRole('searchbox')).toBeTruthy()
  })

  it('a bank transfer waits for its reference', async () => {
    render(<RecordPaymentPage />)
    type('4000')
    fireEvent.click(screen.getByRole('radio', { name: 'Bank transfer' }))
    const record = screen.getByRole('button', { name: 'Take a payment' }) as HTMLButtonElement
    expect(record.disabled).toBe(true)
    expect(screen.getByText('Type the bank reference')).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Bank reference'), { target: { value: 'TXN-77' } })
    fireEvent.click(screen.getByRole('button', { name: 'Record NPR 4,000 by bank transfer' }))
    await waitFor(() => expect(h.record).toHaveBeenCalled())
    expect(h.record.mock.calls[0]![0]).toMatchObject({ gateway: 'bank_transfer', referenceNumber: 'TXN-77' })
  })

  it('warns from the account when the student already paid today', async () => {
    h.account = { ...h.account, lastPaymentDate: '2026-11-20T04:15:00Z' }
    render(<RecordPaymentPage />)
    expect(await screen.findByText(/A payment was already recorded for Asha Thakur today/)).toBeTruthy()
  })

  it('with nobody picked, it opens on the search; a pick sets who pays', async () => {
    h.search = {}
    h.found = [{ studentId: STUDENT, fullName: 'Asha Thakur', firstName: 'Asha', lastName: 'Thakur', currentGradeLevel: '5', studentNumber: '2081-042', status: 'active' }]
    render(<RecordPaymentPage />)
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'as' } })
    fireEvent.click(await screen.findByRole('button', { name: /Asha Thakur/ }, { timeout: 2000 }))
    expect(await screen.findByLabelText('Amount received')).toBeTruthy()
  })
})
