import { renderHook } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import type { SearchRow } from '@edforge/api-client/hooks'

const rows: SearchRow[] = []
vi.mock('@edforge/api-client/hooks', () => ({
  useSchoolSearch: (_school: string, text: string) => ({
    asked: !!text,
    refetch: vi.fn(),
    groups: text ? { invoices: { state: 'ready', rows, hasMore: false } } : {},
  }),
}))
vi.mock('../../../hooks/useSecureNavItems', () => ({ useSecureNavItems: (items: unknown[]) => items }))
vi.mock('../../../lib/shell-people', () => ({ worksAt: () => true }))
vi.mock('../../../lib/shell-context', () => ({ useSettings: () => ({ timezone: 'America/Denver' }) }))
vi.mock('../../home/phone/hooks', () => ({ useWholeMoney: () => (n: number) => `$${n.toLocaleString('en-US')}` }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: {} }) }))
vi.mock('@edforge/date-utils', () => ({ schoolToday: () => '2027-02-10' }))

import { useSchoolRecords } from '../useSchoolRecords'

const row = (over: Partial<SearchRow>): SearchRow => ({ id: 'i1', kind: 'invoice', schoolId: 'school-1', title: 'INV-2026-0412', subtitle: 'Ethan Carter · overdue', open: { invoiceId: 'i1' }, ...over })

beforeAll(async () => {
  await initI18n('en')
})

describe('invoice rows', () => {
  it('read as the student and period, then what is owed, how late and the number', () => {
    rows.splice(0, rows.length, row({ invoice: { studentName: 'Ethan Carter', billingPeriod: 'January 2027', amountDue: 4500, currency: 'USD', dueDate: '2027-01-30', status: 'overdue', isOverdue: true } }))
    const { result } = renderHook(() => useSchoolRecords({ kind: 'name', term: 'eth' } as never, true))
    expect(result.current.matched[0]).toMatchObject({ title: 'Ethan Carter, January 2027', detail: '$4,500 · 11 days late · INV-2026-0412', tone: 'warning' })
  })

  it('without facts, keep what the server wrote', () => {
    rows.splice(0, rows.length, row({}))
    const { result } = renderHook(() => useSchoolRecords({ kind: 'name', term: 'eth' } as never, true))
    expect(result.current.matched[0]).toMatchObject({ title: 'INV-2026-0412', detail: 'Ethan Carter · overdue' })
    expect(result.current.matched[0].tone).toBeUndefined()
  })
})
