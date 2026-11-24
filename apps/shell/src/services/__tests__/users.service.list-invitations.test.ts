/**
 * Route-shape guard for Users & Access: GET /users with exactly the params
 * the API defines (server role names, account status, opaque cursor), and
 * POST /users/:id/invitations with an empty body.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiGet, apiPost } from '../../lib/api'
import { listUsers, sendInvitation } from '../users.service'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

describe('Users & Access routes', () => {
  beforeEach(() => vi.clearAllMocks())

  it('GET /users sends every filter as a query param', async () => {
    mock(apiGet).mockResolvedValue({ items: [], hasMore: false })
    await listUsers({ limit: 100, cursor: 'opaque-cursor', search: 'asha', accountStatus: 'expired', globalRole: 'StandardUser', schoolId: 'school-hill' })
    expect(apiGet).toHaveBeenCalledWith('/users', {
      limit: 100,
      cursor: 'opaque-cursor',
      search: 'asha',
      accountStatus: 'expired',
      globalRole: 'TenantUser',
      schoolId: 'school-hill',
    })
  })

  it('GET /users with no filter sends only the page size', async () => {
    mock(apiGet).mockResolvedValue({ items: [], hasMore: false })
    await listUsers({ limit: 100 })
    expect(apiGet).toHaveBeenCalledWith('/users', { limit: 100 })
  })

  it('keeps accountStatus and schoolRoles on each row and reads TenantUser as StandardUser', async () => {
    mock(apiGet).mockResolvedValue({
      items: [{ userId: 'user-a', globalRole: 'TenantUser', accountStatus: 'invited', lastInvitedAt: '2026-11-23T06:00:00.000Z', schoolRoles: [{ schoolId: 'school-hill', roles: ['Teacher'] }] }],
      hasMore: true,
      lastEvaluatedKey: 'opaque-cursor',
      partial: true,
    })
    const result = await listUsers({ limit: 100 })
    expect(result).toMatchObject({ hasMore: true, lastEvaluatedKey: 'opaque-cursor', partial: true })
    expect(result.items[0]).toMatchObject({
      globalRole: 'StandardUser',
      accountStatus: 'invited',
      lastInvitedAt: '2026-11-23T06:00:00.000Z',
      schoolRoles: [{ schoolId: 'school-hill', roles: ['Teacher'] }],
    })
  })

  it('POST /users/:id/invitations sends an empty body', async () => {
    mock(apiPost).mockResolvedValue({ userId: 'user-a', accountStatus: 'invited', invitation: {} })
    await sendInvitation('user-a')
    expect(apiPost).toHaveBeenCalledWith('/users/user-a/invitations', {})
  })
})
