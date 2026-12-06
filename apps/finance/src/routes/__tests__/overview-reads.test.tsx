/**
 * S4-06 (#870): the desktop Finance Overview reads summaries and never drains.
 * Against the real finance services and MSW, the page reads the school's
 * years, the year's dashboard summary, the year's and today's payments
 * summaries and the accounts summary, each once, and no list of invoices,
 * payments, accounts, fee structures or agreements. The owed figure is the
 * owed model's (`owedSummary`), from the year's dashboard summary.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../test-utils/mocks/server'
import { paymentsSummaryOf, summaryOf } from '../../lib/finance/__tests__/summary-fixture'

const h = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePermission: () => true }))
vi.mock('../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'sch-1' }) }))
vi.mock('../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string, o?: Record<string, unknown>) => (o ? `${k}:${JSON.stringify(o)}` : k), i18n: { language: 'en' } }),
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => h.navigate,
  useSearch: () => h.search,
  Link: ({ children, to }: { children: ReactNode; to: string }) => <a href={to}>{children}</a>,
}))

import Overview from '../overview'

const YEAR = summaryOf({
  totalInvoiced: 30000,
  totalCollected: 10000,
  outstanding: 20000,
  invoicesByStatus: { draft: 1, issued: 2, partially_paid: 0, paid: 1, overdue: 1, cancelled: 0 },
  draftTotals: { count: 1, amount: 2500 },
  agingReport: [
    { label: 'Current', minDays: 0, maxDays: 0, count: 2, amount: 12000 },
    { label: '1-30', minDays: 1, maxDays: 30, count: 1, amount: 5000 },
    { label: '31-60', minDays: 31, maxDays: 60, count: 1, amount: 3000 },
  ],
})

const paths: string[] = []
const record = ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  paths.push(url.pathname.replace(/^\/api/, '') + url.search)
}
const reads = (part: string) => paths.filter((p) => p.includes(part))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><Overview /></QueryClientProvider>)
}

beforeEach(() => {
  paths.length = 0
  h.search = {}
  h.navigate.mockReset()
  server.events.on('request:start', record)
  server.use(
    http.get('*/schools/:schoolId/academic-years', () =>
      HttpResponse.json({ items: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], hasMore: false })),
    http.get('*/finance/schools/:schoolId/dashboard/summary', () => HttpResponse.json(YEAR)),
    http.get('*/finance/schools/:schoolId/payments/summary', ({ request }) => {
      const today = new URL(request.url).searchParams.get('from') === '2026-11-22'
      return HttpResponse.json(paymentsSummaryOf(today ? { completed: { count: 1, amount: 1500 }, netCollected: 1500, totalCount: 1 } : { completed: { count: 4, amount: 9000 }, netCollected: 9000, totalCount: 4 }))
    }),
    http.get('*/finance/schools/:schoolId/student-accounts/summary', () =>
      HttpResponse.json({ totalAccounts: 40, accountsWithBalance: 12, accountsFullyPaid: 20, totalOutstanding: 20000, totalPaid: 10000, truncated: false })),
    http.get('*/finance/*', () => HttpResponse.json({ items: [], hasMore: false })),
  )
})
afterEach(() => {
  server.events.removeListener('request:start', record)
  cleanup()
})

const band = () => screen.getByRole('region', { name: 'overviewPage.band' }).textContent ?? ''

describe('Finance Overview reads (S4-06)', () => {
  it('reads the summaries once each and no whole-school list', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByRole('region', { name: 'overviewPage.counter.title' })?.textContent).toMatch(/1,500/), { timeout: 5000 })
    await waitFor(() => expect(band()).toMatch(/9,000/), { timeout: 5000 })

    expect(reads('/academic-years')).toHaveLength(1)
    expect(reads('/dashboard/summary')).toEqual(['/finance/schools/sch-1/dashboard/summary?academicYear=2083'])
    expect(reads('/payments/summary').sort()).toEqual([
      '/finance/schools/sch-1/payments/summary?from=2026-04-14&to=2027-03-31',
      '/finance/schools/sch-1/payments/summary?from=2026-11-22&to=2026-11-22',
    ])
    expect(reads('/student-accounts/summary')).toHaveLength(1)
    // Removed: invoices ×13 and open invoices ×11, payments, accounts ×2, fee structures, agreements.
    expect(paths.filter((p) => /\/invoices(\?|$)/.test(p))).toEqual([])
    expect(paths.filter((p) => /\/payments(\?|$)/.test(p))).toEqual([])
    expect(paths.filter((p) => /\/student-accounts(\?|$)/.test(p))).toEqual([])
    expect(reads('/fee-structures')).toEqual([])
    expect(reads('/agreements')).toEqual([])
    expect(paths).toHaveLength(5)
  })

  it('owed is the owed model of the year summary, with the accounts that owe', async () => {
    renderPage()
    await waitFor(() => expect(document.querySelector('[data-testid="figure-owed"]')).not.toBeNull(), { timeout: 5000 })
    expect(document.querySelector('[data-testid="figure-owed"]')?.getAttribute('data-value')).toBe('20000')
    expect(band()).toMatch(/overviewPage\.owed\.unit:\{"count":12,"total":40\}/)
  })

  it('a picked month reads the dashboard summary for its days once, and still no list', async () => {
    h.search = { period: '2026-11' }
    renderPage()
    await waitFor(() => expect(reads('/dashboard/summary')).toHaveLength(2), { timeout: 5000 })
    expect(reads('/dashboard/summary')).toContain('/finance/schools/sch-1/dashboard/summary?from=2026-11-01&to=2026-11-30&academicYear=2083')
    expect(reads('/payments/summary').sort()).toEqual([
      '/finance/schools/sch-1/payments/summary?from=2026-11-01&to=2026-11-30',
      '/finance/schools/sch-1/payments/summary?from=2026-11-22&to=2026-11-22',
    ])
    expect(paths.filter((p) => /\/(invoices|payments|student-accounts|fee-structures|agreements)(\?|$)/.test(p))).toEqual([])
  })

  it("Today reads today's dashboard summary once and shares the counter's payments summary", async () => {
    h.search = { period: 'today' }
    renderPage()
    await waitFor(() => expect(reads('/dashboard/summary')).toHaveLength(2), { timeout: 5000 })
    expect(reads('/dashboard/summary')).toContain('/finance/schools/sch-1/dashboard/summary?from=2026-11-22&to=2026-11-22&academicYear=2083')
    await waitFor(() => expect(band()).toMatch(/1,500/), { timeout: 5000 })
    expect(reads('/payments/summary')).toEqual(['/finance/schools/sch-1/payments/summary?from=2026-11-22&to=2026-11-22'])
  })
})
