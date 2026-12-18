import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FinanceApprovalItem } from '@aibrains/shared-types'
import { decideFinanceApproval, getFinanceApprovals } from '../services/refund-approvals.service'
import { paymentKeys } from './usePayments'
import { ledgerAuditKeys } from './useLedgerAudit'

export const financeApprovalKeys = {
  all: ['finance-approvals'] as const,
  school: (schoolId: string) => ['finance-approvals', schoolId] as const,
}

/** The school's waiting finance approvals, read only while a caller needs them. */
export function useFinanceApprovals(schoolId: string | null | undefined, enabled = true) {
  return useQuery({
    queryKey: financeApprovalKeys.school(schoolId ?? ''),
    queryFn: () => getFinanceApprovals(schoolId!),
    enabled: !!schoolId && enabled,
    staleTime: 30_000,
  })
}

export type RefundDecision = { item: FinanceApprovalItem; action: 'approve' } | { item: FinanceApprovalItem; action: 'decline'; reason: string }

/** Approve or decline a waiting refund through the route its approval item names. */
export function useDecideRefund(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (d: RefundDecision) =>
      d.action === 'approve' ? decideFinanceApproval(d.item.approve, {}) : decideFinanceApproval(d.item.decline, { reason: d.reason }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: financeApprovalKeys.school(schoolId) })
      queryClient.invalidateQueries({ queryKey: paymentKeys.all })
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
    },
  })
}
