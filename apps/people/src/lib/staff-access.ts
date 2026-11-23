import type { StaffAccessStatus, StaffResponseDto } from '@aibrains/shared-types'

export type StaffAccess = StaffAccessStatus | 'unknown'

export const ACCESS_LABEL_KEY: Record<StaffAccess, string> = {
  active: 'systemAccess.active',
  invited: 'systemAccess.invited',
  disabled: 'systemAccess.disabled',
  none: 'systemAccess.noAccess',
  unknown: 'systemAccess.unknown',
}

export function staffAccessOf(staff: Pick<StaffResponseDto, 'accessStatus' | 'employmentStatus'>): StaffAccess {
  if (staff.employmentStatus === 'terminated') return 'disabled'
  return staff.accessStatus ?? 'unknown'
}
