/**
 * The leave waiting at each school: the approvals inbox, read school by school as the other figures
 * are (SC-9). Under the frame's own query key, so the open school's answer is read once.
 */
import { useQueries } from '@tanstack/react-query'
import type { ApprovalInboxResponseDto } from '@aibrains/shared-types'
import { useFeature } from '@edforge/api-client/features'
import { retryTransient } from '@edforge/api-client/errors'
import { apiGet } from '../../../lib/api'
import { waitingOf, type SchoolWaiting } from './model'

export function useGroupWaiting(schoolIds: readonly string[], today: string, timeZone: string): Record<string, SchoolWaiting> {
  const on = useFeature('acadApprovalsInbox')
  const inboxes = useQueries({
    queries: schoolIds.map((schoolId) => ({
      queryKey: ['approvals-inbox', schoolId],
      queryFn: () => apiGet<ApprovalInboxResponseDto>('/academics/approvals/inbox', { schoolId }, { meta: { roleContext: 'Staff', gracefulDegradation: true } }),
      enabled: on,
      staleTime: 60 * 1000,
      retry: retryTransient(2),
    })),
  })
  return Object.fromEntries(
    schoolIds.map((id, i) => {
      const q = inboxes[i]!
      if (!on) return [id, { state: 'off' }]
      if (q.data) return [id, waitingOf(q.data, today, timeZone)]
      return [id, { state: q.isError ? 'failed' : 'loading' }]
    }),
  )
}
