import { useMemo } from 'react'
import { usePermissionCheck, type PermissionContext } from '@edforge/abac'

export interface SchedulingAccess {
  canViewCalendar: boolean
  canEditCalendar: boolean
  canViewScheduling: boolean
  canCreateBell: boolean
  canEditBell: boolean
  canDeleteBell: boolean
  /** May read the whole-school timetable (`scope=school`). */
  isLeader: boolean
}

const NONE: SchedulingAccess = {
  canViewCalendar: false,
  canEditCalendar: false,
  canViewScheduling: false,
  canCreateBell: false,
  canEditBell: false,
  canDeleteBell: false,
  isLeader: false,
}

export function schedulingAccessFrom(
  check: (context: PermissionContext) => boolean,
  schoolId: string | null | undefined,
): SchedulingAccess {
  if (!schoolId) return NONE
  const has = (action: PermissionContext['action'], resource: PermissionContext['resource']) =>
    check({ action, resource, schoolId })
  const canEditBell = has('edit', 'scheduling')
  return {
    canViewCalendar: has('view', 'calendar'),
    canEditCalendar: has('edit', 'calendar'),
    canViewScheduling: has('view', 'scheduling'),
    canCreateBell: has('create', 'scheduling'),
    canEditBell,
    canDeleteBell: has('delete', 'scheduling'),
    // The server grants scope=school by data scope, not by a permission; scheduling:edit
    // is held by exactly the Principal, VicePrincipal and TenantAdmin defaults.
    isLeader: canEditBell,
  }
}

export function useSchedulingAccess(schoolId: string | null | undefined): SchedulingAccess {
  const check = usePermissionCheck()
  return useMemo(() => schedulingAccessFrom(check, schoolId), [check, schoolId])
}
