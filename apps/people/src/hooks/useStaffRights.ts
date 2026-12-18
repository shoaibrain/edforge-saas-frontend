/**
 * Who may do what with a staff record, read from the ABAC matrix
 * (packages/abac/src/permissions.ts) as the owner decided on 16 Dec:
 *
 * - Add staff and Edit details: create:staff and edit:staff. A TenantAdmin
 *   and the school's Principal hold them; a VicePrincipal and everyone else
 *   hold staff:view only.
 * - Decide leave (approve, turn down, cancel) and record it for someone:
 *   manage:staff. The matrix has no leave resource; leave is staff
 *   management, so the Principal decides and a VicePrincipal does not.
 * - Confidential details (date of birth, personal phone and address,
 *   emergency contacts, leave records and reasons, credentials and trainings,
 *   sign-in security and history): the school's leads (Principal,
 *   VicePrincipal) and a TenantAdmin, and the person themselves, matched by
 *   the staff record's linked login (`staff.userId`, the signed-in user's
 *   id). Everyone else sees the directory: name, job, classrooms, work email.
 */
import { useCallback, useContext } from 'react'
import { ABACContext, useIsSchoolLead, usePermission } from '@edforge/abac'

export interface StaffRights {
  canAddStaff: boolean
  canEditStaff: boolean
  canDecideLeave: boolean
  /** Whether this viewer may see a staff member's confidential details. */
  seesConfidential: (staff: { userId?: string | null } | null | undefined) => boolean
}

export function useStaffRights(schoolId?: string | null): StaffRights {
  const school = schoolId ?? undefined
  const canAddStaff = usePermission('create', 'staff', school)
  const canEditStaff = usePermission('edit', 'staff', school)
  const canDecideLeave = usePermission('manage', 'staff', school)
  const isLead = useIsSchoolLead(schoolId)
  const me = useContext(ABACContext)?.user?.id
  const seesConfidential = useCallback(
    (staff: { userId?: string | null } | null | undefined) => isLead || (!!me && !!staff?.userId && staff.userId === me),
    [isLead, me],
  )
  return { canAddStaff, canEditStaff, canDecideLeave, seesConfidential }
}
