/** #877 stopgap wiring: Invoices searches every page while the box is non-empty. */
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

const fake = vi.hoisted(() => ({ hook: null as null | { usePagedList: () => unknown; stats: { loadMoreCalls: number } } }))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  const { makePagedListHook } = await import('./paged-list-fake')
  const rows = Array.from({ length: 400 }, (_, i) => ({
    id: `inv-${i}`,
    invoiceNumber: `INV-${i}`,
    studentId: `s-${i}`,
    studentName: i === 260 ? 'Yogesh Thapa' : `Student ${i}`,
    grandTotal: 1000,
    amountPaid: 0,
    amountDue: 1000,
    dueDate: '2026-06-01',
    status: 'issued',
  }))
  fake.hook = makePagedListHook(rows, 'items')
  return {
    ...actual,
    useInvoicesInfinite: () => fake.hook!.usePagedList(),
    useDashboardSummary: () => ({ data: undefined, isLoading: false }),
    useIssueInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCancelInvoice: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useBulkIssueInvoices: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDownloadInvoicePdf: () => ({ mutate: vi.fn(), isPending: false }),
    useFeeStructures: () => ({ data: [] }),
    useAcademicYears: () => ({ data: [] }),
  }
})
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }),
}))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', enableDualDateDisplay: false }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn(), useSearch: () => ({}) }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))
vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => String(n), formatCompact: (n: number) => String(n) }),
}))

import InvoicesPage from '../invoices/index'

describe('Invoices: search loads every page (stopgap wiring)', () => {
  it('finds a row on page 6 of 8 without pressing Next', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <InvoicesPage />
      </QueryClientProvider>,
    )
    fireEvent.change(await screen.findByPlaceholderText('invoices.searchPlaceholder'), { target: { value: 'Yogesh' } })
    expect(await screen.findByText('Yogesh Thapa', undefined, { timeout: 3000 })).toBeTruthy()
    expect(fake.hook!.stats.loadMoreCalls).toBeGreaterThanOrEqual(5)
  })
})
