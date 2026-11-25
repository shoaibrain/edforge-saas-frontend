/**
 * ABAC Engine
 *
 * Core permission checking functions for the EdForge EMIS platform.
 */

import type { SchoolRole, UserIdentity } from '@edforge/types'
import { ROLE_PERMISSIONS, type Action, type Resource } from './permissions'
import { serverDecides, type ServerPermissions } from './server-permissions'

// ============================================================================
// PERMISSION CONTEXT
// ============================================================================

export interface PermissionContext {
  action: Action
  resource: Resource
  schoolId?: string
}

// ============================================================================
// ROLES AT A SCHOOL
// ============================================================================

/**
 * Every role the user holds at a school. Permissions are the union over them,
 * as the backend computes them; without `schoolRoles` the primary role stands alone.
 */
export function rolesAtSchool(user: UserIdentity, schoolId: string): SchoolRole[] {
  const primary = user.assignments[schoolId]
  const all = user.schoolRoles?.[schoolId] ?? []
  if (!primary && all.length === 0) return []
  return Array.from(new Set([...(primary ? [primary] : []), ...all]))
}

function rolesGrant(roles: SchoolRole[], resource: Resource, action: Action): boolean {
  return roles.some((role) => (ROLE_PERMISSIONS[role]?.[resource] ?? []).includes(action))
}

/** The server's set decides the pairs it enforces; ROLE_PERMISSIONS decides the rest, and everything until the set has loaded. */
function grantsAt(user: UserIdentity, schoolId: string, resource: Resource, action: Action, server?: ServerPermissions): boolean {
  const roles = rolesAtSchool(user, schoolId)
  const granted = server?.permissionsBySchool
  const decided = granted ? serverDecides(resource, action, roles, granted[schoolId] ?? []) : undefined
  return decided ?? rolesGrant(roles, resource, action)
}

function allSchoolIds(user: UserIdentity, server?: ServerPermissions): string[] {
  return Array.from(
    new Set([
      ...Object.keys(user.assignments),
      ...Object.keys(user.schoolRoles ?? {}),
      ...Object.keys(server?.permissionsBySchool ?? {}),
    ]),
  )
}

// ============================================================================
// CORE PERMISSION CHECK
// ============================================================================

/**
 * Core permission check function.
 * Returns true if the user can perform the action on the resource.
 */
export function can(
  user: UserIdentity | null,
  context: PermissionContext,
  server?: ServerPermissions
): boolean {
  if (!user) return false

  const { action, resource, schoolId } = context

  // TenantAdmin has full access to everything
  if (user.globalRole === 'TenantAdmin' || server?.isFullAccess) {
    return true
  }

  // No school context - can only check if user has ANY school with permission
  if (!schoolId) {
    return allSchoolIds(user, server).some((id) => grantsAt(user, id, resource, action, server))
  }

  return grantsAt(user, schoolId, resource, action, server)
}

/**
 * Check if user can access a resource (any action)
 */
export function canAccess(
  user: UserIdentity | null,
  resource: Resource,
  schoolId?: string,
  server?: ServerPermissions
): boolean {
  return can(user, { action: 'view', resource, schoolId }, server)
}

const ALL_ACTIONS: Action[] = ['view', 'create', 'edit', 'delete', 'manage', 'approve', 'send', 'export', 'configure']

/**
 * Get all permissions a user has for a specific resource
 */
export function getPermissions(
  user: UserIdentity | null,
  resource: Resource,
  schoolId?: string,
  server?: ServerPermissions
): Action[] {
  if (!user) return []

  if (user.globalRole === 'TenantAdmin') {
    // TenantAdmin has all actions
    return ['view', 'create', 'edit', 'delete', 'manage', 'approve', 'send', 'export']
  }

  return ALL_ACTIONS.filter((action) => can(user, { action, resource, schoolId }, server))
}

/**
 * Get all schools where user has a specific permission
 */
export function getSchoolsWithPermission(
  user: UserIdentity | null,
  action: Action,
  resource: Resource,
  server?: ServerPermissions
): string[] {
  if (!user) return []

  if (user.globalRole === 'TenantAdmin') {
    // Return all assigned schools for TenantAdmin
    return Object.keys(user.assignments)
  }

  return allSchoolIds(user, server).filter((id) => grantsAt(user, id, resource, action, server))
}

// ============================================================================
// OBJECT-LEVEL PERMISSION CHECKS
// ============================================================================

/**
 * Entity metadata for object-level permission checks
 */
export interface EntityContext {
  entityId: string
  entityType: 'student' | 'teacher' | 'staff' | 'parent' | 'classroom' | 'class'
  ownerSchoolId: string
  /** For students/classes assigned to specific teachers */
  assignedTeacherId?: string
  /** For students with specific guardian relationships */
  guardianIds?: string[]
}

/**
 * Check if user can access a specific entity.
 * This enables row-level security by verifying:
 * 1. User has general resource permission
 * 2. User belongs to the entity's school
 * 3. For teachers: entity is in their assigned classes (optional)
 */
export function canAccessEntity(
  user: UserIdentity | null,
  action: Action,
  entity: EntityContext,
  server?: ServerPermissions
): boolean {
  if (!user) return false

  // TenantAdmin has full access
  if (user.globalRole === 'TenantAdmin') return true

  // Map entity type to resource
  const resourceMap: Record<EntityContext['entityType'], Resource> = {
    student: 'students',
    teacher: 'teachers',
    staff: 'staff',
    parent: 'parents',
    classroom: 'classrooms',
    class: 'classes',
  }

  const resource = resourceMap[entity.entityType]

  // Check basic permission for the resource in entity's school
  if (!can(user, { action, resource, schoolId: entity.ownerSchoolId }, server)) {
    return false
  }

  // Get user's role in the entity's school
  const userRole = user.assignments[entity.ownerSchoolId]
  if (!userRole) return false

  // Teachers have restricted access to only their assigned students/classes
  if (userRole === 'Teacher' && entity.assignedTeacherId) {
    // For view action, teachers can see all students in their school
    if (action === 'view') return true
    // For edit actions, they need to be assigned
    return entity.assignedTeacherId === user.id
  }

  return true
}

/**
 * Check if user can send communications to specific audiences
 */
export function canCommunicateWith(
  user: UserIdentity | null,
  audience: 'all' | 'parents' | 'teachers' | 'students' | 'staff',
  schoolId?: string
): boolean {
  if (!user) return false
  if (user.globalRole === 'TenantAdmin') return true

  const targetSchoolId = schoolId
  if (!targetSchoolId) return false

  const role = user.assignments[targetSchoolId]
  if (!role) return false

  // Only Principal can send to all
  if (audience === 'all') {
    return role === 'Principal'
  }

  // Principal can communicate with all groups
  if (role === 'Principal') return true

  // Teachers and Accountants can communicate with parents
  if (audience === 'parents') {
    return role === 'Teacher' || role === 'Accountant'
  }

  // Teachers can communicate with students
  if (role === 'Teacher' && audience === 'students') return true

  return false
}

