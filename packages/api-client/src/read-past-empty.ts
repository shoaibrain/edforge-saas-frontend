import { useEffect } from 'react'

/** How many empty pages in a row are read before the person is offered "Load more". */
export const EMPTY_PAGES_BY_ITSELF = 5

interface PagedRead {
  data?: { pages: { items?: unknown[] }[] }
  hasNextPage: boolean
  isFetching: boolean
  isFetchNextPageError: boolean
  isPlaceholderData: boolean
  fetchNextPage: () => unknown
}

/**
 * The server may answer a filtered list with an empty page and a cursor: nothing yet, keep reading.
 * Reads on by itself, and answers true while it does, so no screen calls the list empty meanwhile.
 */
export function useReadPastEmpty({ data, hasNextPage, isFetching, isFetchNextPageError, isPlaceholderData, fetchNextPage }: PagedRead): boolean {
  const pages = data?.pages ?? []
  let empty = 0
  while (empty < pages.length && !pages[pages.length - 1 - empty].items?.length) empty++
  const reading = hasNextPage && !isPlaceholderData && !isFetchNextPageError && empty % EMPTY_PAGES_BY_ITSELF !== 0
  useEffect(() => {
    if (reading && !isFetching) void fetchNextPage()
  }, [reading, isFetching, fetchNextPage, pages.length])
  return reading
}
