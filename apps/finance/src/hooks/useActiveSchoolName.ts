import { useQuery } from '@tanstack/react-query'
import { getSchoolContext } from '@edforge/config/school-context-channel'

/**
 * The active school's name from the school list the shell already loaded for
 * its switcher (`['schools', tenantId]` in the shared query client). This
 * never fetches: undefined until the shell has the list, or when Finance runs
 * on its own.
 */
export function useActiveSchoolName(schoolId: string): string | undefined {
  const tenantId = getSchoolContext().tenantId ?? null
  const { data } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['schools', tenantId],
    enabled: false,
  })
  return Array.isArray(data) ? data.find((s) => s.id === schoolId)?.name : undefined
}
