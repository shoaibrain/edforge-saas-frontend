/**
 * The school's course offerings and the year's academic sessions, read
 * together (AC-13): which courses each term offers. Null when they can't be
 * read: papers then come from the school's courses.
 */
import { useQuery } from '@tanstack/react-query'
import type { CourseOfferingResponseDto } from '@aibrains/shared-types'
import { apiGet } from '../lib/api'
import { readAllPages } from '../lib/exams/paging'

interface SessionRow {
  academicSessionId: string
  beginDate: string
  endDate: string
  gradingPeriodIds?: string[]
}

export type TermOfferings = Awaited<ReturnType<typeof readOfferings>>

async function readOfferings(schoolId: string, academicYearId: string) {
  const [offerings, sessions] = await Promise.all([
    readAllPages<CourseOfferingResponseDto>((cursor) => apiGet('/academics/course-offerings', { schoolId, limit: 100, ...(cursor ? { cursor } : {}) })),
    apiGet<SessionRow[] | { items: SessionRow[] }>(`/schools/${schoolId}/academic-sessions`, { academicYearId }),
  ])
  return { offerings: offerings.items, sessions: Array.isArray(sessions) ? sessions : (sessions.items ?? []) }
}

export function useTermOfferings(schoolId: string, academicYearId: string, enabled = true) {
  return useQuery({
    queryKey: ['term-offerings', schoolId, academicYearId],
    queryFn: async () => {
      try {
        return await readOfferings(schoolId, academicYearId)
      } catch {
        return null
      }
    },
    enabled: enabled && !!schoolId && !!academicYearId,
    staleTime: 5 * 60 * 1000,
    refetchOnWindowFocus: false,
  })
}
