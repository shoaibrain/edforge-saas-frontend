import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ABACContext } from '@edforge/abac'
import { useEveryFamily } from '../useFamily'

const listFamilies = vi.hoisted(() =>
  vi.fn(async (_school: string, p: { cursor?: string }) =>
    p.cursor ? { items: [{ id: 'f2' }], hasMore: false } : { items: [{ id: 'f1' }], hasMore: true, lastEvaluatedKey: 'next' },
  ),
)
vi.mock('../../services/academics.service', async (load) => ({ ...(await load<object>()), listFamilies }))

const client = new QueryClient()
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>
    <ABACContext.Provider value={{ user: { globalRole: 'TenantAdmin' } } as never}>{children}</ABACContext.Provider>
  </QueryClientProvider>
)

describe('useEveryFamily', () => {
  it('reads one page, and the rest only when asked', async () => {
    const { result, rerender } = renderHook(({ all }) => useEveryFamily('school-1', { all }), { wrapper, initialProps: { all: false } })
    await waitFor(() => expect(result.current.items).toHaveLength(1))
    expect(listFamilies).toHaveBeenCalledTimes(1)
    rerender({ all: true })
    await waitFor(() => expect(result.current.items).toHaveLength(2))
  })
})
