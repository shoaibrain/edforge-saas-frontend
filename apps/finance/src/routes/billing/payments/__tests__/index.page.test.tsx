/**
 * The Payments page: every payment shape names its student and what it paid
 * for (server `targets`, or the older fields without them); search narrows
 * the loaded year; a row opens in the quick look and closes on Esc; two
 * ticked payments that look like one recorded twice offer to void the later.
 * "All year" and Collected are the server's payments summary over the year's
 * and the picked month's school days.
 */
import { afterAll, describe, it, expect, vi, beforeEach } from 'vitest'
import { resetViewport, setDesktop, setTablet } from '../../../../../../../test-utils/phone'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'
import en from '@edforge/i18n/locales/en/payments.json'
import { bsToGregorian, getBsMonthDays } from '@aibrains/shared-types'
import { paymentsSummaryOf } from '../../../../lib/finance/__tests__/summary-fixture'

type Totals = { data?: unknown; isError: boolean; refetch: () => void }
const state = vi.hoisted(() => ({
  rows: [] as unknown[],
  search: {} as Record<string, unknown>,
  navigate: vi.fn(),
  summaryCalls: [] as unknown[][],
  canReverse: true,
  moneyRules: false,
  personas: [] as string[],
  summary: (() => ({ data: undefined, isError: false, refetch: () => {} })) as (period?: { from?: string; to?: string }) => Totals,
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ useFinanceFlag: (flag: string) => flag === 'finMoneyApprovals' && state.moneyRules, usePersonas: () => state.personas, useIsConcessionApprover: () => true, usePermission: () => state.canReverse }))
vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
    useSchoolPaymentHistory: () => ({ data: state.rows, isLoading: false, isError: false, refetch: vi.fn() }),
    usePaymentsSummary: (_s: string, period?: { from?: string; to?: string }, options?: { enabled?: boolean }) => {
      state.summaryCalls.push([period, options])
      return state.summary(period)
    },
    useCloseDrawer: () => ({ mutateAsync: vi.fn(), isPending: false }),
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
  return { i18n: { language: 'en', t }, useTranslation: () => ({ t, i18n: { language: 'en' } }), normalizePlatformLanguage: (l: string) => l }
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

// The server's `to` is inclusive: the year's range ends on the academic year's own last day, not past it.
const YEAR = { from: '2026-04-14', to: '2027-04-13' }
const JESTHA = { from: bsToGregorian(2083, 2, 1), to: bsToGregorian(2083, 2, getBsMonthDays(2083, 2)) }
const totals = (net: number, completed: number, extra: Record<string, unknown> = {}) => paymentsSummaryOf({ netCollected: net, completed: { count: completed, amount: net }, ...extra })

beforeEach(() => {
  state.rows = SHAPES
  state.search = {}
  state.navigate.mockReset()
  state.summaryCalls = []
  state.canReverse = true
  state.moneyRules = false
  state.personas = []
  state.summary = (period) => ({ data: period?.from === YEAR.from ? totals(250000, 41) : totals(12950, 4), isError: false, refetch: vi.fn() })
})

