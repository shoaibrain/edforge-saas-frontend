import { describe, it, expect, vi } from 'vitest'
import type { ReactNode } from 'react'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../../lib/api', () => ({ apiGet: vi.fn() }))

import { apiGet } from '../../lib/api'
import { usePortalGradingPeriods } from '../usePortalCurrentAcademicYear'

function wrapper({ children }: { children: ReactNode }) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
}

describe('usePortalGradingPeriods', () => {
  it('leaves out grading periods an admin removed', async () => {
    ;(apiGet as unknown as ReturnType<typeof vi.fn>).mockResolvedValue({
      items: [
        { id: 'gp-1', name: 'First Term', isActive: true },
        { id: 'gp-2', name: 'Removed term', isActive: false },
        { termId: 'gp-3', name: 'Second Term' },
      ],
    })
    const { result } = renderHook(() => usePortalGradingPeriods('school-1', 'year-1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.map((p) => p.name)).toEqual(['First Term', 'Second Term'])
    expect(result.current.data?.map((p) => p.id)).toEqual(['gp-1', 'gp-3'])
  })
})
