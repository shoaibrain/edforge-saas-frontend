/**
 * School data Finance reads from other services: the academic year's terms
 * (identity grading periods) and the school's families (academics). Finance
 * keeps its own client so the finance remote does not import the academics app.
 */
import { apiGet } from '@edforge/api-client'
import type { FamilyMember, FamilyMembersResponse, FamilyResponse } from '@edforge/types'
import type { FinancePaginatedResponse } from '../types/pagination'

export interface GradingPeriod {
  /** The backend names it `termId`; older payloads carried `periodId`. */
  termId: string
  periodId?: string
  yearId: string
  name: string
  periodType?: 'semester' | 'trimester' | 'quarter' | 'term' | 'full_year'
  /** What the server sends today. */
  termType?: string
  isActive?: boolean
  startDate: string
  endDate: string
  sequence: number
  isCurrent: boolean
}

/** GET /schools/:schoolId/academic-years/:yearId/grading-periods (a bare array or `{ items }`). */
export async function getGradingPeriods(schoolId: string, yearId: string): Promise<GradingPeriod[]> {
  const raw = await apiGet<GradingPeriod[] | { items: GradingPeriod[] }>(`/schools/${schoolId}/academic-years/${yearId}/grading-periods`)
  // Removed periods stay in the list with isActive false (the server has no delete).
  return (Array.isArray(raw) ? raw : (raw?.items ?? [])).filter((p) => p.isActive !== false)
}

/** GET /academics/schools/:schoolId/families, one page; `namePrefix` matches the start of the family's name, any case. */
export async function listFamilies(schoolId: string, params: { cursor?: string; limit?: number; namePrefix?: string } = {}): Promise<FinancePaginatedResponse<FamilyResponse>> {
  const query: Record<string, unknown> = {}
  if (params.limit) query.limit = params.limit
  if (params.cursor) query.cursor = params.cursor
  if (params.namePrefix) query.namePrefix = params.namePrefix
  const raw = await apiGet<{ items?: FamilyResponse[]; hasMore?: boolean; lastEvaluatedKey?: string }>(`/academics/schools/${schoolId}/families`, query)
  return { items: raw?.items ?? [], hasMore: !!raw?.hasMore, lastEvaluatedKey: raw?.lastEvaluatedKey }
}

/** GET /academics/schools/:schoolId/families/:familyId: one family, with its primary contact. */
export async function getFamily(schoolId: string, familyId: string): Promise<FamilyResponse> {
  return apiGet<FamilyResponse>(`/academics/schools/${schoolId}/families/${familyId}`)
}

/** GET /academics/schools/:schoolId/families/:familyId/members: who a family token bills. */
export async function getFamilyMembers(schoolId: string, familyId: string): Promise<FamilyMember[]> {
  const raw = await apiGet<FamilyMembersResponse | FamilyMember[]>(`/academics/schools/${schoolId}/families/${familyId}/members`)
  return Array.isArray(raw) ? raw : (raw?.items ?? [])
}
