import { describe, expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }))
vi.mock('@edforge/api-client', () => ({ apiGet: api.get, apiPost: api.post }))

import { useAnswerChildPass, useChildPasses } from '../useChildPasses'

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
)
const base = '/academics/schools/s1/residential/students/st1'
const parent = expect.objectContaining({ meta: expect.objectContaining({ roleContext: 'Parent' }) })

describe('a guardian and a child’s residence passes', () => {
  it('reads the child’s room and passes as the parent', async () => {
    api.get.mockResolvedValue({ room: null, passes: [{ leaveId: 'p1', status: 'requested', familyAgreement: 'waiting' }] })
    const { result } = renderHook(() => useChildPasses('s1', 'st1'), { wrapper })
    await waitFor(() => expect(result.current.data?.passes).toHaveLength(1))
    expect(api.get).toHaveBeenCalledWith(`${base}/room`, undefined, parent)
  })

  it.each(['agree', 'decline'] as const)('sends %s for one pass as the parent', async (decision) => {
    api.post.mockResolvedValue({ leaveId: 'p1' })
    const { result } = renderHook(() => useAnswerChildPass('s1', 'st1'), { wrapper })
    await act(() => result.current.mutateAsync({ leaveId: 'p1', decision }))
    expect(api.post).toHaveBeenCalledWith(`${base}/leave-requests/p1/agreement`, { decision }, parent)
  })
})
