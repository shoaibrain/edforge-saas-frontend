/**
 * Discount rules: every rule in force at the school (all years, every page),
 * one rule, and create / update / delete.
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateDiscountRuleDto, DiscountRule, UpdateDiscountRuleDto } from '@edforge/types'
import {
  createDiscountRule,
  deleteDiscountRule,
  getDiscountRule,
  getDiscountRules,
  updateDiscountRule,
} from '../services/discount-rules.service'
import { drainPages } from '../utils/drain-pages'

export const discountRuleKeys = {
  all: ['discount-rules'] as const,
  list: (schoolId: string) => [...discountRuleKeys.all, 'list', schoolId] as const,
  detail: (schoolId: string, discountRuleId: string) => [...discountRuleKeys.all, 'detail', schoolId, discountRuleId] as const,
}

/**
 * Every rule in force, across all pages. The priority between rules is only
 * readable from the whole set, so a list that does not finish rejects.
 */
export function useDiscountRules(schoolId: string) {
  return useQuery({
    queryKey: discountRuleKeys.list(schoolId),
    queryFn: () =>
      drainPages((cursor) => getDiscountRules(schoolId, { isActive: true, limit: 100, ...(cursor ? { cursor } : {}) }), {
        maxPages: 20,
        keyOf: (rule) => rule.id,
      }),
    enabled: !!schoolId,
    staleTime: 60 * 1000,
  })
}

export function useDiscountRule(schoolId: string, discountRuleId: string | undefined) {
  return useQuery({
    queryKey: discountRuleKeys.detail(schoolId, discountRuleId ?? ''),
    queryFn: () => getDiscountRule(schoolId, discountRuleId!),
    enabled: !!schoolId && !!discountRuleId,
    staleTime: 30 * 1000,
  })
}

export function useCreateDiscountRule(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<DiscountRule, Error, CreateDiscountRuleDto>({
    networkMode: 'always',
    mutationFn: (data) => createDiscountRule(schoolId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: discountRuleKeys.list(schoolId) })
    },
  })
}

export function useUpdateDiscountRule(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<DiscountRule, Error, { id: string; data: UpdateDiscountRuleDto }>({
    networkMode: 'always',
    mutationFn: ({ id, data }) => updateDiscountRule(schoolId, id, data),
    onSettled: (_rule, _error, { id }) => {
      queryClient.invalidateQueries({ queryKey: discountRuleKeys.list(schoolId) })
      queryClient.invalidateQueries({ queryKey: discountRuleKeys.detail(schoolId, id) })
    },
  })
}

export function useDeleteDiscountRule(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<DiscountRule, Error, string>({
    networkMode: 'always',
    mutationFn: (id) => deleteDiscountRule(schoolId, id),
    onSettled: (_rule, _error, id) => {
      queryClient.invalidateQueries({ queryKey: discountRuleKeys.list(schoolId) })
      queryClient.invalidateQueries({ queryKey: discountRuleKeys.detail(schoolId, id) })
    },
  })
}
