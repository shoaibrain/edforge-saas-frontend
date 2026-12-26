/**
 * One grade's roster, one page at a time (plan §5.3.5): the school's
 * enrolments are never drained. Server search; active statuses kept in the
 * page. Needs enrollment:view, which Teacher holds by default.
 */
import { useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { EnrollmentResponseDto } from '@aibrains/shared-types'
import { getEnrollments } from '../services/academics.service'

const ACTIVE = new Set(['enrolled', 'active', 'pending'])

interface RosterPage {
  items: EnrollmentResponseDto[]
  next?: string
}

export function useExamRosterPage(p: { schoolId: string; yearId: string; grade: string; search: string; cursor?: string; enabled: boolean }) {
  const queryKey = ['exam-roster', p.schoolId, p.yearId, p.grade, p.search, p.cursor ?? '']
  const query = useQuery({
    queryKey,
    // The rows stay while a new search loads; a new page or grade still reads as loading.
    placeholderData: (previous: RosterPage | undefined, last?: { queryKey: readonly unknown[] }) =>
      last && queryKey.slice(0, 4).every((part, i) => last.queryKey[i] === part) && last.queryKey[4] !== p.search ? previous : undefined,
    queryFn: async (): Promise<RosterPage> => {
      const page = await getEnrollments(p.schoolId, p.yearId, { gradeLevel: p.grade, search: p.search || undefined, limit: 50, cursor: p.cursor })
      return { items: (page.items as EnrollmentResponseDto[]).filter((e) => ACTIVE.has(e.status)), next: page.hasMore ? page.lastEvaluatedKey : undefined }
    },
    enabled: p.enabled && !!p.schoolId && !!p.yearId && !!p.grade,
    staleTime: 60 * 1000,
  })
  // The old answer's next page belongs to the old search.
  const data = useMemo(() => (query.isPlaceholderData && query.data ? { ...query.data, next: undefined } : query.data), [query.data, query.isPlaceholderData])
  return { ...query, data, isLoading: query.isLoading || (query.isPlaceholderData && !query.data?.items.length) }
}
