/**
 * Discount rules: discounts invoice generation takes off a fee line on its
 * own. School-scoped under /finance/schools/:schoolId/discount-rules. Only
 * sibling rules are accepted (400 DISCOUNT_RULE_TYPE_NOT_SUPPORTED for any
 * other condition). Delete is soft: the rule comes back with isActive false.
 */

import { apiDelete, apiGet, apiPatch, apiPost } from '@edforge/api-client'
import type { CreateDiscountRuleDto, DiscountRule, UpdateDiscountRuleDto } from '@edforge/types'
import type { FinancePaginatedResponse } from '../types/pagination'
import { normalizeFinanceListResponse } from '../utils/normalize-finance-list-response'

export interface DiscountRuleListParams {
  academicYearId?: string
  isActive?: boolean
  limit?: number
  cursor?: string
}

const base = (schoolId: string) => `/finance/schools/${schoolId}/discount-rules`

export async function getDiscountRules(
  schoolId: string,
  params: DiscountRuleListParams = {},
): Promise<FinancePaginatedResponse<DiscountRule>> {
  const query = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''))
  return normalizeFinanceListResponse(
    await apiGet<FinancePaginatedResponse<DiscountRule> | DiscountRule[]>(base(schoolId), query),
  )
}

export function getDiscountRule(schoolId: string, discountRuleId: string): Promise<DiscountRule> {
  return apiGet<DiscountRule>(`${base(schoolId)}/${discountRuleId}`)
}

export function createDiscountRule(schoolId: string, data: CreateDiscountRuleDto): Promise<DiscountRule> {
  return apiPost<DiscountRule, CreateDiscountRuleDto>(base(schoolId), data)
}

export function updateDiscountRule(schoolId: string, discountRuleId: string, data: UpdateDiscountRuleDto): Promise<DiscountRule> {
  return apiPatch<DiscountRule, UpdateDiscountRuleDto>(`${base(schoolId)}/${discountRuleId}`, data)
}

export function deleteDiscountRule(schoolId: string, discountRuleId: string): Promise<DiscountRule> {
  return apiDelete<DiscountRule>(`${base(schoolId)}/${discountRuleId}`)
}
