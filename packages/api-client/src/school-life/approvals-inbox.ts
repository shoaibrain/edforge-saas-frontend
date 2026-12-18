/**
 * The "Needs you" approvals inbox (acadApprovalsInbox, #2200 handoff 1.1): one
 * read of what waits for the caller's decision at a school. It lists; the
 * routes each item names decide. A kind the read could not check is in
 * `unavailable`: its count is unknown, never zero.
 */
import type { ApprovalInboxResponseDto } from '@aibrains/shared-types'
import { apiGet } from '../index'

export type ApprovalsInbox = ApprovalInboxResponseDto

export const approvalsInboxKeys = {
  all: ['approvals-inbox'] as const,
  school: (schoolId: string) => ['approvals-inbox', schoolId] as const,
}

export function getApprovalsInbox(schoolId: string): Promise<ApprovalsInbox> {
  return apiGet<ApprovalsInbox>('/academics/approvals/inbox', { schoolId }, { meta: { roleContext: 'Staff', gracefulDegradation: true } })
}
