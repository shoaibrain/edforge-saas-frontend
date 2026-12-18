/**
 * S4-06 (#870), F-3: the Finance overview reads summaries and never drains.
 * Against the real finance services and MSW, the page reads the school's
 * years, the year's dashboard summary, today's payments summary and one
 * ranked page of late accounts (the families to call), each once, and no list
 * of invoices, payments, fee structures or agreements. The money still to
 * come in is the owed model's (`owedSummary`), from the year's dashboard
 * summary.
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

describe('Finance overview reads (S4-06, F-3)', () => {
  it('reads the summaries and one ranked page of late accounts, once each, and no whole-school list', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByRole('region', { name: 'overviewPage.home.drawer.counter' }).textContent).toMatch(/1,500/), { timeout: 5000 })
    await waitFor(() => expect(screen.getByRole('region', { name: /age\.title/ })).toBeInTheDocument(), { timeout: 5000 })

    expect(reads('/academic-years')).toHaveLength(1)
    expect(reads('/dashboard/summary')).toEqual(['/finance/schools/sch-1/dashboard/summary?academicYear=2083'])
    expect(reads('/payments/summary')).toEqual(['/finance/schools/sch-1/payments/summary?from=2026-11-22&to=2026-11-22'])
    const accounts = paths.filter((p) => /\/student-accounts(\?|$)/.test(p))
    expect(accounts).toHaveLength(1)
    const q = new URL(accounts[0]!, 'http://x').searchParams
    expect([q.get('sort'), q.get('include'), q.get('enrollment')]).toEqual(['daysLate', 'payerContact', 'active'])
    expect(q.get('cursor')).toBeNull()
    expect(reads('/student-accounts/summary')).toEqual([])
    expect(paths.filter((p) => /\/invoices(\?|$)/.test(p))).toEqual([])
    expect(paths.filter((p) => /\/payments(\?|$)/.test(p))).toEqual([])
    expect(reads('/fee-structures')).toEqual([])
    expect(reads('/agreements')).toEqual([])
    expect(paths).toHaveLength(4)
  })

  it('the money still to come in is the owed model of the year summary', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByRole('region', { name: /age\.title/ })).toBeInTheDocument(), { timeout: 5000 })
    expect(screen.getByRole('region', { name: /age\.title/ })).toHaveTextContent(/20,000/)
  })
})
