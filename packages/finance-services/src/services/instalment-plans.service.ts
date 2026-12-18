import { apiGet, apiPost } from '@edforge/api-client'
import type { CreateInstalmentPlanDto, InstalmentPlanView } from '@aibrains/shared-types'

/** A student's payment plans, newest first, each with its state today (edforge#1875). */
export async function getInstalmentPlans(schoolId: string, studentId: string): Promise<InstalmentPlanView[]> {
  const res = await apiGet<{ items?: InstalmentPlanView[] }>(`/finance/schools/${schoolId}/instalment-plans`, { studentId })
  return Array.isArray(res?.items) ? res.items : []
}

/** Splits an account's balance into dated parts; the plan is in effect once the server answers. */
export function createInstalmentPlan(schoolId: string, body: CreateInstalmentPlanDto): Promise<InstalmentPlanView> {
  return apiPost<InstalmentPlanView, CreateInstalmentPlanDto>(`/finance/schools/${schoolId}/instalment-plans`, body)
}
