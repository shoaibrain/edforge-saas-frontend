import { can, canAccess, getPermissions, getSchoolsWithPermission, rolesAtSchool } from './engine'
import { ROLE_PERMISSIONS } from './permissions'
import type { SchoolRole, UserIdentity } from '@edforge/types'

/**
 * Tests for the ABAC engine core functions.
 *
 * Verifies that the permission evaluation logic correctly handles:
 * - TenantAdmin bypass
 * - School-role-based permission checks
 * - Resource access checks
 * - Edge cases (no role, no school, unknown resources)
 */

// Helper to create a mock user matching UserIdentity interface
function mockUser(
  globalRole: 'TenantAdmin' | 'StandardUser',
  assignments: Record<string, SchoolRole> = {},
): UserIdentity {
  return {
    id: 'user-1',
    tenantId: 'tenant-1',
    email: 'test@school.org',
    name: 'Test User',
    globalRole,
    assignments,
  }
}

describe('ABAC Engine', () => {
  // ==========================================================================
  // can()
  // ==========================================================================

  describe('can()', () => {
    it('should allow TenantAdmin for any action/resource', () => {
      const user = mockUser('TenantAdmin')
      expect(can(user, { action: 'delete', resource: 'students' })).toBe(true)
      expect(can(user, { action: 'manage', resource: 'billing' })).toBe(true)
    })

    it('should allow Principal to view grades at their school', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Principal' })
      expect(
        can(user, { action: 'view', resource: 'grades', schoolId: 'school-1' }),
      ).toBe(true)
    })

    // M2 / M0.10 — branding permissions added in Sprint M2.
    it('should allow TenantAdmin to view + configure branding (globalRole bypass)', () => {
      const user = mockUser('TenantAdmin')
      expect(can(user, { action: 'view', resource: 'branding' })).toBe(true)
      expect(can(user, { action: 'configure', resource: 'branding' })).toBe(true)
    })

    it('should allow Principal to view + configure branding at their school', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Principal' })
      expect(
        can(user, { action: 'view', resource: 'branding', schoolId: 'school-1' }),
      ).toBe(true)
      expect(
        can(user, { action: 'configure', resource: 'branding', schoolId: 'school-1' }),
      ).toBe(true)
    })

    it('should deny non-privileged roles from branding actions', () => {
      // Teacher / Accountant / Counselor / Student / Parent / Staff / Nurse
      // none have a branding grant. Spot-check a representative subset.
      for (const role of ['Teacher', 'Accountant', 'Counselor', 'Student'] as const) {
        const user = mockUser('StandardUser', { 'school-1': role })
        expect(
          can(user, { action: 'view', resource: 'branding', schoolId: 'school-1' }),
        ).toBe(false)
        expect(
          can(user, { action: 'configure', resource: 'branding', schoolId: 'school-1' }),
        ).toBe(false)
      }
    })

    it('should deny Principal from configuring branding at a school they are NOT assigned to', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Principal' })
      expect(
        can(user, { action: 'configure', resource: 'branding', schoolId: 'school-2' }),
      ).toBe(false)
    })

    it('should deny Teacher from deleting students', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Teacher' })
      expect(
        can(user, { action: 'delete', resource: 'students', schoolId: 'school-1' }),
      ).toBe(false)
    })

    it('should allow Teacher to edit grades', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Teacher' })
      expect(
        can(user, { action: 'edit', resource: 'grades', schoolId: 'school-1' }),
      ).toBe(true)
    })

    it('should deny when user has no role at the specified school', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Teacher' })
      expect(
        can(user, { action: 'view', resource: 'grades', schoolId: 'school-2' }),
      ).toBe(false)
    })

    it('should check all assignments when no schoolId is provided', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Principal' })
      // Without schoolId, the engine checks across all school assignments
      expect(can(user, { action: 'view', resource: 'grades' })).toBe(true)
    })

    it('should deny when user has no assignments and no schoolId', () => {
      const user = mockUser('StandardUser', {})
      expect(can(user, { action: 'view', resource: 'grades' })).toBe(false)
    })

    it('should deny Student from creating grades', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Student' })
      expect(
        can(user, { action: 'create', resource: 'grades', schoolId: 'school-1' }),
      ).toBe(false)
    })

    it('should allow Parent to view parent-portal:grades', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Parent' })
      expect(
        can(user, { action: 'view', resource: 'parent-portal:grades', schoolId: 'school-1' }),
      ).toBe(true)
    })

    it('should deny for unknown resource', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Principal' })
      expect(
        can(user, { action: 'view', resource: 'nonexistent-resource' as any, schoolId: 'school-1' }),
      ).toBe(false)
    })
  })

  // ==========================================================================
  // canAccess()
  // ==========================================================================

  describe('canAccess()', () => {
    it('should return true when user can view a resource', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Teacher' })
      expect(canAccess(user, 'attendance', 'school-1')).toBe(true)
    })

    it('should return false for resource user has no access to', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Student' })
      expect(canAccess(user, 'billing', 'school-1')).toBe(false)
    })

    it('should return true for TenantAdmin without schoolId', () => {
      const user = mockUser('TenantAdmin')
      expect(canAccess(user, 'billing')).toBe(true)
    })

    it('should return false for user with no assignments', () => {
      const user = mockUser('StandardUser', {})
      expect(canAccess(user, 'grades', 'school-1')).toBe(false)
    })
  })

  // ==========================================================================
  // getPermissions()
  // ==========================================================================

  describe('getPermissions()', () => {
    it('should return all actions for TenantAdmin', () => {
      const user = mockUser('TenantAdmin')
      const perms = getPermissions(user, 'students')
      expect(perms).toEqual(
        expect.arrayContaining(['view', 'create', 'edit', 'delete', 'manage']),
      )
    })

    it('should return correct actions for Teacher on grades', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Teacher' })
      const perms = getPermissions(user, 'grades', 'school-1')
      expect(perms).toEqual(expect.arrayContaining(['view', 'edit']))
      expect(perms).not.toContain('create')
      expect(perms).not.toContain('delete')
      expect(perms).not.toContain('approve')
    })

    it('should return empty array for unknown resource', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Teacher' })
      const perms = getPermissions(user, 'nonexistent' as any, 'school-1')
      expect(perms).toEqual([])
    })

    it('should return empty array when user has no role at school', () => {
      const user = mockUser('StandardUser', {})
      const perms = getPermissions(user, 'grades', 'school-1')
      expect(perms).toEqual([])
    })
  })

  // ==========================================================================
  // ROLE_PERMISSIONS consistency
  // ==========================================================================

  describe('ROLE_PERMISSIONS consistency', () => {
    const roles: SchoolRole[] = ['Principal', 'Teacher', 'Accountant', 'Staff', 'Student', 'Parent']

    it.each(roles)('%s role should have dashboard:view', (role) => {
      const perms = ROLE_PERMISSIONS[role]
      expect(perms.dashboard).toContain('view')
    })

    it('Principal should have more resources than Teacher', () => {
      const principalCount = Object.keys(ROLE_PERMISSIONS.Principal).length
      const teacherCount = Object.keys(ROLE_PERMISSIONS.Teacher).length
      expect(principalCount).toBeGreaterThan(teacherCount)
    })

    it('Teacher should have grades:edit but not grades:delete', () => {
      expect(ROLE_PERMISSIONS.Teacher.grades).toContain('edit')
      expect(ROLE_PERMISSIONS.Teacher.grades).not.toContain('delete')
    })

    it('Accountant should have billing:manage', () => {
      expect(ROLE_PERMISSIONS.Accountant.billing).toContain('manage')
    })

    it('Student should not have staff access', () => {
      expect(ROLE_PERMISSIONS.Student.staff).toBeUndefined()
    })
  })

  // ==========================================================================
  // Multi-role users: the union of every role held at the school
  // ==========================================================================

  describe('multi-role users', () => {
    const withRoles = (primary: SchoolRole, roles: SchoolRole[]): UserIdentity => ({
      ...mockUser('StandardUser', { 'school-1': primary }),
      schoolRoles: { 'school-1': roles },
    })

    it('a Teacher who is also Accountant at the school can view billing', () => {
      const user = withRoles('Teacher', ['Teacher', 'Accountant'])
      expect(can(user, { action: 'view', resource: 'billing', schoolId: 'school-1' })).toBe(true)
      expect(getSchoolsWithPermission(user, 'view', 'billing')).toEqual(['school-1'])
      expect(getPermissions(user, 'billing', 'school-1')).toEqual(
        expect.arrayContaining(ROLE_PERMISSIONS.Accountant.billing ?? []),
      )
    })

    it('a Teacher with no finance role is still refused billing', () => {
      const user = withRoles('Teacher', ['Teacher'])
      expect(can(user, { action: 'view', resource: 'billing', schoolId: 'school-1' })).toBe(false)
    })

    it('roles held at another school do not count here', () => {
      const user: UserIdentity = {
        ...mockUser('StandardUser', { 'school-1': 'Teacher', 'school-2': 'Accountant' }),
        schoolRoles: { 'school-1': ['Teacher'], 'school-2': ['Accountant'] },
      }
      expect(can(user, { action: 'view', resource: 'billing', schoolId: 'school-1' })).toBe(false)
      expect(can(user, { action: 'view', resource: 'billing', schoolId: 'school-2' })).toBe(true)
    })

    it('without schoolRoles the primary role stands alone', () => {
      const user = mockUser('StandardUser', { 'school-1': 'Teacher' })
      expect(rolesAtSchool(user, 'school-1')).toEqual(['Teacher'])
      expect(can(user, { action: 'view', resource: 'billing', schoolId: 'school-1' })).toBe(false)
    })

    it('the primary role is always included, even if schoolRoles omits it', () => {
      const user = withRoles('Accountant', ['Teacher'])
      expect(rolesAtSchool(user, 'school-1').sort()).toEqual(['Accountant', 'Teacher'])
    })
  })

  // ==========================================================================
  // The server's resolved permissions (GET /users/me/permissions)
  // ==========================================================================

  describe('with the server set', () => {
    const teacher = mockUser('StandardUser', { 'school-1': 'Teacher' })

    it('follows a per-user allow the static matrix does not know', () => {
      const server = { permissionsBySchool: { 'school-1': ['grades:view', 'grades:edit', 'grades:create'] } }
      expect(can(teacher, { action: 'create', resource: 'grades', schoolId: 'school-1' })).toBe(false)
      expect(can(teacher, { action: 'create', resource: 'grades', schoolId: 'school-1' }, server)).toBe(true)
    })

    it('follows a per-user deny and an expired role', () => {
      const principal = mockUser('StandardUser', { 'school-1': 'Principal', 'school-2': 'Principal' })
      const server = { permissionsBySchool: { 'school-1': ['students:view', 'students:edit'] } }
      expect(can(principal, { action: 'delete', resource: 'students', schoolId: 'school-1' }, server)).toBe(false)
      expect(can(principal, { action: 'view', resource: 'students', schoolId: 'school-2' }, server)).toBe(false)
    })

    it('keeps the static matrix for pairs the server does not decide', () => {
      const server = { permissionsBySchool: { 'school-1': [] } }
      expect(can(teacher, { action: 'view', resource: 'settings', schoolId: 'school-1' }, server)).toBe(true)
      expect(can(teacher, { action: 'view', resource: 'classrooms', schoolId: 'school-1' }, server)).toBe(true)
    })

    it('uses the static matrix while the set is loading or after it failed', () => {
      for (const server of [undefined, {}, { permissionsBySchool: null }]) {
        expect(can(teacher, { action: 'view', resource: 'students', schoolId: 'school-1' }, server)).toBe(true)
        expect(can(teacher, { action: 'create', resource: 'grades', schoolId: 'school-1' }, server)).toBe(false)
      }
    })

    it('refuses the finance staff surfaces to a role the server keeps out, even with billing:view', () => {
      const staff = mockUser('StandardUser', { 'school-1': 'Staff' })
      const accountant = mockUser('StandardUser', { 'school-1': 'Accountant' })
      const server = { permissionsBySchool: { 'school-1': ['billing:view'] } }
      expect(can(staff, { action: 'view', resource: 'billing', schoolId: 'school-1' }, server)).toBe(false)
      expect(can(accountant, { action: 'view', resource: 'billing', schoolId: 'school-1' }, server)).toBe(true)
    })

    it('answers for any school when no school is given, and grants everything on full access', () => {
      const server = { permissionsBySchool: { 'school-1': [], 'school-2': ['courses:view,create'] } }
      expect(can(teacher, { action: 'create', resource: 'courses' }, server)).toBe(true)
      expect(getSchoolsWithPermission(teacher, 'create', 'courses', server)).toEqual(['school-2'])
      expect(can(teacher, { action: 'delete', resource: 'students', schoolId: 'school-1' }, { isFullAccess: true })).toBe(true)
    })
  })
})
