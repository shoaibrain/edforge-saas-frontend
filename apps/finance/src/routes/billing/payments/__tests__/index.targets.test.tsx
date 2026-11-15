/**
 * Sprint 11 Phase 1: the Payments list names the student and what was paid
 * for every payment shape from the server's `targets`, and a response
 * without `targets` renders as before. Phase 2: search is the server's
 * (`search` in the list params), the table shows every row the server
 * returned, and voided and refunded payments have View receipt.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, within, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import en from '@edforge/i18n/locales/en/payments.json'

const state = vi.hoisted(() => ({ rows: [] as unknown[], params: [] as Array<Record<string, unknown> | undefined> }))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useSchoolPayments: (_schoolId: string, params?: Record<string, unknown>) => {
      state.params.push(params)
      return {
      data: state.rows,
      isLoading: false,
      hasMore: false,
      loadMore: vi.fn(),
      isFetchingNextPage: false,
      error: null,
      partial: false,
      }
    },
    usePaymentsSummary: () => ({ data: null, isLoading: false, isError: false }),
    useVoidPayment: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCreateRefund: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useExportPaymentsCsv: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDownloadReceiptPdf: () => ({ mutate: vi.fn(), isPending: false }),
  }
})
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [] }) }))
vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({
    currency: 'NPR',
    locale: 'en-US',
    dateFormat: 'YYYY-MM-DD',
    calendarSystem: 'bikram_sambat',
    enableDualDateDisplay: true,
    timezone: 'Asia/Kathmandu',
  }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/i18n', () => {
  const t = (key: string, options: Record<string, unknown> = {}) => {
    const parts = key.split('.')
    const leaf = parts.pop() as string
    const parent = parts.reduce<Record<string, unknown>>(
      (node, part) => ((node?.[part] as Record<string, unknown>) ?? {}),
      en as Record<string, unknown>,
    )
    const plural = typeof options.count === 'number' && options.count !== 1 ? parent[`${leaf}_other`] : undefined
    const text = (plural ?? parent[leaf]) as unknown
    if (typeof text !== 'string') return key
    return text.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(options[name]))
  }
  return { useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
})
vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => String(n), formatCompact: (n: number) => String(n) }),
}))

import PaymentsPage from '../index'

const base = {
  schoolId: 's-1',
  currency: 'NPR',
  gateway: 'cash',
  status: 'completed',
  paidAt: '2026-06-01',
  createdAt: '2026-06-01',
  updatedAt: '2026-06-01',
  refunds: [],
  metadata: {},
}
const aarav = { studentId: 'stu-aarav', studentName: 'Aarav Sharma' }
const sita = { studentId: 'stu-sita', studentName: 'Sita Sharma' }

const SHAPES = [
  {
    ...base,
    id: 'pay-prev',
    receiptNumber: 'RCP-0001',
    invoiceId: null,
    studentAccountId: 'acc-sita',
    amount: 1200,
    studentName: 'Sita Sharma',
    invoiceNumber: null,
    targets: [{ kind: 'previous_balance', ...sita, asOf: '2026-04-14', amount: 1200 }],
  },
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
  {
    ...base,
    id: 'pay-plain',
    receiptNumber: 'RCP-0004',
    invoiceId: 'inv-3',
    studentAccountId: 'acc-ram',
    amount: 500,
    studentName: 'Ram Thapa',
    invoiceNumber: 'INV-2082-0003',
    targets: [{ kind: 'invoice', invoiceId: 'inv-3', invoiceNumber: 'INV-2082-0003', studentId: 'stu-ram', studentName: 'Ram Thapa', amount: 500 }],
  },
]

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PaymentsPage />
    </QueryClientProvider>,
  )
}

const rowOf = (receipt: string) => screen.getByText(receipt).closest('tr') as HTMLElement

describe('Payments list: targets', () => {
  beforeEach(() => {
    state.rows = SHAPES
    state.params = []
    window.history.replaceState(null, '', '/finance/payments')
  })

  it('names the student and the target for every shape', () => {
    renderPage()
    const prev = within(rowOf('RCP-0001'))
    expect(prev.getByText('Sita Sharma')).toBeTruthy()
    expect(prev.getByText('Previous balance · as of 2026-04-14 (BS: 2083/01/01)')).toBeTruthy()

    const mixed = within(rowOf('RCP-0002'))
    expect(mixed.getByText('Aarav Sharma')).toBeTruthy()
    expect(mixed.getByText('INV-2082-0001 + Previous balance')).toBeTruthy()

    const family = within(rowOf('RCP-0003'))
    expect(family.getByText('2 students')).toBeTruthy()
    expect(family.getByText('Aarav Sharma, Sita Sharma')).toBeTruthy()
    expect(family.getByText('2 invoices')).toBeTruthy()

    const plain = within(rowOf('RCP-0004'))
    expect(plain.getByText('Ram Thapa')).toBeTruthy()
    expect(plain.getByText('INV-2082-0003')).toBeTruthy()
  })

  it('sends the search to the server after the debounce and never filters the rows it returned', async () => {
    renderPage()
    fireEvent.change(screen.getByPlaceholderText(en.paymentsList.searchPlaceholder), { target: { value: 'Sita' } })
    // The server answered with rows whose labels do not all contain "Sita".
    expect(SHAPES.map((p) => p.receiptNumber).filter((r) => screen.queryByText(r))).toHaveLength(4)
    expect(state.params.at(-1)).not.toHaveProperty('search')
    await waitFor(() => expect(state.params.at(-1)).toMatchObject({ search: 'Sita' }))
    expect(window.location.search).toBe('?q=Sita')
    expect(SHAPES.map((p) => p.receiptNumber).filter((r) => screen.queryByText(r))).toHaveLength(4)
  })

  it('a one-character search is not sent', async () => {
    renderPage()
    fireEvent.change(screen.getByPlaceholderText(en.paymentsList.searchPlaceholder), { target: { value: 'S' } })
    await new Promise((r) => setTimeout(r, 350))
    expect(state.params.some((p) => p && 'search' in p)).toBe(false)
  })

  it.each([
    ['cancelled', true],
    ['refunded', true],
    ['partially_refunded', true],
    ['completed', true],
    ['pending', false],
    ['failed', false],
  ])('a %s payment with a receipt number: View receipt shown = %s', (status, shown) => {
    state.rows = [{ ...SHAPES[3], status }]
    renderPage()
    const row = within(rowOf('RCP-0004'))
    expect(!!row.queryByRole('button', { name: en.paymentsList.viewReceipt })).toBe(shown)
    expect(!!screen.queryByTestId('receipt-download-pay-plain')).toBe(shown)
  })

  it('renders as before without targets (older API)', () => {
    state.rows = SHAPES.map(({ targets: _targets, ...p }) =>
      p.id === 'pay-plain' ? p : { ...p, studentName: undefined, invoiceNumber: undefined },
    )
    renderPage()
    expect(within(rowOf('RCP-0004')).getByText('Ram Thapa')).toBeTruthy()
    expect(within(rowOf('RCP-0004')).getByText('INV-2082-0003')).toBeTruthy()
    expect(within(rowOf('RCP-0001')).queryByText(/Previous balance/)).toBeNull()
    expect(within(rowOf('RCP-0003')).queryByText('2 students')).toBeNull()
  })
})
