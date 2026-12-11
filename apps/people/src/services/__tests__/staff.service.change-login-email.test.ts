/**
 * PATCH /staff/:staffId/account changes an unused login's email. The body is
 * strict ({ action, email, reason }) and the Idempotency-Key header is
 * required: a retry gets the first answer instead of a second change.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../../lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiPatch, apiPost } from '../../lib/api'
import { changeLoginEmail } from '../staff.service'

const mock = (fn: unknown) => fn as ReturnType<typeof vi.fn>

describe('staff.service changeLoginEmail', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mock(apiPatch).mockResolvedValue({ userId: 'new-sub', previousUserId: 'old-sub' })
  })

  it('PATCHes the account route with the exact body and the Idempotency-Key header', async () => {
    const dto = { action: 'change_email' as const, email: 'asha@school.example', reason: 'Placeholder from the import' }
    const result = await changeLoginEmail('staff-1', dto, { idempotencyKey: '3f0c8a52-6a3e-4b8e-9d6f-1c2b3a4d5e6f' })
    expect(apiPatch).toHaveBeenCalledTimes(1)
    expect(apiPatch).toHaveBeenCalledWith(
      '/staff/staff-1/account',
      { action: 'change_email', email: 'asha@school.example', reason: 'Placeholder from the import' },
      { headers: { 'Idempotency-Key': '3f0c8a52-6a3e-4b8e-9d6f-1c2b3a4d5e6f' } },
    )
    expect(apiPost).not.toHaveBeenCalled()
    expect(result).toEqual({ userId: 'new-sub', previousUserId: 'old-sub' })
  })
})
