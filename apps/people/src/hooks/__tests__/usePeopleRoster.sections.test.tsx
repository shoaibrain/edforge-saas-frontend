/**
 * #1099: a role without scheduling:view (an Accountant) opening People > Staff must not
 * issue the classrooms read the server refuses; one that holds it still reads them.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const api = vi.hoisted(() => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))
const allowed = vi.hoisted(() => new Set<string>())
vi.mock('../../lib/api', () => api)
vi.mock('@edforge/abac', () => ({
  useIsSchoolLead: () => false,
  useIsTenantAdmin: () => false,
  usePermission: (_action: string, resource: string) => allowed.has(resource),
}))
vi.mock('@edforge/forms', () => ({ useTenantContext: () => ({ archetype: 'PABSON' }) }))
vi.mock('@edforge/date-utils', async (orig) => ({ ...(await orig<Record<string, unknown>>()), useSchoolToday: () => '2026-11-27' }))
vi.mock('../useAcademicYear', () => ({ useCurrentAcademicYear: () => ({ data: { yearId: 'y83', startDate: '2026-04-14' } }) }))

import { usePeopleRoster } from '../usePeopleData'

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

beforeEach(() => {
  allowed.clear()
  api.apiGet.mockReset()
  api.apiGet.mockResolvedValue({ items: [], hasMore: false })
})
afterEach(() => vi.clearAllMocks())

describe('usePeopleRoster classrooms read', () => {
  it('skips the sections read without scheduling:view', async () => {
    const { result } = renderHook(() => usePeopleRoster('school-1', { classrooms: true }), { wrapper })
    await waitFor(() => expect(api.apiGet).toHaveBeenCalled())
    expect(result.current).toBeDefined()
    expect(api.apiGet.mock.calls.map((c) => c[0])).not.toContain('/academics/sections')
  })

  it('reads the sections with scheduling:view', async () => {
    allowed.add('scheduling')
    renderHook(() => usePeopleRoster('school-1', { classrooms: true }), { wrapper })
    await waitFor(() => expect(api.apiGet.mock.calls.map((c) => c[0])).toContain('/academics/sections'))
  })
})
