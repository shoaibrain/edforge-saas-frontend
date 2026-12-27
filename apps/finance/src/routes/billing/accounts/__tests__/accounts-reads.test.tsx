/**
 * S4-07 (#871): Student accounts reads the accounts list and summaries.
 * Against the real finance services and MSW, the desktop page reads one
 * page of who owes, the accounts summary, the year's dashboard summary
 * (the owed model) and the school's years, each once, and never drains the
 * accounts, the open or year invoices, agreements or fee structures. The
 * quick look reads only its child's payables, when it opens.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { render, screen, waitFor, cleanup } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'
import { summaryOf } from '../../../../lib/finance/__tests__/summary-fixture'

const h = vi.hoisted(() => ({ search: {} as Record<string, unknown>, navigate: vi.fn() }))

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))
vi.mock('@edforge/abac', async (original) => ({ ...(await original<object>()), usePermission: () => true, usePersonas: () => ['admin'], useIsSchoolAccountant: () => false }))
vi.mock('@edforge/ui', async (original) => ({ ...(await original<object>()), useIsPhone: () => false }))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'sch-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-22', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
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

import Page from '../index'

const ACCOUNT = { id: 'a1', studentId: 'aahil', schoolId: 'sch-1', studentName: 'Aahil Ansel', gradeLevel: '3', balance: 9300, overdueAmount: 9300, daysLate: 70, totalPaid: 0, createdAt: '', updatedAt: '' }

const paths: string[] = []
const record = ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  paths.push(url.pathname.replace(/^\/api/, '') + url.search)
}
const reads = (part: string) => paths.filter((p) => p.includes(part))

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(<QueryClientProvider client={client}><Page /></QueryClientProvider>)
}

beforeEach(() => {
  paths.length = 0
  h.search = {}
  server.events.on('request:start', record)
  server.use(
    http.get('*/schools/:schoolId/academic-years', () =>
      HttpResponse.json({ items: [{ yearId: 'y', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], hasMore: false })),
    http.get('*/finance/schools/:schoolId/dashboard/summary', () => HttpResponse.json(summaryOf({ totalInvoiced: 30000, totalCollected: 10000, outstanding: 20000 }))),
    http.get('*/finance/schools/:schoolId/student-accounts/summary', () =>
      HttpResponse.json({ totalAccounts: 40, accountsWithBalance: 12, accountsFullyPaid: 20, totalOutstanding: 20000, totalPaid: 10000, truncated: false })),
    http.get('*/finance/schools/:schoolId/student-accounts', () => HttpResponse.json({ items: [ACCOUNT], hasMore: true, nextToken: 'n1' })),
    http.get('*/finance/*', () => HttpResponse.json({ items: [], hasMore: false })),
  )
})
afterEach(() => {
  server.events.removeListener('request:start', record)
  cleanup()
})

describe('Student accounts order', () => {
  it('asks the server to order every account by amount owed, and keeps its order', async () => {
    server.use(
      http.get('*/finance/schools/:schoolId/student-accounts', () =>
        HttpResponse.json({ items: [ACCOUNT, { ...ACCOUNT, id: 'a2', studentId: 'bina', studentName: 'Bina Rai', balance: 99000 }], hasMore: false })),
    )
    renderPage()
    await waitFor(() => expect(screen.getByText('Bina Rai')).toBeInTheDocument(), { timeout: 5000 })

    expect(paths.find((p) => /\/student-accounts\?/.test(p))).toContain('sort=owed')
    const names = screen.getAllByText(/Aahil Ansari|Bina Rai/).map((el) => el.textContent)
    expect(names).toEqual(['Aahil Ansari', 'Bina Rai'])
  })

  it('reads the list unordered, and claims no order, when the server cannot total the bills', async () => {
    server.use(
      http.get('*/finance/schools/:schoolId/student-accounts', ({ request }) =>
        new URL(request.url).searchParams.has('sort')
          ? HttpResponse.json({ items: [], hasMore: false, partial: true })
          : HttpResponse.json({ items: [ACCOUNT], hasMore: false })),
    )
    const { container } = renderPage()
    await waitFor(() => expect(screen.getByText('Aahil Ansari')).toBeInTheDocument(), { timeout: 5000 })
    expect(container.querySelector('th[aria-sort]')).toBeNull()
  })
})

describe('Student accounts reads (S4-07)', () => {
  it('reads one page of who is late and the summaries, once each, and nothing drained', async () => {
    renderPage()
    await waitFor(() => expect(screen.getByText('Aahil Ansel')).toBeInTheDocument(), { timeout: 5000 })
    await waitFor(() => expect(reads('/dashboard/summary')).toHaveLength(1), { timeout: 5000 })

    expect(paths.filter((p) => /\/student-accounts(\?|$)/.test(p))).toEqual(['/finance/schools/sch-1/student-accounts?sort=daysLate&late=true&include=payerContact&enrollment=active&limit=50'])
    expect(reads('/student-accounts/summary')).toEqual(['/finance/schools/sch-1/student-accounts/summary?enrollment=active'])
    expect(reads('/dashboard/summary')).toEqual(['/finance/schools/sch-1/dashboard/summary?academicYear=2083'])
    expect(reads('/academic-years')).toHaveLength(1)
    // Removed: every account page, open invoices ×11, the year's invoices ×13, agreements, fee structures.
    expect(reads('/invoices')).toEqual([])
    expect(reads('/agreements')).toEqual([])
    expect(reads('/fee-structures')).toEqual([])
    expect(paths.filter((p) => /\/payments(\?|$)/.test(p))).toEqual([])
    expect(paths).toHaveLength(4)
  })

  it('a search reads the server, not the loaded rows', async () => {
    h.search = { q: 'aahil' }
    renderPage()
    await waitFor(() => expect(screen.getByText('Aahil Ansel')).toBeInTheDocument(), { timeout: 5000 })
    expect(paths.filter((p) => p.includes('search='))).toEqual(['/finance/schools/sch-1/student-accounts?search=aahil&limit=50'])
  })
})
