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
  rolesAtSchool,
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
export { useFinanceFlag } from './finance-flag'
export { isListedSchool } from './listed-school'
export { isSampleCapture } from './sample-capture'

// Concessions (lowering what a family owes): Principal at the school or TenantAdmin
export { isConcessionApprover, useIsConcessionApprover, useIsTenantAdmin } from './concession-approver'

// School-wide reads kept to TenantAdmin and the school's Principal or VicePrincipal
export { isSchoolLead, useIsSchoolLead } from './school-lead'

// The phone's accountant persona, for a remote laying out a screen the way the shell's dock does
export { isSchoolAccountant, useIsSchoolAccountant } from './school-accountant'

// Rights by Ed-Fi kind for the dock and the sheets (DK-16), and the money rule (R-9)
export * from './rights'
