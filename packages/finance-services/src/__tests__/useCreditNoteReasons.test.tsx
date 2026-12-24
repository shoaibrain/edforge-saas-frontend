/** The school's credit note reasons: the route, the body, and quiet while the server doesn't have them. */
import { createElement, type ReactNode } from 'react'
import { expect, it, vi } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

vi.mock('@edforge/api-client', () => ({ apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn(), apiPut: vi.fn(), apiDelete: vi.fn() }))

import { apiGet, apiPut } from '@edforge/api-client'
import { useCreditNoteReasons, useNameCreditNoteReasons } from '../index'

const path = '/finance/schools/s1/credit-note-reasons'
const get = vi.mocked(apiGet)
const put = vi.mocked(apiPut)

function mount<T>(use: () => T) {
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client: new QueryClient() }, children)
  return renderHook(use, { wrapper })
}

it.each([
  [404, undefined],
  [403, 'FEATURE_DISABLED'],
])('is off on a %s %s', async (status, code) => {
  get.mockRejectedValueOnce(Object.assign(new Error('no'), { response: { status, data: { code, message: 'no' } } }))
  const { result } = mount(() => useCreditNoteReasons('s1'))
  await waitFor(() => expect(result.current.state).toBe('off'))
  expect(get.mock.calls.at(-1)?.[0]).toBe(path)
})

it('names one reason and takes the name off another', async () => {
  put.mockResolvedValue({ items: [] })
  const { result } = mount(() => useNameCreditNoteReasons('s1'))
  const labels = { sibling_discount: 'Brothers and sisters', grant: null }
  await act(() => result.current.mutateAsync(labels))
  expect(put.mock.calls[0]?.slice(0, 2)).toEqual([path, { labels }])
})
