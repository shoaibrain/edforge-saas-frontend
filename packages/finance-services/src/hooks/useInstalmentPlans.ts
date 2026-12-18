import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { CreateInstalmentPlanDto, InstalmentPlanView } from '@aibrains/shared-types'
import { createInstalmentPlan, getInstalmentPlans } from '../services/instalment-plans.service'
import { paymentKeys } from './usePayments'

const instalmentPlanKeys = {
  all: ['instalment-plans'] as const,
  student: (schoolId: string, studentId: string) => [...instalmentPlanKeys.all, schoolId, studentId] as const,
}

export function useInstalmentPlans(schoolId: string, studentId: string) {
  return useQuery({
    queryKey: instalmentPlanKeys.student(schoolId, studentId),
    queryFn: () => getInstalmentPlans(schoolId, studentId),
    enabled: !!schoolId && !!studentId,
    staleTime: 30_000,
  })
}

export function useCreateInstalmentPlan(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation<InstalmentPlanView, Error, CreateInstalmentPlanDto>({
    mutationFn: (body) => createInstalmentPlan(schoolId, body),
    onSettled: (_plan, _error, body) => {
      queryClient.invalidateQueries({ queryKey: instalmentPlanKeys.student(schoolId, body.studentId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
    },
  })
}
