/**
 * Reads a cursor-paged list to its end. The exams, scores and result-card
 * routes apply their filters after the page limit (plan R3), so a short or
 * empty page proves nothing: only `hasMore: false` (or no cursor) ends a read.
 */

export interface CursorPage<T> {
  items: T[]
  hasMore?: boolean
  lastEvaluatedKey?: string
}

export interface ReadAllResult<T> {
  items: T[]
  /** False when the read stopped at `maxPages` with more pages left. */
  complete: boolean
  pages: number
}

export async function readAllPages<T>(
  fetchPage: (cursor: string | undefined) => Promise<CursorPage<T>>,
  maxPages = 200,
): Promise<ReadAllResult<T>> {
  const items: T[] = []
  let cursor: string | undefined
  let pages = 0
  for (;;) {
    const page = await fetchPage(cursor)
    pages += 1
    items.push(...(page.items ?? []))
    const next = page.hasMore === false ? undefined : page.lastEvaluatedKey
    if (!next) return { items, complete: true, pages }
    if (pages >= maxPages) return { items, complete: false, pages }
    cursor = next
  }
}

/** Runs `work` over `items` with at most `limit` in flight; results keep input order. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, work: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      out[i] = await work(items[i] as T, i)
    }
  })
  await Promise.all(runners)
  return out
}

export function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16)
  })
}
