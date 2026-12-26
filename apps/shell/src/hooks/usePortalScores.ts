/**
 * A student's own scores, as they and their family read them: quiz and test
 * scores a teacher has shared (behind `acadScoreSharing`), and published report
 * cards. The server narrows both to that student; nothing here works out a grade.
 */
import { useQuery } from '@tanstack/react-query'
import type { ResultCardListResponseDto } from '@aibrains/shared-types'
import { useAcadFlag } from '@edforge/abac'
import { apiGet } from '../lib/api'
import { usePortalRequest } from '../lib/portal-role'

/** `GET /academics/grades/shared-scores` (edforge #2650); not in shared-types yet. */
export interface SharedScore {
  sectionId: string
  assignmentId: string
  sharedAt: string
  courseName?: string
  name: string
  date?: string
  earnedPoints?: number
  possiblePoints: number
  isMissing?: true
  isExcused?: true
}

export function usePortalScores(studentId: string, schoolId: string, academicYearId: string | undefined) {
  const request = usePortalRequest()
  const sharing = useAcadFlag('acadScoreSharing')
  const shared = useQuery({
    queryKey: ['portal-shared-scores', studentId, schoolId, academicYearId],
    queryFn: () => apiGet<{ items: SharedScore[] }>('/academics/grades/shared-scores', { schoolId, studentId, academicYearId: academicYearId! }, request),
    enabled: sharing && !!studentId && !!schoolId && !!academicYearId,
    staleTime: 60_000,
  })
  const cards = useQuery({
    queryKey: ['portal-result-cards', studentId, schoolId],
    queryFn: () => apiGet<ResultCardListResponseDto>('/academics/result-cards', { schoolId, studentId, status: 'published' }, request),
    enabled: !!studentId && !!schoolId,
    staleTime: 300_000,
  })
  return { sharing, shared, cards }
}
