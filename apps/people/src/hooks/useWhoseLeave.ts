/**
 * Whose leave the viewer may read on the Leave page, in the order the page
 * offers it: the school's leaders read the staff's and the students', a
 * teacher the students of their own classes. Whoever works here without
 * deciding staff leave reads their own. A family, and someone with no role
 * at the school, reads none.
 */
import { useContext } from 'react'
import { ABACContext, rolesAtSchool, useAcadFlag, useIsSchoolLead, usePermission } from '@edforge/abac'
import { useFeatureSwitches } from '@edforge/api-client/features'
import type { SchoolRole } from '@edforge/types'
import { WHOSE_LEAVE, type WhoseLeave } from '../lib/people'

const FAMILY: readonly SchoolRole[] = ['Parent', 'Student']

export function useWhoseLeave(schoolId: string | null): WhoseLeave[] {
  const user = useContext(ABACContext)?.user
  const isLead = useIsSchoolLead(schoolId)
  const decides = usePermission('manage', 'staff', schoolId ?? undefined)
  const built = useAcadFlag('acadStudentLeaveQueue')
  const switches = useFeatureSwitches()
  // Until the school's switches are read, the page waits on them rather than refusing.
  const students = built && (switches.status !== 'ready' || switches.isOn('acadStudentLeave'))
  const roles = user && schoolId ? rolesAtSchool(user, schoolId) : []
  const reads: Record<WhoseLeave, boolean> = {
    staff: isLead,
    students: students && (isLead || roles.includes('Teacher')),
    mine: !decides && roles.some((r) => !FAMILY.includes(r)),
  }
  return WHOSE_LEAVE.filter((w) => reads[w])
}
