import type { StaffAccessStatus, StaffResponseDto } from '@aibrains/shared-types'
import { ENDED_EMPLOYMENT } from './staff-lifecycle'

export type StaffAccess = StaffAccessStatus | 'unknown'

export const ACCESS_LABEL_KEY: Record<StaffAccess, string> = {
  active: 'systemAccess.active',
  invited: 'systemAccess.invited',
  disabled: 'systemAccess.disabled',
  none: 'systemAccess.noAccess',
  unknown: 'systemAccess.unknown',
}

/** Ended employment (terminated, resigned, retired) reads as disabled, whatever the row still says. */
export function staffAccessOf(staff: Pick<StaffResponseDto, 'accessStatus' | 'employmentStatus'>): StaffAccess {
  if (ENDED_EMPLOYMENT.has(staff.employmentStatus)) return 'disabled'
  return staff.accessStatus ?? 'unknown'
}
