/**
 * Route-shape guard for the Users & Access person drawer: each call hits the
 * exact path, method, params and body the identity API defines.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiDelete, apiGet, apiPatch, apiPost } from '../../lib/api'
import {
  assignRole,
  changeSchoolRole,
  endSchoolRole,
  getUser,
  getUserRoles,
  getUserTimeline,
  listInvitations,
  listUserSessions,
  revokeUserSessions,
  updateUser,
} from '../users.service'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const quiet = { meta: { gracefulDegradation: true } }

describe('person drawer routes', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mock(apiGet).mockResolvedValue({})
    mock(apiPost).mockResolvedValue({})
    mock(apiPatch).mockResolvedValue({ userId: 'user-a', globalRole: 'TenantUser' })
    mock(apiDelete).mockResolvedValue(undefined)
  })

  it('GET /users/:id reads TenantUser as StandardUser', async () => {
    mock(apiGet).mockResolvedValue({ userId: 'user-a', globalRole: 'TenantUser', accountStatus: 'active' })
    await expect(getUser('user-a')).resolves.toMatchObject({ globalRole: 'StandardUser', accountStatus: 'active' })
    expect(apiGet).toHaveBeenCalledWith('/users/user-a')
  })

  it('GET /users/:id/roles', async () => {
    await getUserRoles('user-a')
    expect(apiGet).toHaveBeenCalledWith('/users/user-a/roles')
  })

  it('POST /users/:id/roles with the school and role, passing the caller config through', async () => {
    await assignRole('user-a', { schoolId: 'school-hill', role: 'Teacher' }, quiet)
    expect(apiPost).toHaveBeenCalledWith('/users/user-a/roles', { schoolId: 'school-hill', role: 'Teacher' }, quiet)
  })

  it('POST /users/:id/roles/:schoolId/change with only newRole', async () => {
    await changeSchoolRole('user-a', 'school-hill', 'Accountant', quiet)
    expect(apiPost).toHaveBeenCalledWith('/users/user-a/roles/school-hill/change', { newRole: 'Accountant' }, quiet)
  })

  it('DELETE /users/:id/roles/:schoolId carries the reason as the body', async () => {
    await endSchoolRole('user-a', 'school-hill', 'Left the school', quiet)
    expect(apiDelete).toHaveBeenCalledWith('/users/user-a/roles/school-hill', { meta: { gracefulDegradation: true }, data: { reason: 'Left the school' } })
  })

  it('GET /users/:id/invitations', async () => {
    await listInvitations('user-a')
    expect(apiGet).toHaveBeenCalledWith('/users/user-a/invitations')
  })

  it('GET /users/:id/timeline sends limit, and the cursor only when paging', async () => {
    await getUserTimeline('user-a', { limit: 20 })
    expect(apiGet).toHaveBeenLastCalledWith('/users/user-a/timeline', { limit: 20 })
    await getUserTimeline('user-a', { limit: 20, cursor: 'opaque-cursor' })
    expect(apiGet).toHaveBeenLastCalledWith('/users/user-a/timeline', { limit: 20, cursor: 'opaque-cursor' })
  })

  it('GET /sessions/user/:userId', async () => {
    await listUserSessions('user-a')
    expect(apiGet).toHaveBeenCalledWith('/sessions/user/user-a')
  })

  it('POST /sessions/user/:userId/revoke-all with an empty body', async () => {
    mock(apiPost).mockResolvedValue({ revokedCount: 2 })
    await expect(revokeUserSessions('user-a')).resolves.toEqual({ revokedCount: 2 })
    expect(apiPost).toHaveBeenCalledWith('/sessions/user/user-a/revoke-all', {})
  })

  it('PATCH /users/:id with only the status to disable', async () => {
    await updateUser('user-a', { status: 'inactive' })
    expect(apiPatch).toHaveBeenCalledWith('/users/user-a', { status: 'inactive' })
  })
})
