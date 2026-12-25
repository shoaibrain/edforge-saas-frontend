/**
 * The pilot school's report: typing in the Invoices search reloaded the list on
 * every letter and took the box with it. The real list hooks run here; only the
 * server calls are stood in for, each answering when the test says so.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import type * as FinanceServices from '@edforge/finance-services'
import type * as InvoicesService from '../../../../../../../packages/finance-services/src/services/invoices.service'
import { invoice } from './invoices-page-harness'

const h = vi.hoisted(() => ({
  url: {} as Record<string, unknown>,
  listeners: new Set<() => void>(),
  calls: [] as { search?: string; answer: (names: string[]) => void }[],
}))

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn(), info: vi.fn(), dismiss: vi.fn() } }))
vi.mock('@edforge/abac', () => ({ usePersonas: () => ['tenant_admin'], useIsConcessionApprover: () => true, usePermission: () => true }))
vi.mock('../../../../../../../packages/finance-services/src/services/invoices.service', async (importOriginal) => ({
  ...(await importOriginal<typeof InvoicesService>()),
  getInvoices: (_school: string, params: { search?: string }) =>
    new Promise((resolve) => {
      h.calls.push({
        search: params.search,
        answer: (names) => resolve({ items: names.map((name, i) => invoice({ id: `${name}-${i}`, invoiceNumber: `INV-${name}`, studentName: name })), hasMore: false }),
      })
    }),
  getInvoiceTotals: () => new Promise(() => {}),
}))
vi.mock('@edforge/finance-services', async (importOriginal) => ({
  ...(await importOriginal<typeof FinanceServices>()),
  useAcademicYears: () => ({ data: [{ yearId: 'y-2083', name: '2083', isCurrent: true, status: 'active', startDate: '2026-04-14', endDate: '2027-04-13' }], isLoading: false }),
  useDashboardSummary: () => ({ data: undefined, isLoading: false }),
  useGradingPeriods: () => ({ data: [] }),
  useFeeStructures: () => ({ data: [] }),
  useExportInvoicesCsv: () => ({ mutate: vi.fn(), isPending: false }),
  useIssueInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useCancelInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useBulkIssueInvoices: () => ({ mutateAsync: vi.fn(), isPending: false }),
  useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false, isError: false }),
}))
vi.mock('../../../../stores/app.store', () => ({ useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../../hooks/useSchoolToday', () => ({ useSchoolToday: () => '2026-11-20', useSchoolTimeZone: () => 'Asia/Kathmandu' }))
vi.mock('../../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [{ value: '', label: 'All' }] }) }))
vi.mock('../../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', timezone: 'Asia/Kathmandu', calendarSystem: 'gregorian', numberFormat: 'south_asian', locale: 'en-US' }),
  useFinanceSettingsReady: () => true,
}))
// A router that keeps the URL, so what the box writes comes back to the page.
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
}))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))

import InvoicesPage from '../index'

const pause = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const box = () => screen.getByPlaceholderText('invoicesMonth.toolbar.search') as HTMLInputElement
const names = () => ['Aashik', 'Bina', 'Ashok'].filter((n) => screen.queryAllByText(n).length > 0)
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

describe('typing in the Invoices search', () => {
  it('keeps the box and the rows, waits for a pause, and ignores a late answer', async () => {
    render(
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <InvoicesPage />
      </QueryClientProvider>,
    )
    await pause(10)
    await answer(undefined, ['Aashik', 'Bina'])
    const input = box()
    input.focus()

    const steady = (typed: string, rows: string[]) => {
      expect(box()).toBe(input)
      expect(document.activeElement).toBe(input)
      expect(input.value).toBe(typed)
      expect(screen.queryByText('invoicesMonth.loading')).toBeNull()
      expect(names()).toEqual(rows)
    }
    for (const typed of ['a', 'as', 'ash']) {
      fireEvent.change(input, { target: { value: typed } })
      await pause(120)
      steady(typed, ['Aashik', 'Bina'])
    }
    expect(h.calls.filter((c) => c.search)).toEqual([])

    await pause(300)
    expect(h.calls.filter((c) => c.search).map((c) => c.search)).toEqual(['ash'])
    steady('ash', ['Aashik', 'Bina'])

    fireEvent.change(input, { target: { value: 'asho' } })
    await pause(400)
    steady('asho', ['Aashik', 'Bina'])
    await answer('asho', ['Ashok'])
    await answer('ash', ['Aashik'])
    steady('asho', ['Ashok'])
  })
})
