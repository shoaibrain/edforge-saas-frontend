/**
 * @edforge/abac
 *
 * Attribute-Based Access Control (ABAC) library for the EdForge EMIS platform.
 * Provides permission checking, role-based access, and React hooks.
 */

// Permission definitions
export { ROLE_PERMISSIONS, type Action, type Resource } from './permissions'
export { patternGrants } from './server-permissions'

// Core engine
export {
  can,
  canAccess,
  getPermissions,
  getSchoolsWithPermission,
  canAccessEntity,
  canCommunicateWith,
  type PermissionContext,
  type EntityContext,
} from './engine'

// React hooks and context
export {
  ABACContext,
  type ABACContextValue,
  usePermission,
  usePermissionCheck,
  useCanAccess,
  useResourcePermissions,
  useCanAccessEntity,
  useCanCommunicateWith,
  useSchoolsWithPermission,
  useAllPermissions,
} from './hooks'


export { useAcadFlag } from './acad-flag'
export { useCalendarFlag } from './calendar-flag'

// Concessions (lowering what a family owes): Principal at the school or TenantAdmin
export { isConcessionApprover, useIsConcessionApprover, useIsTenantAdmin } from './concession-approver'

// School-wide reads kept to TenantAdmin and the school's Principal or VicePrincipal
export { isSchoolLead, useIsSchoolLead } from './school-lead'
