/**
 * Whether Leave is one of the signed-in person's places: the school's leaders
 * (the staff's and the students' leave) and office staff (their own). The
 * sidebar, the dock and search all ask here, so they never disagree.
 */
import { isSchoolLead, rolesAtSchool } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'

export function opensLeave(user: UserIdentity | null | undefined, schoolId: string | null | undefined): boolean {
  if (!user || !schoolId) return isSchoolLead(user, schoolId)
  return isSchoolLead(user, schoolId) || rolesAtSchool(user, schoolId).includes('Staff')
}
