/**
 * FIN-8.9: the Payments page tiles read the school-wide summary
 * (`GET …/payments/summary`) through the real hook, api-client and MSW, not
 * the rows loaded so far. An API without the route falls back to the rows.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type * as FinanceServices from '@edforge/finance-services'
import { server } from '../../../../../../../test-utils/mocks/server'

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }))

const ROWS = [
  { id: 'p1', status: 'completed', amount: 1000 },
  { id: 'p2', status: 'completed', amount: 2000 },
  { id: 'p3', status: 'cancelled', amount: 500 },
].map((p) => ({
  ...p,
  receiptNumber: `RCP-${p.id}`,
  invoiceId: `inv-${p.id}`,
  studentAccountId: `acc-${p.id}`,
  studentName: 'Student',
  currency: 'NPR',
  gateway: 'cash',
  paidAt: '2026-06-01',
  refunds: [],
}))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  return {
    ...actual,
    useSchoolPayments: () => ({
      data: ROWS,
      isLoading: false,
      hasMore: true,
      loadMore: vi.fn(),
      isFetchingNextPage: false,
      totalLoaded: ROWS.length,
      error: null,
      refetch: vi.fn(),
    }),
    useVoidPayment: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCreateRefund: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useExportPaymentsCsv: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDownloadReceiptPdf: () => ({ mutate: vi.fn(), isPending: false }),
  }
})

vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({
  useSchoolGradeOptions: () => ({ options: [] }),
}))

vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', enableDualDateDisplay: false }),
  useFinanceSettingsReady: () => true,
}))

vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o && 'count' in o ? `${k}:${o.count}` : o && 'amount' in o ? `${k}:${o.amount}` : k),
    i18n: { language: 'en' },
  }),
  normalizePlatformLanguage: (l: string) => l,
}))

vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => `Rs ${n}`, formatCompact: (n: number) => `Rs ${n}` }),
}))

import PaymentsPage from '../index'

const SUMMARY = {
  schoolId: 's-1',
  completed: { count: 40, amount: 80000 },
  partiallyRefunded: { count: 2, amount: 6000, refundedAmount: 1500, netAmount: 4500 },
  refunded: { count: 1, amount: 3000 },
  voided: { count: 3, amount: 4500 },
  pending: { count: 0, amount: 0 },
  failed: { count: 1, amount: 700 },
  netCollected: 84500,
  totalRefunded: 4500,
  totalCount: 47,
  generatedAt: '2026-11-14T00:00:00.000Z',
}

const URL_PATTERN = '*/finance/schools/s-1/payments/summary'

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 0 } } })
  render(
    <QueryClientProvider client={client}>
      <PaymentsPage />
    </QueryClientProvider>,
  )
  return client
}

const band = () => screen.getByTestId('payments-summary')

afterEach(() => server.resetHandlers())

