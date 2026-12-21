/**
 * Search reads other people's records only for staff (FS-17 round 2, #1328 item 1). The permission matrix lets a
 * parent's or a student's role view students (their own family's, through the portal), so the hook itself checks
 * who is searching: a family member's search sends no request for students, staff or invoices at all. The requests
 * are watched at the network (MSW), not through a mocked hook.
 */
import type { ReactNode } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import { initI18n } from '@edforge/i18n'
import { SYSTEM_DEFAULTS } from '@edforge/config/resolved-settings'
import { server } from '../../../../../../test-utils/mocks/server'

const state = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }))

vi.mock('../../../stores/auth.store', () => ({ useAuthStore: (selector: (s: unknown) => unknown) => selector({ user: state.user }) }))
vi.mock('../../../stores/app.store', () => ({ useAppStore: (selector: (s: unknown) => unknown) => selector({ activeSchoolId: 'school-1' }) }))
// The matrix lets every role here view students, staff and invoices: the staff check must hold on its own.
vi.mock('../../../hooks/useSecureNavItems', () => ({ useSecureNavItems: <T,>(items: T[]) => items }))
vi.mock('../../../lib/shell-context', () => ({ useSettings: () => ({ ...SYSTEM_DEFAULTS, currency: 'NPR', numberFormat: 'south_asian' }) }))

import { useSearchRecords } from '../useSearchRecords'

const ADMIN = { id: 'u-1', globalRole: 'TenantAdmin', assignments: {} }
const PRINCIPAL = { id: 'u-2', globalRole: 'StandardUser', assignments: { 'school-1': 'Principal' } }
const PARENT = { id: 'u-9', globalRole: 'StandardUser', assignments: { 'school-1': 'Parent' } }
const STUDENT = { id: 'u-8', globalRole: 'StandardUser', assignments: { 'school-1': 'Student' } }
const TEACHER_AND_PARENT = { id: 'u-7', globalRole: 'StandardUser', assignments: { 'school-1': 'Parent' }, schoolRoles: { 'school-1': ['Parent', 'Teacher'] } }

const RECORD_PATH = /\/(academics\/students|staff|finance\/schools\/[^/]+\/invoices)$/
let reads: string[] = []
const onRequest = ({ request }: { request: Request }) => {
  const url = new URL(request.url)
  if (RECORD_PATH.test(url.pathname)) reads.push(url.pathname)
}

function wrapper({ children }: { children: ReactNode }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>
}

beforeAll(async () => {
  await initI18n().changeLanguage('en')
})
beforeEach(() => {
  reads = []
  server.events.on('request:start', onRequest)
  server.use(
    http.get('*/academics/students', () => HttpResponse.json({ items: [{ studentId: 's1', firstName: 'Aarav', lastName: 'Sharma', currentGradeLevel: '6' }], total: 1 })),
    http.get('*/staff', () => HttpResponse.json({ items: [{ staffId: 't1', firstName: 'Aarati', lastName: 'Poudel' }], total: 1 })),
    http.get('*/finance/schools/:sid/invoices', () =>
      HttpResponse.json({ items: [{ id: 'i1', invoiceNumber: 'INV-0412', studentName: 'Aarav Sharma', amountDue: 4500, status: 'overdue' }], total: 1 }),
    ),
  )
})
afterEach(() => {
  server.events.removeListener('request:start', onRequest)
})

const plain = { kind: 'plain', term: 'aar' } as const
const settle = () => new Promise((r) => setTimeout(r, 300))

describe('who may read records', () => {
  it.each([
    ['a parent', PARENT],
    ['a student', STUDENT],
  ])('%s sends no record request and gets no record rows', async (_who, user) => {
    state.user = user
    const { result } = renderHook(() => useSearchRecords(plain, true), { wrapper })
    await settle()
    expect(reads).toEqual([])
    expect(result.current.groups).toEqual([])
    expect(result.current.sources).toEqual([])
    expect(result.current.loading).toBe(false)
  })

  it.each([
    ['an organization admin', ADMIN],
    ['a principal', PRINCIPAL],
    ['a parent who also teaches there', TEACHER_AND_PARENT],
  ])('%s reads students, staff and invoices', async (_who, user) => {
    state.user = user
    const { result } = renderHook(() => useSearchRecords(plain, true), { wrapper })
    await waitFor(() => expect(result.current.groups.map((g) => g.source)).toEqual(['student', 'staff', 'invoice']))
    expect([...reads].sort()).toEqual(['/api/academics/students', '/api/finance/schools/school-1/invoices', '/api/staff'])
  })

  it('nobody signed in reads nothing', async () => {
    state.user = null
    renderHook(() => useSearchRecords(plain, true), { wrapper })
    await settle()
    expect(reads).toEqual([])
  })
})

describe('invoice rows', () => {
  it('say the amount in whole rupees with the tenant’s grouping, no ".00"', async () => {
    state.user = PRINCIPAL
    server.use(http.get('*/finance/schools/:sid/invoices', () => HttpResponse.json({ items: [{ id: 'i1', invoiceNumber: 'INV-0412', studentName: 'Aarav Sharma', amountDue: 145000, status: 'overdue' }], total: 1 })))
    const { result } = renderHook(() => useSearchRecords({ kind: 'invoice', term: '0412' }, true), { wrapper })
    await waitFor(() => expect(result.current.groups[0]?.hits[0]?.detail).toBeDefined())
    expect(result.current.groups[0].hits[0].detail).toBe('NPR 1,45,000 due · late · INV-0412')
  })
})
