import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const apiGet = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({ apiGet }))

import { useExamPattern } from '../useExams'

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{children}</QueryClientProvider>
}

describe('exam types (Round 3 P1-2)', () => {
  beforeEach(() => apiGet.mockReset())

  it('sends the school, so a principal or teacher is not refused for a missing schoolId', async () => {
    apiGet.mockResolvedValue({ archetype: 'PABSON', examPattern: ['terminal'] })
    const { result } = renderHook(() => useExamPattern('school-1'), { wrapper })
    await waitFor(() => expect(result.current.data?.examPattern).toEqual(['terminal']))
    expect(apiGet).toHaveBeenCalledWith('/academics/exams/exam-pattern', { schoolId: 'school-1' })
  })

  it('waits for a school', () => {
    renderHook(() => useExamPattern(''), { wrapper })
    expect(apiGet).not.toHaveBeenCalled()
  })
})
