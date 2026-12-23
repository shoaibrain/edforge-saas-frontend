/**
 * What waits for a decision, from the one read that gathers it. `unavailable`
 * names a source that did not answer, which is not the same as nothing waiting.
 * The count of it is `useApprovalsWaiting`.
 */
import type { ApprovalInboxResponseDto, ApprovalNudgeRequestDto } from '@aibrains/shared-types'
import { apiGet, apiPost } from '../../index'
import { countKeys } from '../useCounts'
import { asStaff, useKindRead, useKindWrite, withSchool, type Access, type Id } from './read'

export function useApprovalsInbox(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: countKeys.approvalsInbox(schoolId),
    fetch: () => apiGet<ApprovalInboxResponseDto>('/academics/approvals/inbox', { schoolId }, asStaff),
    ready: !!schoolId, feature: 'acadApprovalsInbox', canRead,
  })
}

/** Reminds the teachers of these classes that an exam's scores are still due. */
export function useRemindScoresDue(schoolId: Id) {
  return useKindWrite((body: Omit<ApprovalNudgeRequestDto, 'reason'>) => apiPost<{ results: unknown[] }>(withSchool('/academics/approvals/nudges', schoolId ?? ''), { ...body, reason: 'marks_not_entered' }, asStaff), [])
}
