/**
 * The school's promotion rules: the pass mark and attendance minimum each
 * grade is judged on at the end of the year.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreatePromotionRuleDto, UpdatePromotionRuleDto } from '@aibrains/shared-types'
import { retryTransient } from '@edforge/api-client/errors'
import {
  createPromotionRule,
  deletePromotionRule,
  listPromotionRules,
  updatePromotionRule,
} from '../services/academics.service'

export const promotionRuleKeys = {
  list: (schoolId: string) => ['promotionRules', schoolId] as const,
}

export function usePromotionRules(schoolId: string) {
  return useQuery({
    queryKey: promotionRuleKeys.list(schoolId),
    queryFn: () => listPromotionRules(schoolId),
    enabled: !!schoolId,
    staleTime: 60 * 1000,
    retry: retryTransient(2),
  })
}

export function useSavePromotionRule(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { ruleId: string; body: UpdatePromotionRuleDto } | { ruleId?: undefined; body: CreatePromotionRuleDto }) =>
      input.ruleId ? updatePromotionRule(input.ruleId, schoolId, input.body) : createPromotionRule(input.body as CreatePromotionRuleDto),
    onSettled: () => queryClient.invalidateQueries({ queryKey: promotionRuleKeys.list(schoolId) }),
  })
}

export function useDeletePromotionRule(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (ruleId: string) => deletePromotionRule(ruleId, schoolId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: promotionRuleKeys.list(schoolId) }),
  })
}
