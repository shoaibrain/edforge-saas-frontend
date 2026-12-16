import { apiGet, apiPost } from '@edforge/api-client'
import type { InstalmentPlan, InstalmentPlanInput } from '@edforge/types'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'
import type { FinancePaginatedResponse } from '../types/pagination'

/** Newest first (edforge#1875). */
export async function getInstalmentPlans(schoolId: string, studentId: string): Promise<InstalmentPlan[]> {
  const response = await apiGet<FinancePaginatedResponse<InstalmentPlan> | InstalmentPlan[]>(
    `/finance/schools/${schoolId}/instalment-plans`,
    { studentId },
  )
  return normalizeFinanceListResponse(response).items
}

export function createInstalmentPlan(schoolId: string, body: InstalmentPlanInput): Promise<InstalmentPlan> {
  return apiPost<InstalmentPlan>(`/finance/schools/${schoolId}/instalment-plans`, body)
}

export function cancelInstalmentPlan(schoolId: string, planId: string): Promise<InstalmentPlan> {
  return apiPost<InstalmentPlan>(`/finance/schools/${schoolId}/instalment-plans/${planId}/cancel`, {})
}
