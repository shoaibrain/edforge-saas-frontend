/**
 * FIN-AG.14: the KPIs take the server summary when present; without it the
 * "Students on active agreements" fallback counts only active agreements.
 */
import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, cleanup, within } from '@testing-library/react'

const h = vi.hoisted(() => ({
  summary: undefined as undefined | { activeCount: number; draftCount: number; studentsCovered: number },
  items: [
    { id: 'a1', title: 'A', status: 'active', agreementType: 'fixed_total', studentIds: ['s1', 's2'], coveredFeeTypes: [], effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' },
    { id: 'a2', title: 'B', status: 'cancelled', agreementType: 'fixed_total', studentIds: ['s3', 's4', 's5'], coveredFeeTypes: [], effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' },
    { id: 'a3', title: 'C', status: 'draft', agreementType: 'fixed_total', studentIds: ['s6'], coveredFeeTypes: [], effectiveFrom: '2026-01-01', effectiveTo: '2026-12-31' },
  ],
}))

vi.mock('@edforge/finance-services', () => ({
  useAgreements: () => ({
    items: h.items, isLoading: false, hasMore: false, error: null, partial: false,
    loadMore: vi.fn(), isFetchingNextPage: false, totalLoaded: h.items.length, summary: h.summary,
  }),
  buildServerPaginationProps: () => ({ serverPagination: undefined, isFetching: false }),
}))
vi.mock('@edforge/ui', () => ({
  TanstackDataTable: () => null,
  PageHeader: () => null,
  useServerSearch: () => ({ search: '', tableProps: {} }),
  StatBand: ({ metrics }: { metrics: Array<{ label: string; value: string }> }) => (
    <dl>{metrics.map((m) => <div key={m.label} data-testid={m.label}>{m.value}</div>)}</dl>
  ),
}))
vi.mock('@edforge/archetype', () => ({ UuidBadge: () => null }))
vi.mock('../../../../stores/app.store', () => ({
  useAppStore: (sel: (s: { activeSchoolId: string }) => unknown) => sel({ activeSchoolId: 'school-1' }),
}))
vi.mock('../../../../layouts/FinanceLayout', () => ({ useFinanceSettings: () => ({}) }))
vi.mock('../../../../lib/server-table-labels', () => ({ useServerTableLabels: () => ({}) }))
vi.mock('@tanstack/react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('@edforge/i18n', () => ({ useTranslation: () => ({ t: (k: string) => k }) }))

import AgreementsListPage from '../index'

afterEach(() => {
  cleanup()
  h.summary = undefined
})

const kpi = (label: string) => within(screen.getByTestId(label)).getByText(/./).textContent

describe('Agreements list KPIs', () => {
  it('without a server summary, counts students on active agreements only', () => {
    render(<AgreementsListPage />)
    expect(kpi('agreement.stats.students')).toBe('2')
    expect(kpi('agreement.stats.active')).toBe('1')
    expect(kpi('agreement.stats.draft')).toBe('1')
  })

  it('uses the server summary when present', () => {
    h.summary = { activeCount: 7, draftCount: 4, studentsCovered: 31 }
    render(<AgreementsListPage />)
    expect(kpi('agreement.stats.students')).toBe('31')
    expect(kpi('agreement.stats.active')).toBe('7')
    expect(kpi('agreement.stats.draft')).toBe('4')
  })
})