describe('Payments list', () => {
  it('opens on the current month', () => {
    renderPage()
    expect(screen.getByRole('radio', { checked: true }).getAttribute('aria-label')).toMatch(/Jestha/)
  })

  it('names the student and the target for every shape', () => {
    renderPage()
    expect(within(rowOf('RCP-0001')).getByText('Sita Sharma')).toBeTruthy()
    expect(within(rowOf('RCP-0001')).getByText(/Previous dues/)).toBeTruthy()
    expect(within(rowOf('RCP-0002')).getByText('INV-2082-0001 + Previous dues')).toBeTruthy()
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

  it('search narrows the loaded year and writes the URL', async () => {
    state.search = { q: 'ram' }
    renderPage()
    expect(screen.getByText('RCP-0004')).toBeTruthy()
    expect(screen.queryByText('RCP-0001')).toBeNull()
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Sita' } })
    // The kit's search box commits after its (zero) debounce.
    await waitFor(() => expect(lastSearch()).toMatchObject({ q: 'Sita' }))
  })

  it('search finds a family payment by any invoice it paid, not only its label', () => {
    state.search = { q: 'INV-2082-0002' }
    renderPage()
    expect(screen.getByText('RCP-0003')).toBeTruthy()
    expect(screen.queryByText('RCP-0004')).toBeNull()
    expect(screen.queryByText('RCP-0002')).toBeNull()
  })
})

describe('Payments quick look', () => {
  it('names a previous balance by the Bikram Sambat day, in the list and the quick look', () => {
    renderPage()
    expect(within(rowOf('RCP-0001')).getByText('Previous dues · as of 1 Baishakh 2083')).toBeTruthy()
    cleanup()
    state.search = { sel: 'pay-prev' }
    renderPage()
    expect(screen.getByRole('complementary', { name: en.paymentsMonth.quick.label }).textContent).toContain('18 Jestha 2083')
  })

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

  it('sits in the page: 400 px beside the list at 1280 and up, above the list below (S6-07)', () => {
    state.search = { sel: 'pay-mixed' }
    renderPage()
    const panel = screen.getByRole('complementary', { name: en.paymentsMonth.quick.label })
    const frame = panel.closest('[data-quick-look]')!
    expect(frame.getAttribute('data-quick-look')).toBe('open')
    expect(frame.className).toContain('xl:grid-cols-[minmax(0,1fr)_25rem]')
    const slot = panel.closest('[data-quick-look-slot]')!
    expect(slot.className).toContain('xl:sticky')
    // First in the flow (above the list below 1280), last in the grid beside it.
    expect(frame.firstElementChild).toBe(slot)
    expect(slot.compareDocumentPosition(screen.getByText('RCP-0004')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('offers Void and Refund only on a completed payment', () => {
    state.rows = [{ ...SHAPES[3], status: 'cancelled' }]
    state.search = { sel: 'pay-plain' }
    renderPage()
    expect(screen.queryByRole('button', { name: en.paymentsMonth.quick.void })).toBeNull()
    expect(screen.queryByRole('button', { name: en.paymentsMonth.quick.refund })).toBeNull()
  })

  it('offers no Void or Refund to a role that cannot reverse money (a Vice Principal)', () => {
    state.canReverse = false
    state.search = { sel: 'pay-plain' }
    renderPage()
    expect(screen.getByRole('complementary', { name: en.paymentsMonth.quick.label })).toBeTruthy()
    expect(screen.queryByRole('button', { name: en.paymentsMonth.quick.void })).toBeNull()
    expect(screen.queryByRole('button', { name: en.paymentsMonth.quick.refund })).toBeNull()
  })
})

describe('Payments reversals under the school’s money rule', () => {
  const offers = (name: string) => screen.queryByRole('button', { name }) !== null
  const open = (personas: string[], paidAt = base.paidAt) => {
    state.moneyRules = true
    state.personas = personas
    state.rows = [{ ...SHAPES[3], paidAt }]
    state.search = { sel: 'pay-plain' }
    renderPage()
  }

  it('offers the admin only the same-day void, which the server still allows', () => {
    open(['admin'], '2026-06-02T04:00:00Z')
    expect(offers(en.paymentsMonth.quick.void)).toBe(true)
    expect(offers(en.paymentsMonth.quick.refund)).toBe(false)
  })

  it('offers the admin neither for an earlier day; the receipt asks the principal', () => {
    open(['admin'])
    expect(offers(en.paymentsMonth.quick.void)).toBe(false)
    expect(offers(en.paymentsMonth.quick.refund)).toBe(false)
  })

  it('offers the principal both', () => {
    open(['principal'])
    expect(offers(en.paymentsMonth.quick.void)).toBe(true)
    expect(offers(en.paymentsMonth.quick.refund)).toBe(true)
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

  it('does not offer that void to a role that cannot reverse money', () => {
    state.canReverse = false
    state.rows = [
      { ...SHAPES[3], id: 'a', receiptNumber: 'RCP-A' },
      { ...SHAPES[3], id: 'b', receiptNumber: 'RCP-B', paidAt: '2026-06-01T04:05:00Z', createdAt: '2026-06-01T04:05:00Z' },
    ]
    renderPage()
    fireEvent.click(screen.getByRole('checkbox', { name: /RCP-A/ }))
    fireEvent.click(screen.getByRole('checkbox', { name: /RCP-B/ }))
    expect(screen.queryByRole('button', { name: /RCP-B.*RCP-A/ })).toBeNull()
  })
})

describe('Payments totals', () => {
  const band = () => screen.getByRole('region', { name: en.paymentsMonth.band })

  it("reads the year's and the picked month's school days from the server", () => {
    renderPage()
    expect(state.summaryCalls).toContainEqual([YEAR, { enabled: true }])
    expect(state.summaryCalls).toContainEqual([JESTHA, { enabled: true }])
    expect(screen.getByRole('radio', { name: 'All year: NPR 2,50,000 collected on 41 payments' })).toBeTruthy()
    expect(within(band()).getByText('NPR 12,950')).toBeTruthy()
    expect(within(band()).getByText('on 4 payments, after refunds')).toBeTruthy()
  })

  it('a failed total says so and reads it again on Try again', () => {
    const refetch = vi.fn()
    state.summary = () => ({ data: undefined, isError: true, refetch })
    renderPage()
    expect(within(band()).getByText(en.paymentsMonth.totals.failed, { exact: false })).toBeTruthy()
    fireEvent.click(within(band()).getByRole('button', { name: en.paymentsMonth.error.retry }))
    expect(refetch).toHaveBeenCalled()
    expect(screen.getByText('RCP-0004')).toBeTruthy()
  })

  it('says when the server stopped counting early', () => {
    state.summary = () => ({ data: totals(12950, 4, { truncated: true }), isError: false, refetch: vi.fn() })
    renderPage()
    expect(screen.getByText(en.paymentsMonth.totals.truncated)).toBeTruthy()
  })
})

describe('Payments on the list board (S8-01)', () => {
  afterAll(() => resetViewport())
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ ...SHAPES[3], id: `m${i}`, receiptNumber: `RCP-${String(1000 + i)}`, paidAt: `2026-06-01T0${i % 9}:00:00Z`, createdAt: `2026-06-01T0${i % 9}:00:00Z` }))

  it("names the period on the title line, the month's by default", () => {
    renderPage()
    const title = screen.getByRole('heading', { level: 1, name: 'Payments' })
    expect(title.parentElement!.textContent).toContain('Jestha 2083')
  })

  it.each([
    ['tablet', setTablet],
    ['desktop', setDesktop],
  ])('on a %s the columns are the ListSpec\'s, Applied to dropped while Quick look is open', (_w, setWidth) => {
    setWidth()
    renderPage()
    const heads = () => screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(heads()).toEqual(['', 'Receipt', 'Paid for', 'Applied to', 'Amount', 'Status'])
    cleanup()
    state.search = { sel: 'pay-plain' }
    renderPage()
    expect(heads()).toEqual(['', 'Receipt', 'Paid for', 'Amount', 'Status'])
  })

  it('pages at 25 by default, and the size is in the URL only when it is not 25', () => {
    state.rows = many(30)
    renderPage()
    expect(screen.getByText('1–25 of 30')).toBeTruthy()
    expect(screen.getAllByRole('row').filter((r) => r.hasAttribute('data-row-id'))).toHaveLength(25)
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '50' } })
    expect(lastSearch()).toMatchObject({ size: 50 })
  })

  it('drops the day rows under 25 rows and keeps them from 25', () => {
    renderPage()
    expect(screen.queryByRole('rowheader')).toBeNull()
    expect(screen.queryByText(/payments · .* kept/)).toBeNull()
    cleanup()
    state.rows = many(25)
    renderPage()
    expect(screen.getByText(/25 payments · .* kept/)).toBeTruthy()
  })

  it('the sorted column shows the arrow', () => {
    renderPage()
    expect(screen.getByRole('columnheader', { name: 'Receipt' }).getAttribute('aria-sort')).toBe('descending')
    cleanup()
    state.search = { sort: 'largest' }
    renderPage()
    expect(screen.getByRole('columnheader', { name: 'Amount' }).getAttribute('aria-sort')).toBe('descending')
    expect(screen.getByRole('columnheader', { name: 'Receipt' }).getAttribute('aria-sort')).toBeNull()
  })

  it('To fix: paid twice, part refunded and voided are flags with counts, each filtering the list', () => {
    state.rows = [
      { ...SHAPES[3], id: 'a', receiptNumber: 'RCP-A' },
      { ...SHAPES[3], id: 'b', receiptNumber: 'RCP-B', paidAt: '2026-06-01T04:05:00Z', createdAt: '2026-06-01T04:05:00Z' },
      { ...SHAPES[0], id: 'v', receiptNumber: 'RCP-V', status: 'cancelled', metadata: { voidedAt: '2026-06-01T05:00:00Z' } },
    ]
    renderPage()
    const fix = screen.getByRole('group', { name: 'To fix · Jestha' })
    expect(within(fix).getAllByRole('button').map((b) => b.textContent)).toEqual(['1 Paid twice?', '1 Voided'])
    fireEvent.click(within(fix).getByRole('button', { name: /Voided/ }))
    expect(lastSearch()).toMatchObject({ flag: 'voided' })
    cleanup()
    state.search = { flag: 'voided' }
    renderPage()
    const pressed = within(screen.getByRole('group', { name: 'To fix · Jestha' })).getByRole('button', { name: /Voided/ })
    expect(pressed.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText('RCP-V')).toBeTruthy()
    expect(screen.queryByText('RCP-A')).toBeNull()
    fireEvent.click(pressed)
    expect(lastSearch()).toMatchObject({ flag: undefined })
  })

  it('says Nothing to fix when every count is known and zero', () => {
    renderPage()
    expect(screen.getByText('Nothing to fix')).toBeTruthy()
  })
})
