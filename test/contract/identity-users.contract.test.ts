/**
 * CORE-0.F01 — user, role, preference and security requests from the shell
 * and People services, checked against the API-B route list and the
 * shared-types schemas the identity controllers validate with.
 */
import { describe, it, beforeEach, vi } from 'vitest'
import {
  createUserSchema,
  updateUserSchema,
  assignRoleSchema,
  changeGlobalRoleSchema,
  updatePreferencesSchema,
  changePasswordSchema,
  mfaVerifySchema,
  mfaDisableSchema,
} from '@aibrains/shared-types'
import { captureRequests, sentBy, expectRouted, expectBody, type CapturedRequest } from './harness'

vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } }))
vi.mock('@edforge/auth', () => ({
  getIdToken: async () => `e30.${btoa('{"custom:tenantId":"tenant-contract"}')}.sig`,
}))

import * as users from '../../apps/shell/src/services/users.service'
import * as people from '../../apps/people/src/services/people.service'

const USER = '0b6c1a52-4d39-4f7e-9a51-7a3f2c1d0e01'
const SCHOOL = '5d2f8e11-2c4b-4b8a-8f0e-3c9a7b6d5e02'
const SESSION = 'sess-contract-1'

let captured: CapturedRequest[]
beforeEach(() => {
  captured = captureRequests()
})

describe('shell users.service', () => {
  it('getUser', async () => {
    expectRouted(await sentBy(captured, () => users.getUser(USER)), '/users/{id}')
  })

  it('listUsers', async () => {
    expectRouted(await sentBy(captured, () => users.listUsers({ schoolId: SCHOOL, search: 'syn' })), '/users')
  })

  it('createUser', async () => {
    const req = await sentBy(captured, () =>
      users.createUser({ email: 'synthetic.user@example.test', firstName: 'Synthetic', lastName: 'User' }),
    )
    expectRouted(req, '/users')
    expectBody(req, createUserSchema)
  })

  it('assignRole', async () => {
    const req = await sentBy(captured, () => users.assignRole(USER, { schoolId: SCHOOL, role: 'Teacher' }))
    expectRouted(req, '/users/{id}/roles')
    expectBody(req, assignRoleSchema)
  })

  it('updateUser', async () => {
    const req = await sentBy(captured, () => users.updateUser(USER, { firstName: 'Renamed', status: 'active' }))
    expectRouted(req, '/users/{id}')
    expectBody(req, updateUserSchema)
  })

  it.fails('changeGlobalRole promote [LC-11] sends { newRole } where the backend reads { globalRole }', async () => {
    const req = await sentBy(captured, () => users.changeGlobalRole(USER, 'TenantAdmin'))
    expectRouted(req, '/users/{id}/global-role')
    expectBody(req, changeGlobalRoleSchema)
  })

  it.fails('changeGlobalRole demote [LC-11] sends { newRole: StandardUser }: wrong key, and a value outside TenantAdmin|TenantUser', async () => {
    const req = await sentBy(captured, () => users.changeGlobalRole(USER, 'StandardUser'))
    expectRouted(req, '/users/{id}/global-role')
    expectBody(req, changeGlobalRoleSchema)
  })

  it('deleteUser', async () => {
    expectRouted(await sentBy(captured, () => users.deleteUser(USER)), '/users/{id}')
  })

  it('getPreferences', async () => {
    expectRouted(await sentBy(captured, () => users.getPreferences(USER)), '/users/{id}/preferences')
  })

  it('updatePreferences', async () => {
    const req = await sentBy(captured, () =>
      users.updatePreferences(USER, {
        theme: 'dark',
        timeFormat: '24h',
        notifications: {
          channels: { email: { enabled: true, digest: 'daily' }, push: { enabled: false }, sms: { enabled: false } },
        },
      }),
    )
    expectRouted(req, '/users/{id}/preferences')
    expectBody(req, updatePreferencesSchema)
  })

  it.fails('getAvatarUploadUrl [UNROUTED] posts to /users/{id}/avatar/upload-url, absent from API-B', async () => {
    expectRouted(await sentBy(captured, () => users.getAvatarUploadUrl(USER)), '/users/{id}/avatar/upload-url')
  })

  it.fails('removeAvatar [UNROUTED] deletes /users/{id}/avatar, absent from API-B', async () => {
    captured.length = 0
    await users.removeAvatar(USER).catch(() => undefined)
    expectRouted(captured[0], '/users/{id}/avatar')
  })

  it('getSecurityOverview', async () => {
    expectRouted(await sentBy(captured, () => users.getSecurityOverview(USER)), '/users/{id}/security')
  })

  it('changePassword', async () => {
    const req = await sentBy(captured, () =>
      users.changePassword(USER, { currentPassword: 'Old-pass-1', newPassword: 'New-Pass-12345!' }),
    )
    expectRouted(req, '/users/{id}/security/change-password')
    expectBody(req, changePasswordSchema)
  })

  it('initiateMfaSetup', async () => {
    expectRouted(await sentBy(captured, () => users.initiateMfaSetup(USER)), '/users/{id}/security/mfa/setup')
  })

  it('verifyAndEnableMfa', async () => {
    const req = await sentBy(captured, () => users.verifyAndEnableMfa(USER, { code: '123456' }))
    expectRouted(req, '/users/{id}/security/mfa/verify')
    expectBody(req, mfaVerifySchema)
  })

  it('disableMfa', async () => {
    const req = await sentBy(captured, () => users.disableMfa(USER, 'Current-pass-1'))
    expectRouted(req, '/users/{id}/security/mfa/disable')
    expectBody(req, mfaDisableSchema)
  })

  it('registerSession', async () => {
    expectRouted(await sentBy(captured, () => users.registerSession(USER)), '/users/{id}/security/sessions')
  })

  it('touchSession', async () => {
    expectRouted(
      await sentBy(captured, () => users.touchSession(USER, SESSION)),
      '/users/{id}/security/sessions/{sessionId}',
    )
  })

  it('getActiveSessions', async () => {
    expectRouted(await sentBy(captured, () => users.getActiveSessions(USER)), '/users/{id}/security/sessions')
  })

  it('revokeSession', async () => {
    expectRouted(
      await sentBy(captured, () => users.revokeSession(USER, SESSION)),
      '/users/{id}/security/sessions/{sessionId}',
    )
  })

  it('revokeAllSessions', async () => {
    expectRouted(
      await sentBy(captured, () => users.revokeAllSessions(USER, true)),
      '/users/{id}/security/sessions/revoke-all',
    )
  })

  it('getLoginHistory', async () => {
    expectRouted(
      await sentBy(captured, () => users.getLoginHistory(USER, { limit: 5 })),
      '/users/{id}/security/login-history',
    )
  })
})

