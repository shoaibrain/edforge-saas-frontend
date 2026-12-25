/**
 * useFeeAssignments — the students an opt-in fee bills (#701).
 */

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { BulkStudentFeeAssignmentDto } from '@edforge/types'
import {
  bulkFeeAssignments,
  endFeeAssignment,
  getFeeAssignments,
  getStudentFeeAssignments,
  type FeeAssignmentListStatus,
} from '../services/fee-assignments.service'
import { feeStructureKeys } from './useFeeStructures'
import { paymentKeys } from './usePayments'

export const feeAssignmentKeys = {
  all: ['feeAssignments'] as const,
  forFee: (schoolId: string, feeStructureId: string, status: FeeAssignmentListStatus) =>
    [...feeAssignmentKeys.all, 'fee', schoolId, feeStructureId, status] as const,
  forStudent: (schoolId: string, studentId: string, status: FeeAssignmentListStatus) =>
    [...feeAssignmentKeys.all, 'student', schoolId, studentId, status] as const,
}

export function useFeeAssignments(
  schoolId: string,
  feeStructureId: string | null | undefined,
  status: FeeAssignmentListStatus = 'active',
) {
  return useQuery({
    queryKey: feeAssignmentKeys.forFee(schoolId, feeStructureId ?? '', status),
    queryFn: () => getFeeAssignments(schoolId, feeStructureId!, status),
    enabled: !!schoolId && !!feeStructureId,
    staleTime: 30_000,
  })
}

export function useStudentFeeAssignments(
  schoolId: string,
  studentId: string | null | undefined,
  status: FeeAssignmentListStatus = 'active',
) {
  return useQuery({
    queryKey: feeAssignmentKeys.forStudent(schoolId, studentId ?? '', status),
    queryFn: () => getStudentFeeAssignments(schoolId, studentId!, status),
    enabled: !!schoolId && !!studentId,
    staleTime: 30_000,
  })
}

/** Assigning or ending changes who opt-in fees bill, so billable fees and bulk previews are read again. */
function useInvalidateAssignments(schoolId: string) {
  const queryClient = useQueryClient()
  return () => {
    queryClient.invalidateQueries({ queryKey: feeAssignmentKeys.all })
    queryClient.invalidateQueries({ queryKey: feeStructureKeys.all })
    queryClient.invalidateQueries({ queryKey: paymentKeys.invoices(schoolId) })
  }
}

export function useBulkFeeAssignments(schoolId: string) {
  const invalidate = useInvalidateAssignments(schoolId)
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ feeStructureId, dto }: { feeStructureId: string; dto: BulkStudentFeeAssignmentDto }) =>
      bulkFeeAssignments(schoolId, feeStructureId, dto),
    onSuccess: invalidate,
  })
}

export function useEndFeeAssignment(schoolId: string) {
  const invalidate = useInvalidateAssignments(schoolId)
  return useMutation({
    networkMode: 'always',
    mutationFn: ({ feeStructureId, studentId }: { feeStructureId: string; studentId: string }) =>
      endFeeAssignment(schoolId, feeStructureId, studentId),
    onSuccess: invalidate,
  })
}
