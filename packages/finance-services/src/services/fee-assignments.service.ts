/**
 * Student fee assignments (#701): which students an opt-in fee structure bills.
 */

import { apiDelete, apiGet, apiPost } from '@edforge/api-client'
import { STUDENT_FEE_ASSIGNMENT_BULK_MAX } from '@aibrains/shared-types'
import type {
  BulkStudentFeeAssignmentDto,
  BulkStudentFeeAssignmentResult,
  StudentFeeAssignment,
} from '@edforge/types'

export type FeeAssignmentListStatus = 'active' | 'ended' | 'all'

export async function getFeeAssignments(
  schoolId: string,
  feeStructureId: string,
  status: FeeAssignmentListStatus = 'active',
): Promise<StudentFeeAssignment[]> {
  const res = await apiGet<{ items: StudentFeeAssignment[] }>(
    `/finance/schools/${schoolId}/fee-structures/${feeStructureId}/assignments`,
    { status },
  )
  return res.items ?? []
}

export async function getStudentFeeAssignments(
  schoolId: string,
  studentId: string,
  status: FeeAssignmentListStatus = 'active',
): Promise<StudentFeeAssignment[]> {
  const res = await apiGet<{ items: StudentFeeAssignment[] }>(
    `/finance/schools/${schoolId}/students/${studentId}/fee-assignments`,
    { status },
  )
  return res.items ?? []
}

/** The server takes at most 200 students a request; larger selections go in turn and the results are merged. */
export async function bulkFeeAssignments(
  schoolId: string,
  feeStructureId: string,
  dto: BulkStudentFeeAssignmentDto,
): Promise<BulkStudentFeeAssignmentResult> {
  const url = `/finance/schools/${schoolId}/fee-structures/${feeStructureId}/assignments/bulk`
  // A saved group (groupId) is resolved by the server in one request.
  if (!dto.studentIds) return apiPost<BulkStudentFeeAssignmentResult, BulkStudentFeeAssignmentDto>(url, dto)
  const merged: BulkStudentFeeAssignmentResult = { action: dto.action, changed: [], unchanged: [], failed: [] }
  for (let i = 0; i < dto.studentIds.length; i += STUDENT_FEE_ASSIGNMENT_BULK_MAX) {
    const studentIds = dto.studentIds.slice(i, i + STUDENT_FEE_ASSIGNMENT_BULK_MAX)
    const res = await apiPost<BulkStudentFeeAssignmentResult, BulkStudentFeeAssignmentDto>(url, { ...dto, studentIds })
    merged.changed.push(...res.changed)
    merged.unchanged.push(...res.unchanged)
    merged.failed.push(...res.failed)
  }
  return merged
}

export async function endFeeAssignment(
  schoolId: string,
  feeStructureId: string,
  studentId: string,
): Promise<StudentFeeAssignment> {
  return apiDelete<StudentFeeAssignment>(
    `/finance/schools/${schoolId}/fee-structures/${feeStructureId}/assignments/${studentId}`,
  )
}
