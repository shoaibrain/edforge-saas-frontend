import { describe, expect, it } from 'vitest'
import { mapCognitoToPartialUserIdentity, mapCognitoToUserIdentity, mapSchoolRoles } from './user-mapper'
import type { CognitoIdTokenPayload, SchoolAssignment } from './types'

describe('mapSchoolRoles', () => {
  it('uses every role the backend reports at a school, primary first', () => {
    const assignments: SchoolAssignment[] = [
      { schoolId: 's1', schoolName: 'One', role: 'Teacher', roles: ['Teacher', 'Accountant'] },
    ]
    expect(mapSchoolRoles(assignments)).toEqual({ s1: ['Teacher', 'Accountant'] })
  })

  it('falls back to the one role when the backend sends no roles[]', () => {
    const assignments: SchoolAssignment[] = [{ schoolId: 's1', schoolName: 'One', role: 'Parent' }]
    expect(mapSchoolRoles(assignments)).toEqual({ s1: ['Parent'] })
  })

  it('keeps the primary role even when roles[] omits it', () => {
    const assignments: SchoolAssignment[] = [
      { schoolId: 's1', schoolName: 'One', role: 'Accountant', roles: ['Teacher'] },
    ]
    expect(mapSchoolRoles(assignments)).toEqual({ s1: ['Accountant', 'Teacher'] })
  })
})

describe('mapCognitoToUserIdentity', () => {
  it('carries schoolRoles alongside the primary-role assignments', () => {
    const payload = {
      sub: 'u1',
      email: 'a@b.c',
      'custom:userRole': 'StandardUser',
      'custom:tenantId': 't1',
    } as unknown as CognitoIdTokenPayload
    const user = mapCognitoToUserIdentity(payload, [
      { schoolId: 's1', schoolName: 'One', role: 'Teacher', roles: ['Teacher', 'Accountant'] },
    ])
    expect(user.assignments).toEqual({ s1: 'Teacher' })
    expect(user.schoolRoles).toEqual({ s1: ['Teacher', 'Accountant'] })
  })

  it("keeps the services' stable user id apart from the Cognito sub", () => {
    const base = { email: 'a@b.c', 'custom:userRole': 'StandardUser', 'custom:tenantId': 't1' }
    const moved = mapCognitoToUserIdentity({ ...base, sub: 'sub-new-pool', 'custom:edforgeUserId': 'u-first-sub' } as unknown as CognitoIdTokenPayload, [])
    expect(moved.id).toBe('sub-new-pool')
    expect(moved.serviceUserId).toBe('u-first-sub')
    const never = mapCognitoToPartialUserIdentity({ ...base, sub: 'sub-1', 'custom:edforgeUserId': '  ' } as unknown as CognitoIdTokenPayload)
    expect(never.serviceUserId).toBe('sub-1')
  })
})
