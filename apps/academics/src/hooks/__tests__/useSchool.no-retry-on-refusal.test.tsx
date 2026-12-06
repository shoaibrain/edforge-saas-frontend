import { describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const service = vi.hoisted(() => ({ getCurrentAcademicYear: vi.fn() }))
vi.mock('../../services/school.service', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getCurrentAcademicYear: service.getCurrentAcademicYear,
}))

import { currentAcademicYearKey } from '@edforge/api-client/school-reads'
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

  it('reads no current year as null, asked once', async () => {
    service.getCurrentAcademicYear.mockReset().mockResolvedValue(null)
    const { result } = renderHook(() => useCurrentAcademicYear('school-1'), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data).toBeNull()
    expect(service.getCurrentAcademicYear).toHaveBeenCalledTimes(1)
  })

  it('reads the entry the shell already holds, with no second request (S4-01)', async () => {
    service.getCurrentAcademicYear.mockReset()
    const client = new QueryClient()
    client.setQueryData(currentAcademicYearKey('school-1'), { yearId: 'ay-1', name: '2082/83' })
    const { result } = renderHook(() => useCurrentAcademicYear('school-1'), {
      wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
    })
    await waitFor(() => expect(result.current.data).toMatchObject({ yearId: 'ay-1' }))
    expect(service.getCurrentAcademicYear).not.toHaveBeenCalled()
  })
})
