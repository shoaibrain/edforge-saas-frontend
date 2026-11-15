/**
 * Sprint 11 Phase 2: Student Accounts searches on the server, through the
 * real hooks, api-client and MSW. The term reaches the API as `search` once
 * typing pauses, the table shows exactly what the server returned, a search
 * saved by the old client filter is ignored, and a `partial` page offers
 * "Continue searching" instead of reading pages on its own.
 */
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse, delay } from 'msw'
import { server } from '../../../../../../../test-utils/mocks/server'

vi.mock('@edforge/auth', () => ({ getIdToken: async () => 'test-token' }))

vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }),
}))

vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', enableDualDateDisplay: false }),
  useFinanceSettingsReady: () => true,
}))

vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => vi.fn(),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}))

vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({
    t: (k: string, o?: Record<string, unknown>) => (o && 'count' in o ? `${k}:${o.count}` : k),
    i18n: { language: 'en' },
  }),
  normalizePlatformLanguage: (l: string) => l,
}))

vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => String(n), formatCompact: (n: number) => String(n) }),
}))

import StudentAccountsPage from '../index'

const account = (i: number, name: string) => ({
  id: `acc-${i}`,
  studentId: `stu-${i}`,
  studentName: name,
  schoolId: 's-1',
  balance: 1000,
  totalPaid: 0,
  lastPaymentDate: null,
})

type Reply = { items: ReturnType<typeof account>[]; hasMore: boolean; lastEvaluatedKey?: string; partial?: boolean }

function serve(reply: (params: URLSearchParams) => Reply) {
  const requests: URLSearchParams[] = []
  server.use(
    http.get('*/finance/schools/s-1/student-accounts/summary', () => HttpResponse.json({}, { status: 404 })),
    http.get('*/finance/schools/s-1/student-accounts', async ({ request }) => {
      const params = new URL(request.url).searchParams
      requests.push(params)
      await delay(1)
      return HttpResponse.json(reply(params))
    }),
  )
  return requests
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <StudentAccountsPage />
    </QueryClientProvider>,
  )
}

const searchBox = () => screen.getByPlaceholderText('studentAccount.searchPlaceholder') as HTMLInputElement
const firstPage = Array.from({ length: 50 }, (_, i) => account(i, `Aarav ${String(i).padStart(2, '0')}`))

beforeEach(() => {
  localStorage.clear()
  window.history.replaceState(null, '', '/finance/accounts')
})
afterEach(() => server.resetHandlers())

describe('Student Accounts: server search', () => {
  it('sends `search` after the debounce and shows exactly the rows the server returned', async () => {
    const requests = serve((p) =>
      p.get('search') === 'Yogesh'
        // A match the server found by student number: the name does not contain the term.
        ? { items: [account(420, 'Yogesh Thapa'), account(421, 'Sita Rai')], hasMore: false }
        : { items: firstPage, hasMore: true, lastEvaluatedKey: '50' },
    )
    renderPage()
    await screen.findByText('Aarav 00')
    expect(requests[0].has('search')).toBe(false)

    fireEvent.change(searchBox(), { target: { value: 'Yogesh' } })
    expect(await screen.findByText('Sita Rai')).toBeTruthy()
    expect(screen.getByText('Yogesh Thapa')).toBeTruthy()
    expect(screen.queryByText('Aarav 00')).toBeNull()
    // One request for the term, none for the keystrokes before the pause; no cursor walking.
    expect(requests.map((r) => r.get('search'))).toEqual([null, 'Yogesh'])
    expect(requests[1].get('cursor')).toBeNull()
    expect(window.location.search).toBe('?q=Yogesh')
    // The last page: an exact count, no "+".
    expect(screen.getByText('Showing 1-2 of 2 results')).toBeTruthy()
  })

  it('a search saved by the old client filter does not hide rows', async () => {
    localStorage.setItem('dt:finance.accounts', JSON.stringify({ v: 1, globalFilter: 'Yogesh', pageSize: 20 }))
    const requests = serve(() => ({ items: firstPage, hasMore: true, lastEvaluatedKey: '50' }))
    renderPage()
    expect(await screen.findByText('Aarav 00')).toBeTruthy()
    expect(searchBox().value).toBe('')
    expect(requests.every((r) => !r.has('search'))).toBe(true)
  })

  it('a partial page offers Continue searching, which reads the next page with the cursor', async () => {
    const requests = serve((p) => {
      if (!p.get('search')) return { items: firstPage, hasMore: true, lastEvaluatedKey: '50' }
      return p.get('cursor')
        ? { items: [account(599, 'Yogesh Gurung')], hasMore: false }
        : { items: [], hasMore: true, lastEvaluatedKey: 'budget-1', partial: true }
    })
    renderPage()
    await screen.findByText('Aarav 00')
    fireEvent.change(searchBox(), { target: { value: 'Yogesh' } })

    expect(await screen.findByText('serverSearch.partial')).toBeTruthy()
    await act(() => delay(100))
    // Not read automatically: the operator decides to spend another budget.
    expect(requests.filter((r) => r.get('search'))).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: 'serverSearch.continue' }))
    expect(await screen.findByText('Yogesh Gurung')).toBeTruthy()
    await waitFor(() => expect(screen.queryByText('serverSearch.partial')).toBeNull())
    expect(requests.at(-1)?.get('cursor')).toBe('budget-1')
    expect(requests.at(-1)?.get('search')).toBe('Yogesh')
  })

  it('the balance filter is the server parameter, not a filter on loaded rows', async () => {
    const requests = serve(() => ({ items: firstPage, hasMore: true, lastEvaluatedKey: '50' }))
    renderPage()
    await screen.findByText('Aarav 00')
    fireEvent.click(screen.getByRole('button', { name: /studentAccount.filters.balance/ }))
    fireEvent.click(await screen.findByText('studentAccount.filters.withBalance'))
    await waitFor(() => expect(requests.at(-1)?.get('hasOutstandingBalance')).toBe('true'))
  })
})
