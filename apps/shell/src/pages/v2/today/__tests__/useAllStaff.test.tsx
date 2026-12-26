import { describe, expect, it } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { server } from '../../../../../../../test-utils/mocks/server'
import { useAllStaff } from '../useAllStaff'

const wrapper = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

// As the server pages: 20 unless asked, never more than 100.
function serve(count: number, fail?: (from: number) => boolean) {
  const all = Array.from({ length: count }, (_, i) => ({ staffId: `t${i}` }))
  server.use(http.get('*/staff', ({ request }) => {
    const q = new URL(request.url).searchParams
    const from = Number(q.get('cursor') ?? 0), size = Math.min(Number(q.get('limit') ?? 20), 100)
    if (fail?.(from)) return new HttpResponse(null, { status: 500 })
    const hasMore = from + size < all.length
    return HttpResponse.json({ items: all.slice(from, from + size), hasMore, ...(hasMore && { lastEvaluatedKey: String(from + size) }) })
  }))
}
const run = () => renderHook(() => useAllStaff('s1', { canRead: true }), { wrapper: wrapper() })

describe('useAllStaff', () => {
  it.each([48, 150])('reads all %i staff, not the first page', async (count) => {
    serve(count)
    const { result } = run()
    await waitFor(() => expect(result.current.state).toBe('ready'), { timeout: 8000 })
    expect(result.current.rows).toHaveLength(count)
  })

  it('says the read failed rather than showing a short list', async () => {
    serve(150, (from) => from > 0)
    const { result } = run()
    await waitFor(() => expect(result.current.state).toBe('failed'), { timeout: 8000 })
  })
})
