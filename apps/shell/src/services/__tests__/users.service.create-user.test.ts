/**
 * POST /users takes an optional Idempotency-Key (16-64 characters): a retry
 * with the same key and body gets the first answer instead of a second invite.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiPost } from '../../lib/api'
import { createUser } from '../users.service'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

describe('createUser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mock(apiPost).mockResolvedValue({ userId: 'u', globalRole: 'TenantUser' })
  })

  it('sends the Idempotency-Key it is given', async () => {
    await createUser({ email: 'e', firstName: 'f', lastName: 'l' }, { idempotencyKey: 'key-0123456789abcdef' })
    expect(apiPost).toHaveBeenCalledWith('/users', { email: 'e', firstName: 'f', lastName: 'l' }, { headers: { 'Idempotency-Key': 'key-0123456789abcdef' } })
  })

  it('sends no header without a key', async () => {
    await createUser({ email: 'e', firstName: 'f', lastName: 'l' })
    expect(mock(apiPost).mock.calls[0][2]).toBeUndefined()
  })
})
