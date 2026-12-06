import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ apiGet }))

import { getTotalFromPages, useStudents, useStudentTotal } from '../useStudents'

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('student list totals', () => {
  beforeEach(() => apiGet.mockReset())

  it('every roster page asks for the server total, so the count is known from the first page', async () => {
    apiGet.mockResolvedValue({ items: [{ studentId: 'a' }], hasMore: true, lastEvaluatedKey: 'k1', total: 318 })
    const { result } = renderHook(() => useStudents({ schoolId: 'school-1', limit: 200 }), { wrapper })
    await waitFor(() => expect(result.current.data).toBeDefined())
    expect(apiGet).toHaveBeenCalledWith('/academics/students', { schoolId: 'school-1', limit: 200, total: true }, { signal: expect.any(AbortSignal) })
    expect(getTotalFromPages(result.current.data)).toBe(318)
  })

  it('useStudentTotal reads one row and the total', async () => {
    apiGet.mockResolvedValue({ items: [], hasMore: true, total: 50 })
    const { result } = renderHook(() => useStudentTotal('school-1', { status: 'pending' }), { wrapper })
    await waitFor(() => expect(result.current.data).toBe(50))
    expect(apiGet).toHaveBeenCalledWith('/academics/students', { schoolId: 'school-1', status: 'pending', limit: 1, total: true })
  })

  it('useStudentTotal is null when the server sends no total', async () => {
    apiGet.mockResolvedValue({ items: [], hasMore: false })
    const { result } = renderHook(() => useStudentTotal('school-1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
  })
})
