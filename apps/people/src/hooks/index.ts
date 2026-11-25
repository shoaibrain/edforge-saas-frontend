/**
 * Hooks Barrel Export
 */

export { usePaginatedQuery } from './usePaginatedQuery'
export type {
  PaginatedResponse,
  UsePaginatedQueryOptions,
  UsePaginatedQueryResult,
} from './usePaginatedQuery'

export { useModalState } from './useModalState'
export type {
  ModalMode,
  ModalState,
  UseModalStateResult,
} from './useModalState'

export {
  staffKeys,
  useStaffList,
  useStaffSummary,
  useStaffDetail,
  useStaffAssignments,
  useStaffEmploymentHistory,
  useCreateStaff,
  useCreateStaffWithUser,
  useUpdateStaff,
  useArchiveStaff,
  useGiveLogin,
  useCreateAssignment,
  useUpdateAssignment,
  useRemoveAssignment,
  useUpdateEmploymentStatus,
  usePreviewEmploymentStatus,
  useEmploymentStatusPlan,
  // Credentials
  useStaffCredentials,
  useCreateCredential,
  useUpdateCredential,
  useDeleteCredential,
  // Trainings (Sprint B)
  useStaffTrainings,
  useCreateStaffTraining,
  useUpdateStaffTraining,
  useDeleteStaffTraining,
  // Leave
  useStaffLeaveRequests,
  useCreateLeaveRequest,
  useApproveLeave,
  useRejectLeave,
  useCancelLeave,
} from './useStaff'

export { useSchools } from './useSchools'
export type { School, UseSchoolsResult } from './useSchools'

export { useCurrentAcademicYear } from './useAcademicYear'
export type { AcademicYear } from './useAcademicYear'

export { useSchoolEnrolledTotal } from './useSchoolEnrollment'
