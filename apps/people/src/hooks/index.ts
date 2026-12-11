/**
 * Hooks Barrel Export
 */

export {
  staffKeys,
  invalidatePeople,
  useStaffDetail,
  useStaffAssignments,
  useStaffEmploymentHistory,
  useCreateStaff,
  useCreateStaffWithUser,
  useUpdateStaff,
  useArchiveStaff,
  useGiveLogin,
  useChangeLoginEmail,
  applyLoginEmailChange,
  retryNewLogin,
  useSendInvitation,
  useUserRoles,
  useAddSchoolRole,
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

