import { useQuery } from '@tanstack/react-query'
import { apiGet } from '@edforge/api-client'
import type { PresenceSummaryItem } from '@edforge/ui'

export function usePresenceSummary(enabled = true) {
  return useQuery({
    queryKey: ['users', 'presence', 'summary'],
    queryFn: async () => {
      try {
        const res = await apiGet<{ items: PresenceSummaryItem[] }>('/users/summary', { view: 'presence' })
        const byUserId: Record<string, PresenceSummaryItem> = {}
        for (const item of res.items ?? []) byUserId[item.userId] = item
        return byUserId
      } catch {
        return {}
      }
    },
    enabled,
    staleTime: 30 * 1000,
    retry: false,
  })
}
