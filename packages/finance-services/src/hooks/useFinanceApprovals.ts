/**
 * What waits for a finance approval at a school, and acting on one item by
 * the route it names. `canApprove` / `canDecline` on each item say whether
 * the caller may; the routes still enforce their own rules.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FinanceApprovalItem } from '@aibrains/shared-types'
import { getFinanceApprovals, postApprovalAction } from '../services/approvals.service'
import { paymentKeys } from './usePayments'
import { ledgerAuditKeys } from './useLedgerAudit'

export const financeApprovalKeys = {
  all: ['finance-approvals'] as const,
  school: (schoolId: string) => [...financeApprovalKeys.all, schoolId] as const,
}

export function useFinanceApprovals(schoolId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: financeApprovalKeys.school(schoolId),
    queryFn: () => getFinanceApprovals(schoolId),
    enabled: (options.enabled ?? true) && !!schoolId,
    staleTime: 30_000,
  })
}

export interface ApprovalActionRequest {
  item: FinanceApprovalItem
  action: 'approve' | 'decline'
  body?: Record<string, unknown>
}

export function useFinanceApprovalAction(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ item, action, body }: ApprovalActionRequest) => postApprovalAction(item[action].path, body ?? {}),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: financeApprovalKeys.school(schoolId) })
      queryClient.invalidateQueries({ queryKey: [...paymentKeys.all, 'refund-requests', schoolId] })
      queryClient.invalidateQueries({ queryKey: paymentKeys.studentAccounts(schoolId) })
      queryClient.invalidateQueries({ queryKey: [...paymentKeys.all, 'ledger', schoolId] })
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
    },
  })
}
