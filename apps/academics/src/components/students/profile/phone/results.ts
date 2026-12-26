import { useMemo } from 'react'
import type { ResultCardResponseDto } from '@aibrains/shared-types'
import { useResultCards } from '../../../../hooks/useResultCards'

/**
 * The student's published result cards this year, oldest first, read by the
 * year's enrollment (the server's enrollment index; a studentId alone is
 * refused and a school-wide read filtered by student would page every card).
 */
export function usePublishedCards(schoolId: string, enrollmentId: string | undefined) {
  const query = useResultCards({ schoolId, enrollmentId, status: 'published', limit: 50 }, !!schoolId && !!enrollmentId)
  const cards = useMemo(
    () => [...(query.data?.items ?? [])].filter((c) => c.status === 'published').sort((a, b) => (a.publishedAt ?? a.updatedAt).localeCompare(b.publishedAt ?? b.updatedAt)),
    [query.data],
  )
  return { cards, isLoading: query.isLoading && !!enrollmentId, isError: query.isError }
}

/** The figure a card leads with: GPA on letter-grade schemes, the percentage where the school grades by division. */
export function headline(card: ResultCardResponseDto): { value: number; kind: 'gpa' | 'pct' } {
  return card.division != null && card.percentage != null ? { value: card.percentage, kind: 'pct' } : { value: card.termGpa, kind: 'gpa' }
}
