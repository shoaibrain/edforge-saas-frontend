import { useQueries } from '@tanstack/react-query'
import type { ClassroomStreamDto, StreamPostDto } from '@aibrains/shared-types'
import { apiGet } from '../../lib/api'
import { retryUnlessRoleRefused, usePortalRequest } from '../../lib/portal-role'

export interface SectionPost extends StreamPostDto {
  sectionId: string
}

/** The newest page of each classroom's stream, as one list. */
export function usePortalPosts(schoolId: string, sectionIds: string[], enabled: boolean) {
  const request = usePortalRequest()
  return useQueries({
    queries: sectionIds.map((sectionId) => ({
      queryKey: ['portal-class-stream', schoolId, sectionId],
      queryFn: () => apiGet<ClassroomStreamDto>(`/academics/sections/${encodeURIComponent(sectionId)}/stream`, { schoolId, limit: 50 }, request),
      enabled: enabled && !!schoolId,
      retry: retryUnlessRoleRefused,
    })),
    combine: (results) => ({
      loading: results.some((r) => r.isLoading),
      failed: results.some((r) => r.isError && !r.data),
      posts: results.flatMap((r, i): SectionPost[] => (r.data?.items ?? []).map((post) => ({ ...post, sectionId: sectionIds[i] }))),
      refetch: () => results.forEach((r) => void r.refetch()),
    }),
  })
}
