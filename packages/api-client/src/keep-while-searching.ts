/**
 * Rows stay on screen while a new search loads. For a list read whose key ends
 * in its filters: the last answer is shown only when the search term is what
 * changed, never across a school, a year or a filter.
 */
import { hashKey, type QueryKey } from '@tanstack/react-query'

const searchOf = (last: unknown): string => (last as { search?: string } | undefined)?.search ?? ''

export function keepWhileSearching(key: QueryKey, termOf: (last: unknown) => string = searchOf) {
  return <T>(previous: T | undefined, previousQuery?: { queryKey: QueryKey }): T | undefined => {
    if (!previousQuery) return undefined
    const before = previousQuery.queryKey
    const sameList = hashKey(before.slice(0, -1)) === hashKey(key.slice(0, -1))
    return sameList && termOf(before.at(-1)) !== termOf(key.at(-1)) ? previous : undefined
  }
}
