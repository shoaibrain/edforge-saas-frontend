/**
 * Secure Navigation Items Hook
 *
 * Filters navigation items based on ABAC permissions, tenant roles,
 * and school context requirements.
 */

import { useCallback, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useAuthStore } from '../stores/auth.store'
import { useAppStore } from '../stores/app.store'
import { useAcadFlag, usePermissionCheck } from '@edforge/abac'
import type { NavItem, NavItemGroup } from '../config/sidebar-modules'
import { schoolsWithRole } from '../lib/school-roles'
import { tenantService } from '../services/tenant.service'
import { schoolConfigurationKey } from '@edforge/api-client/school-reads'
import { useFeatureSwitches } from '@edforge/api-client/features'

function useNavItemVisible(): (item: NavItem) => boolean {
  const user = useAuthStore((s) => s.user)
  const activeSchoolId = useAppStore((s) => s.activeSchoolId)
  const checkPermission = usePermissionCheck()
  // The shell loads the active school's configuration (shell-context); read the same cache entry.
  const schoolConfig = useQuery({
    queryKey: schoolConfigurationKey(activeSchoolId),
    queryFn: () => tenantService.getSchoolConfiguration(activeSchoolId!),
    enabled: false,
  }).data as { features?: Record<string, boolean | undefined> } | undefined

  const transportRulesOn = useAcadFlag('acadTransportRules')
  const residentialOn = useAcadFlag('acadResidential')
  const busPagesOn = useAcadFlag('acadBusPages')
  const { isOn } = useFeatureSwitches()

  return useCallback(
    (item: NavItem) => {
      if (!user) return false

      // Check ABAC permission
      if (item.permission && !checkPermission({ ...item.permission, schoolId: activeSchoolId ?? undefined })) {
        return false
      }

      // Check tenant role visibility
      if (item.tenantRoles && item.tenantRoles.length > 0 && !item.tenantRoles.includes(user.globalRole)) {
        const heldAtASchool = item.schoolRoles?.some((role) => schoolsWithRole(user, role).length > 0) ?? false
        if (!heldAtASchool) return false
      }

      if (item.visibleTo && !item.visibleTo(user, activeSchoolId)) return false
      if (item.requiresSchoolFeature && schoolConfig?.features?.[item.requiresSchoolFeature] !== true) return false

      if (item.requiresAcadFlag === 'acadTransportRules' && !transportRulesOn) return false
      if (item.requiresAcadFlag === 'acadResidential' && !residentialOn) return false
      if (item.requiresAcadFlag === 'acadBusPages' && !busPagesOn) return false

      if (item.requiresAnySwitch && !item.requiresAnySwitch.some(isOn)) return false

      // Check school context requirement
      return !(item.requiresActiveSchool && !activeSchoolId)
    },
    [user, activeSchoolId, checkPermission, schoolConfig, transportRulesOn, residentialOn, busPagesOn, isOn]
  )
}

/**
 * Hook to filter navigation items based on user permissions.
 * Returns only items the current user is allowed to see.
 */
export function useSecureNavItems(items: NavItem[]): NavItem[] {
  const visible = useNavItemVisible()
  return useMemo(() => items.filter(visible), [items, visible])
}

/**
 * Hook to filter an entire group structure, removing empty groups
 */
export function useSecureNavGroups(groups: NavItemGroup[]): NavItemGroup[] {
  const visible = useNavItemVisible()
  return useMemo(
    () =>
      groups
        .map((group) => ({ ...group, items: group.items.filter(visible) }))
        .filter((group) => group.items.length > 0),
    [groups, visible]
  )
}
