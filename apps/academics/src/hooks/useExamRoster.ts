/**
 * One grade's whole roster, so the marks sheet's section and filters count
 * every student and not only the 50 on screen (plan §5.3.5: one grade, never
 * the school). Server search; active statuses kept. Needs enrollment:view,
 * which Teacher holds by default.
 */
import { useQuery } from '@tanstack/react-query'
import type { EnrollmentResponseDto } from '@aibrains/shared-types'
import { getEnrollments } from '../services/academics.service'
import { useSettledTerm } from '@edforge/api-client/settled-term'

const ACTIVE = new Set(['enrolled', 'active', 'pending'])

export function useExamRoster(p: { schoolId: string; yearId: string; grade: string; search: string; enabled: boolean }) {
  const { term } = useSettledTerm(p.search)
  const queryKey = ['exam-roster', p.schoolId, p.yearId, p.grade, term]
  return useQuery({
    queryKey,
    // The whole grade's rows stay while a search loads (the last part is the term, '' for everyone).
    placeholderData: (previous: { items: EnrollmentResponseDto[] } | undefined, last?: { queryKey: readonly unknown[] }) =>
      last && queryKey.slice(0, -1).every((part, i) => last.queryKey[i] === part) ? previous : undefined,
    queryFn: async () => {
      const items: EnrollmentResponseDto[] = []
      let cursor: string | undefined
      do {
        const page = await getEnrollments(p.schoolId, p.yearId, { gradeLevel: p.grade, search: term || undefined, limit: 200, cursor })
        items.push(...(page.items as EnrollmentResponseDto[]))
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
      } while (cursor)
      return { items: items.filter((e) => ACTIVE.has(e.status)) }
    },
    enabled: p.enabled && !!p.schoolId && !!p.yearId && !!p.grade,
    staleTime: 60 * 1000,
  })
}
