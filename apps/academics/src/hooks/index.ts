/**
 * Hooks barrel export
 */

export {
  useStudentAtSchool,
  useStudentProfile,
  useCreateEnrollment,
  useUpdateStudent,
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

export { useStudentProfileActions } from './useStudentProfileActions'
