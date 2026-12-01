/**
 * The server's resolved permissions (GET /users/me/permissions) and the
 * frontend pairs they decide. A pair is listed only when the backend enforces
 * that exact permission (`@RequirePermission`) and its permission registry
 * defines it, so the resolved set says what the server will do. Every other
 * pair stays on ROLE_PERMISSIONS.
 *
 * Exception: the exam pairs (`exams`, `exam-scores`, `result-cards`) are
 * enforced by `@RequirePermission` but no default role holds them until the
 * backend's B1 grants land, so school roles are refused today and the UI must
 * say so instead of offering controls that 403 (wave-4 plan §6).
 */

import type { SchoolRole } from '@edforge/types'
import type { Action, Resource } from './permissions'

export interface ServerPermissions {
  isFullAccess?: boolean
  /** Granted `resource:action` patterns per school; null while the read is loading or after it failed. */
  permissionsBySchool?: Record<string, string[]> | null
}

export interface ServerRule {
  /** Frontend action → the server permission that decides it. */
  actions: Partial<Record<Action, string>>
  /** A role the server also requires at the school, on top of the permission. */
  roles?: readonly SchoolRole[]
}

const pairs = (resource: string, actions: Action[]): Partial<Record<Action, string>> =>
  Object.fromEntries(actions.map((action) => [action, `${resource}:${action}`]))

/** Finance's FinanceStaffGuard: Parent, Student and Staff hold billing:view for the portal but are refused the staff surfaces. */
const FINANCE_STAFF_ROLES: readonly SchoolRole[] = ['Principal', 'VicePrincipal', 'Accountant']

export const SERVER_RULES: Partial<Record<Resource, ServerRule>> = {
  students: { actions: pairs('students', ['view', 'create', 'edit', 'delete']) },
  scheduling: { actions: pairs('scheduling', ['view', 'create', 'edit', 'delete']) },
  calendar: { actions: pairs('calendar', ['view', 'edit']) },
  classwork: { actions: pairs('classwork', ['view']) },
  attendance: { actions: pairs('attendance', ['view', 'create', 'edit', 'export']) },
  courses: { actions: pairs('courses', ['view', 'create', 'edit', 'delete']) },
  grades: { actions: pairs('grades', ['view', 'create', 'edit', 'delete']) },
  enrollment: { actions: pairs('enrollment', ['view', 'create', 'edit']) },
  gradelevels: { actions: pairs('gradelevels', ['edit']) },
  branding: { actions: pairs('branding', ['configure']) },
  billing: { actions: pairs('billing', ['view', 'create', 'edit', 'delete', 'manage']), roles: FINANCE_STAFF_ROLES },
  exams: { actions: { view: 'exams:view', create: 'exams:create', edit: 'exams:update', manage: 'exams:update', delete: 'exams:delete' } },
  // Until B1 adds exam-scores:enter, any exams:update holder may write any paper.
  'exam-scores': { actions: { edit: 'exams:update' } },
  'result-cards': { actions: { view: 'result-cards:view', edit: 'result-cards:update', approve: 'result-cards:publish' } },
}

/** The server's matcher: `resource:action`, `resource:a,b`, `resource:*` and `*:*`. */
export function patternGrants(pattern: string, permission: string): boolean {
  if (pattern === '*:*') return true
  const colon = pattern.indexOf(':')
  const wanted = permission.indexOf(':')
  if (colon === -1 || wanted === -1) return false
  const grantedResource = pattern.slice(0, colon)
  const grantedActions = pattern.slice(colon + 1)
  if (grantedResource !== '*' && grantedResource !== permission.slice(0, wanted)) return false
  return grantedActions === '*' || grantedActions.split(',').includes(permission.slice(wanted + 1))
}

/** Whether the server lets someone holding `roles` and `granted` at a school do this; undefined when the server does not decide the pair. */
export function serverDecides(
  resource: Resource,
  action: Action,
  roles: readonly SchoolRole[],
  granted: readonly string[],
): boolean | undefined {
  const rule = SERVER_RULES[resource]
  const permission = rule?.actions[action]
  if (!rule || !permission) return undefined
  if (rule.roles && !roles.some((role) => rule.roles?.includes(role))) return false
  return granted.some((pattern) => patternGrants(pattern, permission))
}
