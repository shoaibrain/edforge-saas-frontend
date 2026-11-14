/** #877 stopgap wiring: Agreements searches every page while the box is non-empty. */
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type * as FinanceServices from '@edforge/finance-services'

const fake = vi.hoisted(() => ({ hook: null as null | { usePagedList: () => unknown; stats: { loadMoreCalls: number } } }))

vi.mock('@edforge/finance-services', async (importOriginal) => {
  const actual = await importOriginal<typeof FinanceServices>()
  const { makePagedListHook } = await import('./paged-list-fake')
  const rows = Array.from({ length: 400 }, (_, i) => ({
    id: `agr-${i}`,
    title: i === 260 ? 'Yogesh Thapa sibling plan' : `Agreement ${i}`,
    status: 'active',
    agreementType: 'payment_plan',
    studentIds: [`s-${i}`],
    effectiveFrom: '2026-04-01',
    coveredFeeTypes: ['tuition'],
  }))
  fake.hook = makePagedListHook(rows, 'items')
  return {
    ...actual,
    useAgreements: () => fake.hook!.usePagedList(),
  }
})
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

import AgreementsListPage from '../agreements/index'

describe('Agreements: search loads every page (stopgap wiring)', () => {
  it('finds a row on page 6 of 8 without pressing Next', async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AgreementsListPage />
      </QueryClientProvider>,
    )
    fireEvent.change(await screen.findByPlaceholderText('agreement.list.searchPlaceholder'), { target: { value: 'Yogesh' } })
    expect(await screen.findByText('Yogesh Thapa sibling plan', undefined, { timeout: 3000 })).toBeTruthy()
    expect(fake.hook!.stats.loadMoreCalls).toBeGreaterThanOrEqual(5)
  })
})
