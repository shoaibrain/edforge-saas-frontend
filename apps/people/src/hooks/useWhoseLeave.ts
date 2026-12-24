/**
 * Whose leave the viewer may read on the Leave page, in the order the page
 * offers it: the school's leaders read the staff's and the students', a
 * teacher the students of their own classes. Everyone else reads neither.
 */
import { useContext } from 'react'
import { ABACContext, rolesAtSchool, useAcadFlag, useIsSchoolLead } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'

export type WhoseLeave = 'staff' | 'students'

export function useWhoseLeave(schoolId: string | null): WhoseLeave[] {
  const user = useContext(ABACContext)?.user
  const isLead = useIsSchoolLead(schoolId)
  const built = useAcadFlag('acadStudentLeaveQueue')
  const switches = useFeatureSwitches()
  // Until the school's switches are read, the page waits on them rather than refusing.
  const students = built && (switches.status !== 'ready' || switches.isOn('acadStudentLeave'))
  const teaches = !!user && !!schoolId && rolesAtSchool(user, schoolId).includes('Teacher')
  return [...(isLead ? (['staff'] as const) : []), ...(students && (isLead || teaches) ? (['students'] as const) : [])]
}
