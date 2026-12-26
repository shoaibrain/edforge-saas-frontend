/**
 * An empty page with a cursor means "nothing yet": the list reads on by itself,
 * then leaves the rest to "Load more".
 */
import { describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useKindPages, type ListPage } from '../hooks/kinds/read'
import { EMPTY_PAGES_BY_ITSELF } from '../read-past-empty'

const more = (n: number, items: string[] = []): ListPage<string> => ({ items, hasMore: true, lastEvaluatedKey: `c${n}` })

function list(fetch: (cursor: string | undefined) => Promise<ListPage<string>>) {
  const client = new QueryClient()
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>
  return renderHook(() => useKindPages({ queryKey: ['t'], fetch, ready: true }), { wrapper }).result
}

describe('a list page that is empty but has a cursor', () => {
  it('reads on to the rows without showing an empty list', async () => {
    const fetch = vi.fn(async (cursor: string | undefined) =>
      cursor === undefined ? more(1) : cursor === 'c1' ? more(2) : { items: ['a'], hasMore: false },
    )
    const result = list(fetch)
    const seen: string[] = []
    await waitFor(() => {
      seen.push(`${result.current.state}:${result.current.rows.length}`)
      expect(result.current.rows).toEqual(['a'])
    })
    expect(seen).not.toContain('ready:0')
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('stops after a few and offers Load more, which reads the next few', async () => {
    let pages = 0
    const fetch = vi.fn(async () => more(++pages))
    const result = list(fetch)
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(result.current.hasMore).toBe(true)
    expect(fetch).toHaveBeenCalledTimes(EMPTY_PAGES_BY_ITSELF)

    act(() => result.current.loadMore())
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(EMPTY_PAGES_BY_ITSELF * 2))
    await waitFor(() => expect(result.current.state).toBe('ready'))
    expect(fetch).toHaveBeenCalledTimes(EMPTY_PAGES_BY_ITSELF * 2)
  })
})
