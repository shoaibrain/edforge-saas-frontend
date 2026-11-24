import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const service = vi.hoisted(() => ({ getCurrentAcademicYear: vi.fn() }))
vi.mock('../../services/school.service', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getCurrentAcademicYear: service.getCurrentAcademicYear,
}))

import { useCurrentAcademicYear } from '../useSchool'

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
}

function wire(status: number) {
  return Object.assign(new Error(`HTTP ${status}`), {
    isAxiosError: true,
    response: { status, data: { statusCode: status, message: 'Insufficient permissions' } },
  })
}

describe('the current school year read', () => {
  it('asks once when the role is refused', async () => {
    service.getCurrentAcademicYear.mockReset().mockRejectedValue(wire(403))
    const { result } = renderHook(() => useCurrentAcademicYear('school-1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(service.getCurrentAcademicYear).toHaveBeenCalledTimes(1)
  })

  it('asks once when the school has no current year', async () => {
    service.getCurrentAcademicYear.mockReset().mockRejectedValue(wire(404))
    const { result } = renderHook(() => useCurrentAcademicYear('school-1'), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(service.getCurrentAcademicYear).toHaveBeenCalledTimes(1)
  })
})
