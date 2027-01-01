/**
 * A student's own scores, as they and their family read them: quiz and test
 * scores a teacher has shared (behind `acadScoreSharing`), and published report
 * cards. The server narrows both to that student; nothing here works out a grade.
 */
import { useQuery } from '@tanstack/react-query'
import type { ResultCardListResponseDto } from '@aibrains/shared-types'
import { useAcadFlag } from '@edforge/abac'
import { readApiError } from '@edforge/api-client/errors'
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

/**
 * The child's published report cards. Nothing unpublished is asked for. `null`
 * means the server doesn't open them to this family yet (`acadResultsRead`
 * off): say nothing about report cards then, neither "none" nor an error.
 */
export function usePublishedCards(studentId: string, schoolId: string) {
  const request = usePortalRequest()
  return useQuery({
    queryKey: ['portal-result-cards', studentId, schoolId],
    queryFn: () =>
      apiGet<ResultCardListResponseDto>('/academics/result-cards', { schoolId, studentId, status: 'published' }, request).then((list) => {
        // A reply with no list was not read: never "no report card", and never a crash.
        if (!Array.isArray(list?.items)) throw new Error('report cards: no list in the reply')
        return list
      }, (error: unknown) => {
        if (readApiError(error).status === 403) return null
        throw error
      }),
    enabled: !!studentId && !!schoolId,
    staleTime: 300_000,
  })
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
  const cards = usePublishedCards(studentId, schoolId)
  return { sharing, shared, cards }
}
