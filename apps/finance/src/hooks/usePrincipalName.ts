import { useQuery } from '@tanstack/react-query'
import { apiGet } from '@edforge/api-client'

/** The school's principal, by name: who a refund or a late void waits for. */
export function usePrincipalName(schoolId: string): string | undefined {
  return useQuery({
    queryKey: ['school-principal', schoolId],
    queryFn: () => apiGet<{ principalName?: string }>(`/schools/${encodeURIComponent(schoolId)}`),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  }).data?.principalName
}
