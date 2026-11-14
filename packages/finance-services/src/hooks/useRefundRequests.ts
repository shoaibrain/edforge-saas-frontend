import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { CreateRefundRequestDto } from '@edforge/types'
import { createRefundRequest } from '../services/refund-requests.service'
import { ledgerAuditKeys } from './useLedgerAudit'

export const refundRequestKeys = {
  all: ['refund-requests'] as const,
  school: (schoolId: string) => [...refundRequestKeys.all, schoolId] as const,
  list: (schoolId: string, status?: string) => [...refundRequestKeys.school(schoolId), 'list', status ?? ''] as const,
  detail: (schoolId: string, id: string) => [...refundRequestKeys.school(schoolId), 'detail', id] as const,
}

export function useCreateRefundRequest(schoolId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateRefundRequestDto) => createRefundRequest(schoolId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: refundRequestKeys.school(schoolId) })
      queryClient.invalidateQueries({ queryKey: ledgerAuditKeys.all })
    },
  })
}
