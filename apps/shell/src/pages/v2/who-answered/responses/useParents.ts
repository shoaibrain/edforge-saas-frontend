import { useQuery } from '@tanstack/react-query'
import type { FamilyListResponseDto } from '@aibrains/shared-types'
import { apiGet } from '@edforge/api-client'
import { readState } from './parents'

/**
 * Each child's adults, from the school's family list: one read for the whole
 * school, paged, never a read per child. Only the roles the server lists
 * families for ask; a family with no-contact mark is left out.
 */
export function useParents(schoolId: string, canList: boolean) {
  const families = useQuery({
    queryKey: ['families', 'everyone-with-members', schoolId],
    queryFn: async () => {
      const items: FamilyListResponseDto['items'] = []
      let cursor: string | undefined
      do {
        const page: FamilyListResponseDto = await apiGet<FamilyListResponseDto>(`/academics/schools/${encodeURIComponent(schoolId)}/families`, {
          limit: 200,
          include: 'members',
          ...(cursor && { cursor }),
        })
        items.push(...page.items)
        cursor = page.hasMore ? page.lastEvaluatedKey : undefined
      } while (cursor)
      return items
    },
    enabled: canList && !!schoolId,
    staleTime: 60_000,
  })
  return { ...readState(families.data), failed: canList && families.isError && !families.data, retry: () => void families.refetch() }
}