describe('people people.service', () => {
  it('getUser', async () => {
    expectRouted(await sentBy(captured, () => people.getUser(USER)), '/users/{id}')
  })

  it('listUsers', async () => {
    expectRouted(await sentBy(captured, () => people.listUsers({ limit: 20 })), '/users')
  })

  it('createUser', async () => {
    const req = await sentBy(captured, () =>
      people.createUser({
        email: 'synthetic.staff@example.test',
        firstName: 'Synthetic',
        lastName: 'Staff',
        globalRole: 'TenantUser',
      }),
    )
    expectRouted(req, '/users')
    expectBody(req, createUserSchema)
  })

  it('updateUser', async () => {
    const req = await sentBy(captured, () => people.updateUser(USER, { phone: '+977 9800000000' }))
    expectRouted(req, '/users/{id}')
    expectBody(req, updateUserSchema)
  })

  it('deleteUser', async () => {
    expectRouted(await sentBy(captured, () => people.deleteUser(USER)), '/users/{id}')
  })

  it('getUserAssignments', async () => {
    expectRouted(await sentBy(captured, () => people.getUserAssignments(USER)), '/users/{id}/assignments')
  })

  it('assignRole', async () => {
    const req = await sentBy(captured, () => people.assignRole(USER, { schoolId: SCHOOL, role: 'Principal' }))
    expectRouted(req, '/users/{id}/roles')
    expectBody(req, assignRoleSchema)
  })

  it('getUserSecurity', async () => {
    expectRouted(await sentBy(captured, () => people.getUserSecurity(USER)), '/users/{id}/security')
  })

  it('getUserSessions', async () => {
    expectRouted(await sentBy(captured, () => people.getUserSessions(USER)), '/users/{id}/security/sessions')
  })

  it('revokeUserSessions', async () => {
    expectRouted(await sentBy(captured, () => people.revokeUserSessions(USER)), '/sessions/user/{userId}/revoke-all')
  })
})
