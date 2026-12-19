/**
 * Refund approvals (#2200 decision 4): what waits for a finance decision at a
 * school, and the approve or decline route each item names. The client calls
 * exactly the route the item carries.
 */
import { apiGet, apiPost } from '@edforge/api-client'
import type { FinanceApprovalItem, FinanceApprovalsResponse } from '@aibrains/shared-types'

export async function getFinanceApprovals(schoolId: string): Promise<FinanceApprovalsResponse> {
  return apiGet<FinanceApprovalsResponse>(`/finance/schools/${schoolId}/approvals`)
}

/** Approve takes an optional note; decline needs a reason (`rejectRefundSchema`). */
export async function decideFinanceApproval(route: FinanceApprovalItem['approve'], body: { notes?: string } | { reason: string }): Promise<unknown> {
  return apiPost<unknown, typeof body>(route.path, body)
}
