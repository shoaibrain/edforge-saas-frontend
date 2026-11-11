import type { FinancePaginatedResponse } from '../types/pagination'

export interface DrainPagesOptions<T> {
  maxPages: number
  keyOf: (item: T) => string
}

/**
 * Follow a cursor-paginated list to its end and return every row once.
 *
 * Short and empty pages with `hasMore: true` are normal: list endpoints apply
 * DynamoDB `Limit` before their FilterExpression. A list too long to finish
 * within `maxPages`, or one that claims more rows without giving a cursor,
 * rejects — a caller that bills or counts from this list must never act on a
 * silent prefix of it.
 */
export async function drainPages<T>(
  fetchPage: (cursor: string | undefined) => Promise<FinancePaginatedResponse<T>>,
  { maxPages, keyOf }: DrainPagesOptions<T>,
): Promise<T[]> {
  const seen = new Set<string>()
  const rows: T[] = []
  let cursor: string | undefined

  for (let page = 0; page < maxPages; page++) {
    const { items, hasMore, lastEvaluatedKey } = await fetchPage(cursor)
    for (const item of items) {
      const key = keyOf(item)
      if (seen.has(key)) continue
      seen.add(key)
      rows.push(item)
    }
    if (!hasMore) return rows
    if (!lastEvaluatedKey) {
      throw new Error('List reported more rows but returned no cursor to fetch them')
    }
    cursor = lastEvaluatedKey
  }

  throw new Error(`List did not finish within ${maxPages} pages`)
}
