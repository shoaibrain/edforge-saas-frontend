/**
 * FIN-2.12: the Idempotency-Key the screen chose is the one sent. useGenerateInvoice
 * passes it through generateInvoice to the request header; without one, the
 * service still sends a fresh key (the backend refuses a create without it).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { createElement, type ReactNode } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@edforge/api-client', () => ({
  api: { get: vi.fn() },
  apiGet: vi.fn(),
  apiPost: vi.fn(() => Promise.resolve({ id: 'inv-new' })),
  apiPostWithStatus: vi.fn(),
}))

import { apiPost } from '@edforge/api-client'
import { useGenerateInvoice } from '../hooks/usePayments'

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(QueryClientProvider, { client: new QueryClient() }, children)

const headersOfCall = () =>
  (vi.mocked(apiPost).mock.calls[0][2] as { headers: Record<string, string> }).headers

describe('useGenerateInvoice Idempotency-Key', () => {
  beforeEach(() => vi.mocked(apiPost).mockClear())

  it("sends the screen's key in the Idempotency-Key header", async () => {
    const { result } = renderHook(() => useGenerateInvoice('school-1'), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ data: { studentId: 'stu-1' } as never, idempotencyKey: 'key-from-screen' })
    })
    expect(headersOfCall()['Idempotency-Key']).toBe('key-from-screen')
  })

  it('sends a fresh UUID when the caller gives none', async () => {
    const { result } = renderHook(() => useGenerateInvoice('school-1'), { wrapper })
    await act(async () => {
      await result.current.mutateAsync({ studentId: 'stu-1' } as never)
    })
    expect(headersOfCall()['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/i)
  })
})
