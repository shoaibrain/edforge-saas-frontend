/**
 * A money save made without a connection fails there and then. It is never kept
 * to send by itself later, when the cashier may have let it go and entered it again.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, renderHook } from '@testing-library/react'
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query'
import type { ReactNode } from 'react'

const api = vi.hoisted(() => ({ apiPost: vi.fn() }))
vi.mock('@edforge/api-client', async (importOriginal) => ({ ...(await importOriginal<object>()), ...api }))

import { useRecordManualPayment } from '@edforge/finance-services'

afterEach(() => {
  onlineManager.setOnline(true)
  api.apiPost.mockReset()
})

describe('a payment sent with no connection', () => {
  it('fails at once, and nothing is sent when the connection returns', async () => {
    api.apiPost.mockRejectedValue(new Error('Network Error'))
    const client = new QueryClient()
    client.mount()
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
    const { result } = renderHook(() => useRecordManualPayment('school-1'), { wrapper })
    onlineManager.setOnline(false)

    let settled = 'waiting'
    act(() => {
      result.current.mutateAsync({ amount: 100 } as never).then(() => (settled = 'saved'), () => (settled = 'failed'))
    })
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(settled).toBe('failed')

    const sent = api.apiPost.mock.calls.length
    onlineManager.setOnline(true)
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)))
    expect(api.apiPost.mock.calls.length).toBe(sent)
    client.unmount()
  })
})

describe('every finance save', () => {
  it('goes through useMoneyMutation, so none of them is queued', () => {
    const files = {
      ...import.meta.glob('../**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
      ...import.meta.glob('../../../../packages/finance-services/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true }),
    } as Record<string, string>
    const plain = Object.entries(files)
      .filter(([path]) => !path.includes('__tests__') && !path.endsWith('useMoneyMutation.ts'))
      // Asking for a file of PDFs saves no money.
      .filter(([path]) => !/useBulk(Invoice|Receipt)PdfExport\.ts$/.test(path))
      .filter(([, source]) => /\buseMutation\s*[<(]/.test(source))
      .map(([path]) => path)
    expect(Object.keys(files).length).toBeGreaterThan(100)
    expect(plain).toEqual([])
  })
})
