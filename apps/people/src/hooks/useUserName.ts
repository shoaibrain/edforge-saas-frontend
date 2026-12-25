/** Who a user id is, by the identity service's display-name lookup. Undefined until known. */
import { useQuery } from '@tanstack/react-query'
import { apiGet } from '@edforge/api-client'

export function useUserName(userId: string | undefined): string | undefined {
  const { data } = useQuery({
    queryKey: ['identity', 'user-display-name', userId],
    queryFn: async () => (await apiGet<{ displayName: string | null }>(`/users/${encodeURIComponent(userId ?? '')}/display-name`))?.displayName ?? null,
    enabled: !!userId,
    staleTime: 10 * 60_000,
    retry: false,
  })
  return data ?? undefined
}
