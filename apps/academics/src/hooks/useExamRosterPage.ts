/**
 * One grade's roster, one page at a time (plan §5.3.5): the school's
 * enrolments are never drained. Server search; active statuses kept in the
 * page. Needs enrollment:view, which Teacher lacks until B11 or D13 (R29).
 */
import { useQuery } from '@tanstack/react-query'
import type { EnrollmentResponseDto } from '@aibrains/shared-types'
import { getEnrollments } from '../services/academics.service'

const ACTIVE = new Set(['enrolled', 'active', 'pending'])

export function useExamRosterPage(p: { schoolId: string; yearId: string; grade: string; search: string; cursor?: string; enabled: boolean }) {
  return useQuery({
    queryKey: ['exam-roster', p.schoolId, p.yearId, p.grade, p.search, p.cursor ?? ''],
    queryFn: async () => {
      const page = await getEnrollments(p.schoolId, p.yearId, { gradeLevel: p.grade, search: p.search || undefined, limit: 50, cursor: p.cursor })
      return { items: (page.items as EnrollmentResponseDto[]).filter((e) => ACTIVE.has(e.status)), next: page.hasMore ? page.lastEvaluatedKey : undefined }
    },
    enabled: p.enabled && !!p.schoolId && !!p.yearId && !!p.grade,
    staleTime: 60 * 1000,
  })
}
