/**
 * Typing in the Accounts search (the pilot school's report, same fault as
 * Invoices). The real list hook runs; only the server call is stood in for.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import type * as FinanceServices from '@edforge/finance-services'
import type * as InvoicesService from '../../../../../../../packages/finance-services/src/services/invoices.service'

const h = vi.hoisted(() => ({
  url: {} as Record<string, unknown>,
  listeners: new Set<() => void>(),
  calls: [] as { search?: string; answer: (names: string[]) => void }[],
}))

vi.mock('@edforge/abac', () => ({ useIsConcessionApprover: () => true, usePermission: () => true, useFinanceFlag: () => false, usePersonas: () => ['admin'], useIsSchoolAccountant: () => false }))
vi.mock('../../../../../../../packages/finance-services/src/services/invoices.service', async (importOriginal) => ({
  ...(await importOriginal<typeof InvoicesService>()),
  getStudentAccounts: (_school: string, params: { search?: string }) =>
    new Promise((resolve) => {
      h.calls.push({
        search: params.search,
        answer: (names) =>
          resolve({
            items: names.map((name) => ({ id: name, studentId: name, schoolId: 's', studentName: name, gradeLevel: '2', balance: 900, overdueAmount: 900, daysLate: 70, totalPaid: 0, lastPaymentDate: null, createdAt: '', updatedAt: '' })),
            hasMore: false,
          }),
      })
    }),
}))
vi.mock('@edforge/finance-services', async (importOriginal) => ({
  ...(await importOriginal<typeof FinanceServices>()),
  useStudentAccountSummary: () => ({ data: undefined }),
  useAccountFamilies: () => ({ items: [], isLoading: false, hasMore: false, isFetchingNextPage: false, partial: false, loadMore: vi.fn() }),
  useDashboardSummary: () => ({ data: undefined }),
  useAcademicYears: () => ({ data: [] }),
  useCreateCollectionNote: () => ({ mutateAsync: vi.fn() }),
}))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-21', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', locale: 'en-US', timezone: 'Asia/Kathmandu' }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({
  useNavigate: () => (to: { search?: (prev: Record<string, unknown>) => Record<string, unknown> }) => {
    if (!to.search) return
    h.url = to.search(h.url)
    h.listeners.forEach((l) => l())
  },
  useSearch: () =>
    useSyncExternalStore(
      (l) => (h.listeners.add(l), () => h.listeners.delete(l)),
      () => h.url,
    ),
  Link: ({ children }: { children: React.ReactNode }) => <a href="#">{children}</a>,
}))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }) }))

import AccountsPage from '../index'

const pause = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const box = () => screen.getByRole('searchbox') as HTMLInputElement
const names = () => ['Aahil', 'Rita', 'Aaisha'].filter((n) => screen.queryAllByText(n).length > 0)
const answer = async (search: string | undefined, rows: string[]) => {
  h.calls.filter((c) => c.search === search).at(-1)!.answer(rows)
  await pause(10)
}

beforeEach(() => {
  vi.useFakeTimers()
  h.url = {}
  h.calls = []
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('typing in the Accounts search', () => {
  it('keeps the box and the rows, waits for a pause, and ignores a late answer', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <AccountsPage />
      </QueryClientProvider>,
    )
    await pause(10)
    await answer(undefined, ['Aahil', 'Rita'])
    const input = box()
    input.focus()

    const steady = (typed: string, rows: string[]) => {
      expect(box()).toBe(input)
      expect(document.activeElement).toBe(input)
      expect(input.value).toBe(typed)
      expect(screen.queryByText('accountsList.empty.loading')).toBeNull()
      expect(names()).toEqual(rows)
    }
    for (const typed of ['aa', 'aah', 'aahi']) {
      fireEvent.change(input, { target: { value: typed } })
      await pause(120)
      steady(typed, ['Aahil', 'Rita'])
    }
    expect(h.calls.filter((c) => c.search)).toEqual([])

    await pause(300)
    expect(h.calls.filter((c) => c.search).map((c) => c.search)).toEqual(['aahi'])
    steady('aahi', ['Aahil', 'Rita'])

    fireEvent.change(input, { target: { value: 'aais' } })
    await pause(400)
    steady('aais', ['Aahil', 'Rita'])
    await answer('aais', ['Aaisha'])
    await answer('aahi', ['Aahil'])
    steady('aais', ['Aaisha'])
  })
})
