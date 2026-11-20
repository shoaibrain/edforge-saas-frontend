/**
 * The Payments page: every payment shape names its student and what it paid
 * for (server `targets`, or the older fields without them); search narrows
 * the loaded year; a row opens in the quick look and closes on Esc; two
 * ticked payments that look like one recorded twice offer to void the later.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import en from '@edforge/i18n/locales/en/payments.json'

const state = vi.hoisted(() => ({ rows: [] as unknown[], search: {} as Record<string, unknown>, navigate: vi.fn() }))

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => true }))
vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
    useSchoolPaymentHistory: () => ({ data: state.rows, isLoading: false, isError: false, refetch: vi.fn() }),
    useVoidPayment: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCreateRefund: () => ({ mutateAsync: vi.fn(), isPending: false }),
    usePayment: () => ({ data: undefined }),
    useExportPaymentsCsv: () => ({ mutate: vi.fn(), isPending: false }),
    useDownloadReceiptPdf: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
  }
})
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-06-02', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', locale: 'en-US', dateFormat: 'YYYY-MM-DD', calendarSystem: 'bikram_sambat', enableDualDateDisplay: true, timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => state.navigate, useSearch: () => state.search }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>((node, part) => ((node?.[part] as Record<string, unknown>) ?? {}), en as Record<string, unknown>)
    const plural = typeof options.count === 'number' && options.count !== 1 ? parent[`${leaf}_other`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
})

import PaymentsPage from '../index'

const base = { schoolId: 's-1', currency: 'NPR', gateway: 'cash', status: 'completed', paidAt: '2026-06-01T04:00:00Z', createdAt: '2026-06-01T04:00:00Z', updatedAt: '2026-06-01', refunds: [], metadata: {} }
const aarav = { studentId: 'stu-aarav', studentName: 'Aarav Sharma' }
const sita = { studentId: 'stu-sita', studentName: 'Sita Sharma' }

const SHAPES = [
  { ...base, id: 'pay-prev', receiptNumber: 'RCP-0001', invoiceId: null, studentAccountId: 'acc-sita', amount: 1200, studentName: 'Sita Sharma', invoiceNumber: null, targets: [{ kind: 'previous_balance', ...sita, asOf: '2026-04-14', amount: 1200 }] },
  {
    ...base,
    id: 'pay-mixed',
    receiptNumber: 'RCP-0002',
    invoiceId: 'inv-1',
    studentAccountId: 'acc-aarav',
    amount: 3000,
    studentName: 'Aarav Sharma',
    invoiceNumber: null,
    targets: [
      { kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-2082-0001', ...aarav, amount: 2000 },
      { kind: 'previous_balance', ...aarav, amount: 1000 },
    ],
  },
  {
    ...base,
    id: 'pay-family',
    receiptNumber: 'RCP-0003',
    invoiceId: null,
    studentAccountId: null,
    amount: 9000,
    studentName: 'Aarav Sharma, Sita Sharma',
    invoiceNumber: null,
    targets: [
      { kind: 'invoice', invoiceId: 'inv-1', invoiceNumber: 'INV-2082-0001', ...aarav, amount: 5000 },
      { kind: 'invoice', invoiceId: 'inv-2', invoiceNumber: 'INV-2082-0002', ...sita, amount: 4000 },
    ],
  },
  { ...base, id: 'pay-plain', receiptNumber: 'RCP-0004', invoiceId: 'inv-3', studentAccountId: 'acc-ram', amount: 500, studentName: 'Ram Thapa', invoiceNumber: 'INV-2082-0003', targets: [{ kind: 'invoice', invoiceId: 'inv-3', invoiceNumber: 'INV-2082-0003', studentId: 'stu-ram', studentName: 'Ram Thapa', amount: 500 }] },
]

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PaymentsPage />
    </QueryClientProvider>,
  )
}

const rowOf = (receipt: string) => screen.getByText(receipt).closest('tr') as HTMLElement
const lastSearch = () => (state.navigate.mock.calls.at(-1)?.[0] as { search: (p: Record<string, unknown>) => Record<string, unknown> }).search({})

beforeEach(() => {
  state.rows = SHAPES
  state.search = {}
  state.navigate.mockReset()
})

describe('Payments list', () => {
  it('opens on the current month', () => {
    renderPage()
    expect(screen.getByRole('radio', { checked: true }).getAttribute('aria-label')).toMatch(/Jestha/)
  })

  it('names the student and the target for every shape', () => {
    renderPage()
    expect(within(rowOf('RCP-0001')).getByText('Sita Sharma')).toBeTruthy()
    expect(within(rowOf('RCP-0001')).getByText(/Previous balance/)).toBeTruthy()
    expect(within(rowOf('RCP-0002')).getByText('INV-2082-0001 + Previous balance')).toBeTruthy()
    expect(within(rowOf('RCP-0003')).getByText('2 invoices')).toBeTruthy()
    expect(within(rowOf('RCP-0004')).getByText('Ram Thapa')).toBeTruthy()
    expect(within(rowOf('RCP-0004')).getByText('INV-2082-0003')).toBeTruthy()
  })

  it('renders without targets (older API) from the payment fields', () => {
    state.rows = SHAPES.map(({ targets: _targets, ...p }) => p)
    renderPage()
    expect(within(rowOf('RCP-0004')).getByText('Ram Thapa')).toBeTruthy()
    expect(within(rowOf('RCP-0004')).getByText('INV-2082-0003')).toBeTruthy()
  })

  it('search narrows the loaded year and writes the URL', () => {
    state.search = { q: 'ram' }
    renderPage()
    expect(screen.getByText('RCP-0004')).toBeTruthy()
    expect(screen.queryByText('RCP-0001')).toBeNull()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Sita' } })
    expect(lastSearch()).toMatchObject({ q: 'Sita' })
  })
})

describe('Payments quick look', () => {
  it('opens a row and closes on Esc', () => {
    renderPage()
    fireEvent.click(screen.getByText('RCP-0004'))
    expect(lastSearch()).toEqual({ sel: 'pay-plain' })
  })

  it('shows where the money went and opens the full receipt', () => {
    state.search = { sel: 'pay-mixed' }
    renderPage()
    const panel = screen.getByRole('complementary', { name: en.paymentsMonth.quick.label })
    expect(panel.textContent).toContain('INV-2082-0001')
    fireEvent.click(within(panel).getByText(new RegExp(en.paymentsMonth.quick.open)))
    expect(state.navigate).toHaveBeenLastCalledWith({ to: '/payments/$paymentId/receipt', params: { paymentId: 'pay-mixed' } })
    fireEvent.keyDown(panel, { key: 'Escape' })
    expect(lastSearch()).toEqual({ sel: undefined })
  })

  it('offers Void and Refund only on a completed payment', () => {
    state.rows = [{ ...SHAPES[3], status: 'cancelled' }]
    state.search = { sel: 'pay-plain' }
    renderPage()
    expect(screen.queryByRole('button', { name: en.paymentsMonth.quick.void })).toBeNull()
    expect(screen.queryByRole('button', { name: en.paymentsMonth.quick.refund })).toBeNull()
  })
})

describe('Payments selection', () => {
  it('two ticked payments recorded twice offer to void the later one', () => {
    state.rows = [
      { ...SHAPES[3], id: 'a', receiptNumber: 'RCP-A' },
      { ...SHAPES[3], id: 'b', receiptNumber: 'RCP-B', paidAt: '2026-06-01T04:05:00Z', createdAt: '2026-06-01T04:05:00Z' },
    ]
    renderPage()
    fireEvent.click(screen.getByRole('checkbox', { name: /RCP-A/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /RCP-B/ }))
    expect(screen.getByRole('button', { name: /RCP-B.*RCP-A/ })).toBeTruthy()
  })
})
