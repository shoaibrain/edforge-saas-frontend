/**
 * May the signed-in person upload their own photo (A-1, edforge#2200 Q16)?
 * Staff, guardians and organization admins always may. A student may only
 * when their school turned `features.studentSelfPhotoUpload` on and they are
 * 13 to 18 on the school's today. Until the student record and the school's
 * configuration have both loaded, or when either can't be read, the answer
 * is no.
 */
import { useQuery } from '@tanstack/react-query'
import { SCHOOL_READ_STALE_MS, schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { useSchoolToday } from '@edforge/date-utils'
import { isListedSchool, useAcadFlag } from '@edforge/abac'
import { featureSwitchesQuery } from '@edforge/api-client/features'
import { studentPhotoUploadAllowed } from '@edforge/ui/photo'
import type { SchoolFeaturesDto } from '@aibrains/shared-types'
import { rolesAt } from '../lib/shell-people'
import { tenantService } from '../services/tenant.service'
import { useAppStore } from '../stores/app.store'
import { useAuthStore } from '../stores/auth.store'
import { useStudentIdentity } from './useStudentIdentity'

export type StudentPhotoGate = 'loading' | 'allowed' | 'no'

const isStudent = (user: ReturnType<typeof useAuthStore.getState>['user']) =>
  !!user && user.globalRole !== 'TenantAdmin' && Object.keys(user.assignments ?? {}).some((id) => rolesAt(user, id).includes('Student'))

/** The same rule for a student alone: 'no' for everyone else. */
function useStudentPhotoRule(): StudentPhotoGate {
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const today = useSchoolToday()
  const student = isStudent(user)
  const { studentProfile, isLoading } = useStudentIdentity()
  const config = useQuery({
    queryKey: schoolConfigurationKey(activeSchoolId),
    queryFn: () => tenantService.getSchoolConfiguration(activeSchoolId!),
    enabled: student && !!activeSchoolId,
    retry: false,
    staleTime: SCHOOL_READ_STALE_MS,
  })
  if (!student) return 'no'
  if (isLoading || config.isLoading) return 'loading'
  const features = (config.data as { features?: SchoolFeaturesDto } | undefined)?.features
  const allowed = studentPhotoUploadAllowed({
    birthDate: typeof studentProfile?.dateOfBirth === 'string' ? studentProfile.dateOfBirth : undefined,
    schoolAllowsSelfPhotos: features?.studentSelfPhotoUpload,
    today,
  })
  return allowed ? 'allowed' : 'no'
}

/**
 * The rule for the picture on a student's record (the account's Your picture).
 * The server keeps it with the school's student documents and refuses it
 * (STUDENT_DOCUMENTS_DISABLED) until those are on, so it isn't offered before.
 */
export function useStudentPhotoGate(): StudentPhotoGate {
  const user = useAuthStore((s) => s.user)
  const documentsOn = useAcadFlag('acadStudentDocuments')
  const switches = useQuery({ ...featureSwitchesQuery(), enabled: isStudent(user) && isListedSchool(user?.tenantId) })
  const gate = useStudentPhotoRule()
  if (gate === 'no') return 'no'
  if (switches.isLoading) return 'loading'
  // Switches that couldn't be read offer nothing, not even on what was read before.
  return documentsOn && !switches.isError ? gate : 'no'
}

export function useOwnPhotoUploadAllowed(): boolean {
  const user = useAuthStore((s) => s.user)
  const gate = useStudentPhotoRule()
  if (!user) return false
  return !isStudent(user) || gate === 'allowed'
}
