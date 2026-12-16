/**
 * ABAC React Hooks
 *
 * React hooks for permission checking in EdForge components.
 * These hooks require an ABAC context to be provided by the Shell application.
 */

import { createContext, useCallback, useContext, useMemo } from 'react'
import type { UserIdentity } from '@edforge/types'
import {
  can,
  canAccess,
  getPermissions,
  getSchoolsWithPermission,
  canAccessEntity,
  canCommunicateWith,
  type EntityContext,
  type PermissionContext,
} from './engine'
import type { Action, Resource } from './permissions'
import type { ServerPermissions } from './server-permissions'

// ============================================================================
// ABAC CONTEXT
// ============================================================================

export interface ABACContextValue extends ServerPermissions {
  user: UserIdentity | null
  activeSchoolId: string | null
  /** The server's verdict that the tenant is tagged internal; null or absent until read, and after a failed read. */
  isInternalTenant?: boolean | null
}

export const ABACContext = createContext<ABACContextValue | null>(null)

function useABACContext(): ABACContextValue {
  const context = useContext(ABACContext)
  if (!context) {
    throw new Error('useABACContext must be used within an ABACProvider')
  }
  return context
}

// ============================================================================
// PERMISSION HOOKS
// ============================================================================

/**
 * Hook to check if current user has permission for an action on a resource.
 * Uses the active school context from ABAC provider.
 */
export function usePermission(
  action: Action,
  resource: Resource,
  schoolIdOverride?: string
): boolean {
  const abac = useABACContext()
  const schoolId = schoolIdOverride ?? abac.activeSchoolId ?? undefined

  return useMemo(
    () => can(abac.user, { action, resource, schoolId }, abac),
    [abac, action, resource, schoolId]
  )
}

/**
 * `can` bound to the signed-in user and the server's permissions, for
 * components that check several pairs or check after an early return.
 */
export function usePermissionCheck(): (context: PermissionContext) => boolean {
  const abac = useABACContext()
  return useCallback((context: PermissionContext) => can(abac.user, context, abac), [abac])
}

/**
 * Hook to check if current user can access a resource (view action)
 */
export function useCanAccess(
  resource: Resource,
  schoolIdOverride?: string
): boolean {
  return usePermission('view', resource, schoolIdOverride)
}

/**
 * Hook that returns all permissions for a resource
 */
export function useResourcePermissions(
  resource: Resource,
  schoolIdOverride?: string
): Record<Action, boolean> {
  const abac = useABACContext()
  const schoolId = schoolIdOverride ?? abac.activeSchoolId ?? undefined

  return useMemo(() => {
    const actions: Action[] = [
      'view',
      'create',
      'edit',
      'delete',
      'manage',
      'approve',
      'send',
      'export',
    ]

    return actions.reduce(
      (acc, action) => {
        acc[action] = can(abac.user, { action, resource, schoolId }, abac)
        return acc
      },
      {} as Record<Action, boolean>
    )
  }, [abac, resource, schoolId])
}

/**
 * Hook for object-level permission check
 */
export function useCanAccessEntity(
  action: Action,
  entity: EntityContext | null
): boolean {
  const abac = useABACContext()

  return useMemo(() => {
    if (!entity) return false
    return canAccessEntity(abac.user, action, entity, abac)
  }, [abac, action, entity])
}

/**
 * Hook to check communication permissions
 */
export function useCanCommunicateWith(
  audience: 'all' | 'parents' | 'teachers' | 'students' | 'staff'
): boolean {
  const { user, activeSchoolId } = useABACContext()

  return useMemo(
    () => canCommunicateWith(user, audience, activeSchoolId ?? undefined),
    [user, audience, activeSchoolId]
  )
}

/**
 * Hook to get schools where user has permission
 */
export function useSchoolsWithPermission(
  action: Action,
  resource: Resource
): string[] {
  const abac = useABACContext()

  return useMemo(
    () => getSchoolsWithPermission(abac.user, action, resource, abac),
    [abac, action, resource]
  )
}

/**
 * Hook to get all permissions the user has for a resource
 */
export function useAllPermissions(
  resource: Resource,
  schoolIdOverride?: string
): Action[] {
  const abac = useABACContext()
  const schoolId = schoolIdOverride ?? abac.activeSchoolId ?? undefined

  return useMemo(
    () => getPermissions(abac.user, resource, schoolId, abac),
    [abac, resource, schoolId]
  )
}

// ============================================================================
// IMPERATIVE ACCESS (for non-React contexts)
// ============================================================================

/**
 * Re-export imperative functions for use outside React
 */
export { can, canAccess, getPermissions, getSchoolsWithPermission, canAccessEntity, canCommunicateWith }

