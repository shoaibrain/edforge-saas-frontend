import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { InstalmentPlan, InstalmentPlanInput } from '@edforge/types'
import { cancelInstalmentPlan, createInstalmentPlan, getInstalmentPlans } from '../services/instalment-plans.service'
import { paymentKeys } from './usePayments'

export const instalmentPlanKeys = {
  all: ['instalment-plans'] as const,
  student: (schoolId: string, studentId: string) => [...instalmentPlanKeys.all, schoolId, studentId] as const,
}

export function useInstalmentPlans(schoolId: string, studentId: string, enabled = true) {
  return useQuery({
    queryKey: instalmentPlanKeys.student(schoolId, studentId),
    queryFn: () => getInstalmentPlans(schoolId, studentId),
    enabled: enabled && !!schoolId && !!studentId,
    staleTime: 30_000,
  })
}

export function useCreateInstalmentPlan(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<InstalmentPlan, Error, InstalmentPlanInput>({
    mutationFn: (body) => createInstalmentPlan(schoolId, body),
    onSettled: (_plan, _error, body) => {
      queryClient.invalidateQueries({ queryKey: instalmentPlanKeys.student(schoolId, body.studentId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
    },
  })
}

export function useCancelInstalmentPlan(schoolId: string, studentId: string) {
  const queryClient = useQueryClient()
  return useMutation<InstalmentPlan, Error, string>({
    mutationFn: (planId) => cancelInstalmentPlan(schoolId, planId),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: instalmentPlanKeys.student(schoolId, studentId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
    },
  })
}
