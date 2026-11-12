import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'

vi.mock('@edforge/api-client', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
}))

import { apiGet } from '@edforge/api-client'
import { useStudentBillableFees } from '../hooks/useBillingResolution'
import { paymentKeys } from '../hooks/usePayments'

const mockApiGet = vi.mocked(apiGet)

const answer = { gradeLevel: '1', enrollmentType: null, fees: [{ feeStructureId: 'f1', applies: true, autoAppliedAtEnrollment: false }] }

function setup(initialProps: { studentId: string; period?: string }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  const hook = renderHook(
    ({ studentId, period }: { studentId: string; period?: string }) =>
      useStudentBillableFees('sch-1', studentId, { academicYear: '2026-2027', billingPeriod: period }),
    { wrapper, initialProps },
  )
  return { client, ...hook }
}

describe('useStudentBillableFees', () => {
  beforeEach(() => vi.clearAllMocks())

  it('never shows another student’s answer while the next one loads', async () => {
    mockApiGet.mockResolvedValueOnce(answer).mockImplementationOnce(() => new Promise(() => {}))
    const { result, rerender } = setup({ studentId: 's1' })
    await waitFor(() => expect(result.current.data?.fees).toHaveLength(1))

    rerender({ studentId: 's2' })
    expect(result.current.data).toBeUndefined()
    expect(result.current.isLoading).toBe(true)
  })

  it('keeps the same student’s answer while another period loads', async () => {
    mockApiGet.mockResolvedValueOnce(answer).mockImplementationOnce(() => new Promise(() => {}))
    const { result, rerender } = setup({ studentId: 's1' })
    await waitFor(() => expect(result.current.data?.fees).toHaveLength(1))

    rerender({ studentId: 's1', period: 'First Term' })
    expect(result.current.data?.fees).toHaveLength(1)
    expect(result.current.isPlaceholderData).toBe(true)
  })

  it('asks again when the school’s invoices change', async () => {
    mockApiGet.mockResolvedValue(answer)
    const { client, result } = setup({ studentId: 's1' })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))

    await act(() => client.invalidateQueries({ queryKey: paymentKeys.invoices('sch-1') }))
    await waitFor(() => expect(mockApiGet).toHaveBeenCalledTimes(2))
  })
})
