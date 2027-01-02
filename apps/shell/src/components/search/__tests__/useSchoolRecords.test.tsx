import { renderHook } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { initI18n } from '@edforge/i18n'
import type { SearchRow } from '@edforge/api-client/hooks'

const rows: SearchRow[] = []
const server = vi.hoisted(() => ({ off: false }))
vi.mock('@edforge/api-client/hooks', () => ({
  useSchoolSearch: (_school: string, text: string) => ({
    asked: !!text,
    refetch: vi.fn(),
    groups: text
      ? Object.fromEntries(['students', 'contacts', 'invoices'].map((group) => [group, server.off ? { state: 'off' } : { state: 'ready', hasMore: false, rows: rows.filter((r) => `${r.kind}s` === group) }]))
      : {},
  }),
}))
vi.mock('../../../hooks/useSecureNavItems', () => ({ useSecureNavItems: (items: unknown[]) => items }))
vi.mock('../../../lib/shell-people', () => ({ worksAt: () => true }))
vi.mock('../../home/phone/hooks', () => ({ useWholeMoney: () => (n: number) => `$${n.toLocaleString('en-US')}` }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: {} }) }))

import { useSchoolRecords } from '../useSchoolRecords'

const row = (over: Partial<SearchRow>): SearchRow => ({ id: 'i1', kind: 'invoice', schoolId: 'school-1', title: 'INV-2026-0412', subtitle: 'Ethan Carter · overdue', open: { invoiceId: 'i1' }, ...over })

beforeAll(async () => {
  await initI18n('en')
})

describe('invoice rows', () => {
  it('read as the student and period, then what is owed, how late and the number', () => {
    rows.splice(0, rows.length, row({ invoice: { studentName: 'Ethan Carter', billingPeriod: 'January 2027', amountDue: 4500, currency: 'USD', dueDate: '2027-01-30', status: 'overdue', isOverdue: true, daysLate: 11 } }))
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

describe('why a student matched', () => {
  const student = (id: string, title: string): SearchRow => row({ id, kind: 'student', title, subtitle: '8 B', open: { studentId: id } })
  const parent: SearchRow = row({ id: 'g1', kind: 'contact', title: 'Maya Carter', subtitle: 'Guardian of Ethan Carter, Anna Carter', open: { studentId: 's1' } })
  const search = () => renderHook(() => useSchoolRecords({ kind: 'name', term: 'maya' } as never, true)).result.current.matched

  it('names the parent on each of their children whose own name does not hold the words', () => {
    rows.splice(0, rows.length, student('s1', 'Ethan Carter'), student('s2', 'Anna Rose Carter'), student('s3', 'Maya Brooks'), parent)
    expect(search().filter((h) => h.kind === 'student').map((h) => h.detail)).toEqual(['8 B · Parent: Maya Carter', '8 B · Parent: Maya Carter', '8 B'])
  })

  it('gives two students of one name only their own parent', () => {
    rows.splice(0, rows.length, student('sA', 'Sam Lee'), student('sB', 'Sam Lee'),
      row({ id: 'g1', kind: 'contact', title: 'Maya Diaz', subtitle: 'Guardian of Sam Lee', open: { studentId: 'sB' } }))
    expect(search().filter((h) => h.kind === 'student').map((h) => h.detail)).toEqual(['8 B', '8 B · Parent: Maya Diaz'])
  })

  it('names only a parent whose own name holds the words', () => {
    rows.splice(0, rows.length, student('s1', 'Ethan Carter'),
      row({ id: 'g2', kind: 'contact', title: 'John Smith', subtitle: 'Guardian of Ethan Carter, Maya Smith', open: { studentId: 's1' } }), parent)
    expect(search()[0].detail).toBe('8 B · Parent: Maya Carter')
  })

  it('names nobody when this search returned no parent for the student', () => {
    rows.splice(0, rows.length, student('s9', 'Ethan Carter'))
    expect(search()[0].detail).toBe('8 B')
  })
})

describe('a student who isn’t active', () => {
  it('has the status said as a word, never the stored value', () => {
    rows.splice(0, rows.length, row({ id: 's1', kind: 'student', title: 'Ethan Carter', subtitle: '8 B · inactive', open: { studentId: 's1' } }), row({ id: 's2', kind: 'student', title: 'Ethan Sullivan', subtitle: 'pending', open: { studentId: 's2' } }))
    const { result } = renderHook(() => useSchoolRecords({ kind: 'name', term: 'eth' } as never, true))
    expect(result.current.matched.map((h) => h.detail)).toEqual(['8 B · Inactive', 'Pending'])
  })
})

describe('the records switch off', () => {
  it('is told apart from no rows and from a failed read', () => {
    server.off = true
    const { result } = renderHook(() => useSchoolRecords({ kind: 'name', term: 'eth' } as never, true))
    server.off = false
    expect(result.current).toMatchObject({ off: true, failed: false, loading: false, matched: [] })
  })
})
