import { useMemo } from 'react'
import { useResultCards } from '../../../hooks/useResultCards'

/**
 * The student's published result cards this year, oldest first, read by the
 * year's enrollment (the server's enrollment index; a studentId alone is
 * refused and a school-wide read filtered by student would page every card).
 */
export function usePublishedCards(enrollmentId: string | undefined) {
  const query = useResultCards({ enrollmentId, status: 'published', limit: 50 }, !!enrollmentId)
  const cards = useMemo(
    () => [...(query.data?.items ?? [])].filter((c) => c.status === 'published').sort((a, b) => (a.publishedAt ?? a.updatedAt).localeCompare(b.publishedAt ?? b.updatedAt)),
    [query.data],
  )
  return { cards, isLoading: query.isLoading && !!enrollmentId, isError: query.isError }
}
