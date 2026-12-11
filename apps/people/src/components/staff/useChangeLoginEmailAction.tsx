import { useContext, useState } from 'react'
import { ABACContext, useIsTenantAdmin } from '@edforge/abac'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useUserRoles } from '../../hooks'
import { canChangeLoginEmail } from '../../lib/staff-lifecycle'
import { ChangeLoginEmailDialog, type DialogStaff } from './ChangeLoginEmailDialog'

/**
 * Change login email for one staff member: whether to offer it, and the
 * dialog. The target's admin role comes from their roles read (hidden while
 * it loads; offered if it fails, the server decides).
 */
export function useChangeLoginEmailAction(staff: (DialogStaff & Pick<StaffResponseDto, 'accessStatus' | 'employmentStatus' | 'archivedAt'>) | undefined) {
  const viewerIsTenantAdmin = useIsTenantAdmin()
  const viewerId = useContext(ABACContext)?.user?.id
  const [open, setOpen] = useState(false)
  const candidate = !!staff && viewerIsTenantAdmin && staff.accessStatus === 'invited' && !!staff.userId
  const roles = useUserRoles(staff?.userId, candidate)
  const targetIsTenantAdmin = roles.isSuccess
    ? (roles.data as { globalRole?: string } | undefined)?.globalRole === 'TenantAdmin'
    : roles.isError
      ? false
      : undefined
  const eligible = !!staff && canChangeLoginEmail({ viewerIsTenantAdmin, viewerId, staff, targetIsTenantAdmin })
  return {
    eligible,
    open: eligible ? () => setOpen(true) : undefined,
    dialog: open && staff ? <ChangeLoginEmailDialog staff={staff} onClose={() => setOpen(false)} /> : null,
  }
}
