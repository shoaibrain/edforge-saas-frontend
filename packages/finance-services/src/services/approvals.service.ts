/**
 * What waits for a finance approval at a school (#2200 decision 4), and the
 * approve or decline an item names. Each item carries its own route; the
 * client calls exactly that one.
 * GET /finance/schools/:schoolId/approvals
 */
import { apiGet, apiPost } from '@edforge/api-client'
import type { FinanceApprovalsResponse } from '@aibrains/shared-types'

export async function getFinanceApprovals(schoolId: string): Promise<FinanceApprovalsResponse> {
  return apiGet<FinanceApprovalsResponse>(`/finance/schools/${schoolId}/approvals`)
}

/** POST the item's own approve or decline path, relative to the API root. */
export async function postApprovalAction(path: string, body: Record<string, unknown>): Promise<unknown> {
  return apiPost<unknown>(path, body)
}
