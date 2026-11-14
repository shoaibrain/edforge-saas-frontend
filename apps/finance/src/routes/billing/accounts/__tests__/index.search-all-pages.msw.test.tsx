/**
 * Sprint 11 Phase 0 (shoaibrain/edforge#877): the TEMPORARY search-all-pages
 * stopgap on Student Accounts, through the real hooks, api-client and MSW.
 * While the search box is non-empty the table keeps loading pages (capped at
 * 2,000 rows), so a match on a late page shows without pressing Next.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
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

const PAGE = 50

function accounts(n: number, special?: { index: number; name: string }) {
  return Array.from({ length: n }, (_, i) => ({
    id: `acc-${i}`,
    studentId: `stu-${i}`,
    studentName: special?.index === i ? special.name : `Student ${String(i).padStart(4, '0')}`,
    schoolId: 's-1',
    balance: 1000,
    totalPaid: 0,
    lastPaymentDate: null,
  }))
}

function serve(rows: ReturnType<typeof accounts>, opts: { latencyMs?: number; failAtCursor?: string } = {}) {
  const cursors: Array<string | null> = []
  server.use(
    http.get('*/finance/schools/s-1/student-accounts/summary', () => HttpResponse.json({}, { status: 404 })),
    http.get('*/finance/schools/s-1/student-accounts', async ({ request }) => {
      const cursor = new URL(request.url).searchParams.get('cursor')
      cursors.push(cursor)
      if (opts.latencyMs) await delay(opts.latencyMs)
      if (opts.failAtCursor && cursor === opts.failAtCursor) return HttpResponse.json({ message: 'boom' }, { status: 500 })
      const start = cursor ? Number(cursor) : 0
      const end = Math.min(start + PAGE, rows.length)
      const hasMore = end < rows.length
      return HttpResponse.json({ items: rows.slice(start, end), hasMore, ...(hasMore && { lastEvaluatedKey: String(end) }) })
    }),
  )
  return cursors
}

function renderPage(retry: number | false = false) {
  const client = new QueryClient({ defaultOptions: { queries: { retry, retryDelay: 0 } } })
  render(
    <QueryClientProvider client={client}>
      <StudentAccountsPage />
    </QueryClientProvider>,
  )
  return client
}

const search = () => screen.getByPlaceholderText('studentAccount.searchPlaceholder') as HTMLInputElement

afterEach(() => server.resetHandlers())

describe('Student Accounts search covers the whole school (stopgap)', () => {
  it('finds a match on page 9 of 13 without any Next click', async () => {
    const cursors = serve(accounts(607, { index: 420, name: 'Yogesh Thapa' }))
    renderPage()
    await screen.findByText('Student 0000')
    expect(cursors).toHaveLength(1)

    fireEvent.change(search(), { target: { value: 'Yogesh' } })

    expect(await screen.findByText('Yogesh Thapa', undefined, { timeout: 5000 })).toBeTruthy()
    await waitFor(() => expect(cursors).toHaveLength(13), { timeout: 5000 })
    await waitFor(() => expect(screen.queryByText('searchAllRecords.searching')).toBeNull())
    expect(screen.queryByText(/searchAllRecords\.capped/)).toBeNull()
  })

  it('stops at the 2,000-row cap and says so', async () => {
    const cursors = serve(accounts(2400))
    renderPage()
    await screen.findByText('Student 0000')

    fireEvent.change(search(), { target: { value: 'no such student' } })

    expect(await screen.findByText('searchAllRecords.capped:2000', undefined, { timeout: 10000 })).toBeTruthy()
    expect(cursors).toHaveLength(40)
    await act(() => delay(100))
    expect(cursors).toHaveLength(40)
  })

  it('shows "Searching all records" while loading, and a cleared search stops loading', async () => {
    const cursors = serve(accounts(607), { latencyMs: 40 })
    renderPage()
    await screen.findByText('Student 0000')

    fireEvent.change(search(), { target: { value: 'no such student' } })
    expect(await screen.findByText('searchAllRecords.searching')).toBeTruthy()
    expect(screen.queryByText(/Showing 0-0 of 0\+/)).toBeNull()
    await waitFor(() => expect(cursors.length).toBeGreaterThanOrEqual(3))

    fireEvent.change(search(), { target: { value: '' } })
    const atClear = cursors.length
    await act(() => delay(400))
    expect(cursors.length).toBeLessThanOrEqual(atClear + 1)
    expect(cursors.length).toBeLessThan(13)
    expect(screen.queryByText('searchAllRecords.searching')).toBeNull()
  })

  it('a failing page stops the loading (bounded requests) and offers Retry', async () => {
    const cursors = serve(accounts(607), { failAtCursor: '50' })
    renderPage(1)
    await screen.findByText('Student 0000')

    fireEvent.change(search(), { target: { value: 'no such student' } })

    expect(await screen.findByText('searchAllRecords.failed:50', undefined, { timeout: 5000 })).toBeTruthy()
    // Page 1, then page 2 once plus react-query's single retry.
    expect(cursors).toEqual([null, '50', '50'])
    await act(() => delay(300))
    expect(cursors).toHaveLength(3)

    fireEvent.click(screen.getByRole('button', { name: 'searchAllRecords.retry' }))
    await waitFor(() => expect(cursors).toHaveLength(5))
    expect(await screen.findByText('searchAllRecords.failed:50')).toBeTruthy()
    await act(() => delay(300))
    expect(cursors).toHaveLength(5)
  })

  it('clearing the search trims the cache to the first page, so a refetch reads one page', async () => {
    const cursors = serve(accounts(607))
    const client = renderPage()
    await screen.findByText('Student 0000')

    fireEvent.change(search(), { target: { value: 'no such student' } })
    await waitFor(() => expect(cursors).toHaveLength(13), { timeout: 5000 })
    await waitFor(() => expect(screen.queryByText('searchAllRecords.searching')).toBeNull())

    fireEvent.change(search(), { target: { value: '' } })
    await waitFor(() => expect(screen.getByText(/of 50\+ results/)).toBeTruthy())

    const before = cursors.length
    await act(() => client.invalidateQueries())
    await waitFor(() => expect(cursors.length).toBe(before + 1))
    await act(() => delay(200))
    expect(cursors.slice(before)).toEqual([null])
  })
})
