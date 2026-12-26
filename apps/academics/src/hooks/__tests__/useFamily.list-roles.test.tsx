/**
 * T-17 / T-3: the server refuses the school's family list (403
 * FAMILIES_STAFF_ONLY) to a Teacher, so it is not requested for one; school
 * leaders, staff and the accountant still read it. Mocked at the API boundary.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'
import { useFamilies } from '../useFamily'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ api: {}, apiGet, apiPost: vi.fn(), apiPut: vi.fn(), apiPatch: vi.fn(), apiDelete: vi.fn() }))

const userAs = (role: string) => ({ id: 'user-1', globalRole: 'TenantUser', tenantId: 't-1', assignments: { 'school-1': role } }) as unknown as UserIdentity

function renderAs(role: string) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <ABACContext.Provider value={{ user: userAs(role), activeSchoolId: 'school-1' }}>{children}</ABACContext.Provider>
    </QueryClientProvider>
  )
  return renderHook(() => useFamilies('school-1', { limit: 200 }), { wrapper })
}

beforeEach(() => {
  apiGet.mockReset()
  apiGet.mockResolvedValue({ items: [] })
})

describe('useFamilies', () => {
  it('does not ask for the family list as a Teacher', async () => {
    const { result } = renderAs('Teacher')
    await new Promise((r) => setTimeout(r, 0))
    expect(result.current.fetchStatus).toBe('idle')
    expect(apiGet).not.toHaveBeenCalled()
  })

  it('reads it as an Accountant', async () => {
    const { result } = renderAs('Accountant')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(apiGet).toHaveBeenCalledWith('/academics/schools/school-1/families', expect.anything(), { signal: expect.any(AbortSignal) })
  })
})

describe('useFamilies past one page', () => {
  it('reads every page when it asks for the whole list, so a school with more than 200 families shows them all', async () => {
    apiGet.mockImplementation((_path: string, query: { cursor?: string }) =>
      Promise.resolve(query.cursor ? { items: [{ id: 'f2' }], hasMore: false } : { items: [{ id: 'f1' }], hasMore: true, lastEvaluatedKey: 'next' }))
    const { result } = renderAs('Accountant')
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.items.map((f) => f.id)).toEqual(['f1', 'f2'])
    expect(result.current.data?.hasMore).toBe(false)
  })
})
