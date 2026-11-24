/**
 * The role a portal's academics calls act in. A person can hold a staff role and a family role at
 * the same school; without `X-Role-Context` the server answers as the most senior one, so a
 * Teacher who is also a parent would see their classes in the parent portal.
 */

import { createContext, useContext, useMemo } from 'react'
import { isCode, type ExtraConfig, type RoleContext } from '@edforge/api-client'

const PortalRoleContext = createContext<RoleContext | undefined>(undefined)

export const PortalRoleProvider = PortalRoleContext.Provider

export function roleRequest(roleContext: RoleContext): ExtraConfig {
  return { meta: { roleContext } }
}

/** The request config for an academics call made inside a portal; undefined elsewhere. */
export function usePortalRequest(): ExtraConfig | undefined {
  const role = useContext(PortalRoleContext)
  return useMemo(() => (role ? roleRequest(role) : undefined), [role])
}

/** One more try after a failure, unless the server refused the role itself. */
export function retryUnlessRoleRefused(failureCount: number, error: unknown): boolean {
  return failureCount < 1 && !isCode(error, 'ROLE_CONTEXT_NOT_HELD', 'INVALID_ROLE_CONTEXT')
}
