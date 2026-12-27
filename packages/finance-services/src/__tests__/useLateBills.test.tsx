import { createElement, type ReactNode } from 'react'
import { beforeEach, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('../services/payments.service', async (original) => ({ ...(await original<object>()), getDashboardSummary: vi.fn() }))

import { getDashboardSummary } from '../services/payments.service'
import { useLateBills } from '../hooks/useLateBills'

const read = vi.mocked(getDashboardSummary)
const mount = (canRead?: boolean) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children)
  return renderHook(() => useLateBills('s1', { canRead }), { wrapper }).result
}

beforeEach(() => {
  read.mockReset()
})

it('counts late bills of every year', async () => {
  read.mockResolvedValue({ invoicesByStatus: { overdue: 24 }, overdue: 143280 } as never)
  const result = mount()
  expect(result.current.count).toEqual({ state: 'loading' })
  await waitFor(() => expect(result.current).toEqual({ count: { state: 'known', value: 24 }, amount: { state: 'known', value: 143280 } }))
  expect(read).toHaveBeenCalledWith('s1', undefined)
})

it('a failed read is unavailable; no right to read asks nothing', async () => {
  read.mockRejectedValue(new Error('down'))
  const result = mount()
  await waitFor(() => expect(result.current.count).toEqual({ state: 'unavailable' }))
  read.mockClear()
  expect(mount(false).current.amount).toEqual({ state: 'off' })
  expect(read).not.toHaveBeenCalled()
})