describe('Payments tiles from the summary (FIN-8.9)', () => {
  it('shows the server totals, not the loaded rows, with no period sent', async () => {
    const seen: string[] = []
    server.use(
      http.get(URL_PATTERN, ({ request }) => {
        seen.push(new URL(request.url).search)
        return HttpResponse.json(SUMMARY)
      }),
    )
    renderPage()
    await waitFor(() => expect(band().getAttribute('data-source')).toBe('server'))
    const tiles = within(band())
    expect(tiles.getByText('paymentsList.summary.netCollected')).toBeTruthy()
    expect(tiles.getByText('Rs 84500')).toBeTruthy()
    expect(tiles.getByText('paymentsList.summary.receivedGross')).toBeTruthy()
    expect(tiles.getByText('Rs 89000')).toBeTruthy()
    expect(tiles.getByText('paymentsList.paymentCount:43')).toBeTruthy()
    expect(tiles.getByText('Rs 4500')).toBeTruthy()
    expect(tiles.getByText('paymentsList.summary.refundedSub:3')).toBeTruthy()
    expect(tiles.getByText('3')).toBeTruthy()
    expect(tiles.getByText('paymentsList.summary.netCollectedSub:47')).toBeTruthy()
    // No lower-bound marker: these are exact.
    expect(band().textContent).not.toContain('+')
    expect(seen).toEqual([''])
  })

  it('received (gross) − refunded = net collected, as the tiles show them', async () => {
    const odd = {
      ...SUMMARY,
      completed: { count: 7, amount: 12345.5 },
      partiallyRefunded: { count: 2, amount: 4000, refundedAmount: 650.25, netAmount: 3349.75 },
      refunded: { count: 3, amount: 2100 },
      netCollected: 15695.25,
      totalRefunded: 2750.25,
    }
    server.use(http.get(URL_PATTERN, () => HttpResponse.json(odd)))
    renderPage()
    await waitFor(() => expect(band().getAttribute('data-source')).toBe('server'))
    const tiles = within(band())
    const received = 12345.5 + 4000 + 2100
    expect(tiles.getByText(`Rs ${received}`)).toBeTruthy()
    expect(tiles.getByText('Rs 2750.25')).toBeTruthy()
    expect(tiles.getByText('Rs 15695.25')).toBeTruthy()
    expect(Math.round((received - odd.totalRefunded) * 100)).toBe(Math.round(odd.netCollected * 100))
    expect(tiles.getByText('paymentsList.paymentCount:12')).toBeTruthy()
  })

  it('a failed refresh keeps the last totals and says they may be stale', async () => {
    let fail = false
    server.use(
      http.get(URL_PATTERN, () =>
        fail ? HttpResponse.json({ message: 'boom' }, { status: 500 }) : HttpResponse.json(SUMMARY),
      ),
    )
    const client = renderPage()
    await waitFor(() => expect(band().getAttribute('data-source')).toBe('server'))
    fail = true
    await client.invalidateQueries()
    const stale = await screen.findByTestId('payments-summary-stale', undefined, { timeout: 3000 })
    expect(stale.textContent).toContain('paymentsList.summary.stale')
    expect(screen.queryByTestId('payments-summary-error')).toBeNull()
    expect(within(band()).getByText('Rs 84500')).toBeTruthy()
    fail = false
    fireEvent.click(within(stale).getByRole('button', { name: 'actions.retry' }))
    await waitFor(() => expect(screen.queryByTestId('payments-summary-stale')).toBeNull())
  })

  it('a truncated summary shows a partial-figures notice; a complete one does not', async () => {
    server.use(http.get(URL_PATTERN, () => HttpResponse.json({ ...SUMMARY, truncated: true })))
    renderPage()
    const notice = await screen.findByTestId('payments-summary-partial')
    expect(notice.textContent).toContain('paymentsList.summary.partial')
    expect(band().getAttribute('data-source')).toBe('server')
  })

  it('no notice when the summary is complete', async () => {
    server.use(http.get(URL_PATTERN, () => HttpResponse.json({ ...SUMMARY, truncated: false })))
    renderPage()
    await waitFor(() => expect(band().getAttribute('data-source')).toBe('server'))
    expect(screen.queryByTestId('payments-summary-partial')).toBeNull()
  })

  it('shows a loading state until the summary arrives', async () => {
    let release: () => void = () => undefined
    const gate = new Promise<void>((r) => (release = r))
    server.use(
      http.get(URL_PATTERN, async () => {
        await gate
        return HttpResponse.json(SUMMARY)
      }),
    )
    renderPage()
    expect(band().getAttribute('data-source')).toBe('loading')
    expect(band().getAttribute('aria-busy')).toBe('true')
    expect(within(band()).getAllByText('paymentsList.summary.loading')).toHaveLength(4)
    release()
    await waitFor(() => expect(band().getAttribute('data-source')).toBe('server'))
  })

  it('a failure shows an error with a retry that reloads the totals', async () => {
    let calls = 0
    server.use(
      http.get(URL_PATTERN, () => {
        calls += 1
        return calls <= 3
          ? HttpResponse.json({ message: 'boom' }, { status: 500 })
          : HttpResponse.json(SUMMARY)
      }),
    )
    renderPage()
    const alert = await screen.findByTestId('payments-summary-error', undefined, { timeout: 3000 })
    expect(alert.textContent).toContain('paymentsList.summary.loadFailed')
    expect(screen.queryByTestId('payments-summary')).toBeNull()
    fireEvent.click(within(alert).getByRole('button', { name: 'actions.retry' }))
    await waitFor(() => expect(band().getAttribute('data-source')).toBe('server'))
    expect(within(band()).getByText('Rs 84500')).toBeTruthy()
  })

  it('a 400 (bad period) is not retried', async () => {
    let calls = 0
    server.use(
      http.get(URL_PATTERN, () => {
        calls += 1
        return HttpResponse.json({ code: 'PAYMENTS_SUMMARY_INVALID_PERIOD' }, { status: 400 })
      }),
    )
    renderPage()
    await screen.findByTestId('payments-summary-error')
    expect(calls).toBe(1)
  })

  it('an API without the route (403 Missing Authentication Token) falls back to the loaded rows', async () => {
    server.use(
      http.get(URL_PATTERN, () => HttpResponse.json({ message: 'Missing Authentication Token' }, { status: 403 })),
    )
    renderPage()
    await waitFor(() => expect(band().getAttribute('data-source')).toBe('loaded-rows'))
    expect(screen.queryByTestId('payments-summary-error')).toBeNull()
    const tiles = within(band())
    expect(tiles.getByText('overview.kpi.collected')).toBeTruthy()
    expect(tiles.getByText('paymentsList.summary.loadedSoFar:3')).toBeTruthy()
    expect(tiles.getByText('Rs 3000+')).toBeTruthy()
    expect(tiles.getByText('1+')).toBeTruthy()
  })

  it('a body that is not a summary also falls back to the rows', async () => {
    server.use(http.get(URL_PATTERN, () => HttpResponse.json({ items: [], hasMore: false })))
    renderPage()
    await waitFor(() => expect(band().getAttribute('data-source')).toBe('loaded-rows'))
  })
})
