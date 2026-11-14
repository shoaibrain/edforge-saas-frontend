/** #877 stopgap wiring: Payments searches every page while the box is non-empty. */
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

const fake = vi.hoisted(() => ({ hook: null as null | { usePagedList: () => unknown; stats: { loadMoreCalls: number } } }))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  const { makePagedListHook } = await import('./paged-list-fake')
  const rows = Array.from({ length: 400 }, (_, i) => ({
    id: `pay-${i}`,
    receiptNumber: `RCP-${i}`,
    invoiceId: `inv-${i}`,
    studentAccountId: `acc-${i}`,
    studentName: i === 260 ? 'Yogesh Thapa' : `Student ${i}`,
    amount: 1000,
    currency: 'NPR',
    gateway: 'cash',
    status: 'completed',
    paidAt: '2026-06-01',
    refunds: [],
  }))
  fake.hook = makePagedListHook(rows, 'data')
  return {
    ...actual,
    useSchoolPayments: () => fake.hook!.usePagedList(),
    usePaymentsSummary: () => ({ data: undefined, isLoading: false, isError: true }),
    useVoidPayment: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useCreateRefund: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useExportPaymentsCsv: () => ({ mutateAsync: vi.fn(), isPending: false }),
    useDownloadReceiptPdf: () => ({ mutate: vi.fn(), isPending: false }),
  }
})
vi.mock('../../../hooks/useSchoolGradeOptions', () => ({ useSchoolGradeOptions: () => ({ options: [] }) }))
vi.mock('../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 's-1' }),
}))
vi.mock('../../../layouts/FinanceLayout', () => ({
  useFinanceSettings: () => ({ currency: 'NPR', calendarSystem: 'gregorian', enableDualDateDisplay: false }),
  useFinanceSettingsReady: () => true,
}))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/i18n', () => ({
  useTranslation: () => ({ t: (k: string) => k, i18n: { language: 'en' } }),
  normalizePlatformLanguage: (l: string) => l,
}))
vi.mock('@edforge/types/use-currency', () => ({
  useCurrency: () => ({ format: (n: number) => String(n), formatCompact: (n: number) => String(n) }),
}))

import PaymentsPage from '../payments/index'

describe('Payments: search loads every page (stopgap wiring)', () => {
  it('finds a row on page 6 of 8 without pressing Next', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PaymentsPage />
      </QueryClientProvider>,
    )
    fireEvent.change(await screen.findByPlaceholderText('paymentsList.searchPlaceholder'), { target: { value: 'Yogesh' } })
    expect(await screen.findByText('Yogesh Thapa', undefined, { timeout: 3000 })).toBeTruthy()
    expect(fake.hook!.stats.loadMoreCalls).toBeGreaterThanOrEqual(5)
  })
})
