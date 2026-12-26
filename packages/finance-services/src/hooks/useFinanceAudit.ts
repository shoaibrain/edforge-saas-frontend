/**
 * Export audit: every finance activity row a range holds, read page by page,
 * with the names of the people in it. A range too long to finish rejects
 * rather than give a short file.
 */

import { useQueryClient } from '@tanstack/react-query'
import { getFinanceAuditEvents, type FinanceAuditEvent, type FinanceAuditQuery } from '../services/finance-audit.service'
import { getUserDisplayName } from '../services/user-names.service'
import { drainPages } from '../utils/drain-pages'
import { isUserId, userNameKeys } from './useUserDisplayNames'
import { useMoneyMutation } from './useMoneyMutation'

export interface FinanceAuditExport {
  events: FinanceAuditEvent[]
  /** Display names by user id; an id the directory cannot name is absent. */
  names: Record<string, string>
}

export function useExportFinanceAudit() {
  const queryClient = useQueryClient()
  return useMoneyMutation<FinanceAuditExport, Error, Omit<FinanceAuditQuery, 'limit' | 'cursor'>>({
    mutationFn: async (query) => {
      const events = await drainPages((cursor) => getFinanceAuditEvents({ ...query, limit: 200, cursor }), {
        maxPages: 50,
        keyOf: (e) => e.eventId,
      })
      const names: Record<string, string> = {}
      await Promise.all(
        [...new Set(events.map((e) => e.operatorId).filter(isUserId))].map(async (id) => {
          const name = await queryClient
            .fetchQuery({ queryKey: userNameKeys.one(id), queryFn: () => getUserDisplayName(id), staleTime: 10 * 60_000 })
            .catch(() => null)
          if (name) names[id] = name
        }),
      )
      return { events, names }
    },
  })
}
