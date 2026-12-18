/**
 * Hooks barrel export
 */

export {
  useStudentAtSchool,
  useStudentProfile,
  useCreateEnrollment,
  useUpdateStudent,
  useUpdateStudentDescriptors,
  useDeleteStudent,
} from './useStudents'

export {
  useSections,
  useEnrollStudent,
  flattenSectionPages,
} from './useSections'

export {
  useAcademicYears,
  useCurrentAcademicYear,
  useGradingPeriods,
} from './useSchool'

export type { SaveStatus } from './useOfflineAttendance'
export {
  useStudentGrades,
} from './useGrades'

export { useStudentProfileActions } from './useStudentProfileActions'
