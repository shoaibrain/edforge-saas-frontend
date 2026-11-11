import { describe, it, expect, vi } from 'vitest'
import { drainPages } from '../utils/drain-pages'
import type { FinancePaginatedResponse } from '../types/pagination'

type Row = { id: string }

function pages(...responses: Array<FinancePaginatedResponse<Row>>) {
  const fetchPage = vi.fn<(cursor: string | undefined) => Promise<FinancePaginatedResponse<Row>>>()
  for (const r of responses) fetchPage.mockResolvedValueOnce(r)
  return fetchPage
}

const opts = { maxPages: 10, keyOf: (r: Row) => r.id }

describe('drainPages', () => {
  it('follows the cursor to the end and concatenates every page', async () => {
    const fetchPage = pages(
      { items: [{ id: 'a' }, { id: 'b' }], hasMore: true, lastEvaluatedKey: 'c1' },
      { items: [{ id: 'c' }], hasMore: false },
    )

    await expect(drainPages(fetchPage, opts)).resolves.toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }])
    expect(fetchPage.mock.calls).toEqual([[undefined], ['c1']])
  })

  it('keeps going past an empty page that still has more rows behind it', async () => {
    const fetchPage = pages(
      { items: [{ id: 'a' }], hasMore: true, lastEvaluatedKey: 'c1' },
      { items: [], hasMore: true, lastEvaluatedKey: 'c2' },
      { items: [{ id: 'b' }], hasMore: false },
    )

    await expect(drainPages(fetchPage, opts)).resolves.toEqual([{ id: 'a' }, { id: 'b' }])
    expect(fetchPage).toHaveBeenCalledTimes(3)
  })

  it('returns a row repeated across pages once', async () => {
    const fetchPage = pages(
      { items: [{ id: 'a' }, { id: 'b' }], hasMore: true, lastEvaluatedKey: 'c1' },
      { items: [{ id: 'b' }, { id: 'c' }], hasMore: false },
    )

    await expect(drainPages(fetchPage, opts)).resolves.toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }])
  })

  it('rejects when a page claims more rows but gives no cursor, instead of re-reading page one', async () => {
    const fetchPage = pages({ items: [{ id: 'a' }], hasMore: true })

    await expect(drainPages(fetchPage, opts)).rejects.toThrow(/no cursor/)
    expect(fetchPage).toHaveBeenCalledTimes(1)
  })

  it('rejects rather than returning a partial list when it runs out of pages', async () => {
    const fetchPage = vi.fn(async (cursor: string | undefined) => ({
      items: [{ id: `row-${cursor ?? 0}` }],
      hasMore: true,
      lastEvaluatedKey: `${Number(cursor ?? 0) + 1}`,
    }))

    await expect(drainPages(fetchPage, { ...opts, maxPages: 3 })).rejects.toThrow(/3 pages/)
    expect(fetchPage).toHaveBeenCalledTimes(3)
  })

  it('rejects the whole call when any page fails', async () => {
    const fetchPage = vi
      .fn<(cursor: string | undefined) => Promise<FinancePaginatedResponse<Row>>>()
      .mockResolvedValueOnce({ items: [{ id: 'a' }], hasMore: true, lastEvaluatedKey: 'c1' })
      .mockRejectedValueOnce(new Error('network down'))

    await expect(drainPages(fetchPage, opts)).rejects.toThrow('network down')
  })
})
