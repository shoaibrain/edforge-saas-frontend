import { useCallback, useContext, useSyncExternalStore } from 'react'
import { ABACContext, useIsTenantAdmin } from '@edforge/abac'
import type { StaffResponseDto } from '@aibrains/shared-types'
import { useUserRoles } from '../../hooks'
import { canChangeLoginEmail } from '../../lib/staff-lifecycle'
import { ChangeLoginEmailDialog, type DialogStaff } from './ChangeLoginEmailDialog'
import { loginEmailDrafts } from './changeLoginEmailDraft'

/**
 * Change login email for one staff member: whether to offer it, and the
 * dialog. The target's admin role comes from their roles read (hidden while
 * it loads; offered if it fails, the server decides). Whether it is open
 * lives in `loginEmailDrafts`, so it stays open when the page swaps between
 * its phone and wide layouts.
 */
export function useChangeLoginEmailAction(staff: (DialogStaff & Pick<StaffResponseDto, 'accessStatus' | 'employmentStatus' | 'archivedAt'>) | undefined) {
  const viewerIsTenantAdmin = useIsTenantAdmin()
  const viewerId = useContext(ABACContext)?.user?.id
  const staffId = staff?.staffId ?? ''
  const open = useSyncExternalStore(loginEmailDrafts.subscribe, () => !!staffId && loginEmailDrafts.isOpen(staffId))
  const close = useCallback(() => loginEmailDrafts.close(staffId), [staffId])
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
    open: eligible ? () => loginEmailDrafts.open(staffId) : undefined,
    dialog: open && staff ? <ChangeLoginEmailDialog staff={staff} onClose={close} /> : null,
  }
}
