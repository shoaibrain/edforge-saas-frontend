/**
 * users.service — preferences route shape. GET and PATCH /users/:id/preferences,
 * with `language` in the body as edforge#1540 accepts it.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/api', () => ({
  apiGet: vi.fn(),
  apiPost: vi.fn(),
  apiPut: vi.fn(),
  apiPatch: vi.fn(),
  apiDelete: vi.fn(),
}))

import { apiGet, apiPatch } from '../../lib/api'
import { getPreferences, updatePreferences } from '../users.service'

const asMock = (fn: unknown) => fn as ReturnType<typeof vi.fn>
const RAW = { tenantId: 't', userId: 'user-sita', createdAt: '2026-01-01', updatedAt: '2026-01-01' }

describe('users.service — preferences route shape', () => {
  beforeEach(() => vi.clearAllMocks())

  it('reads GET /users/:id/preferences', async () => {
    asMock(apiGet).mockResolvedValue({ ...RAW, language: 'ne' })
    const prefs = await getPreferences('user-sita')
    expect(apiGet).toHaveBeenCalledWith('/users/user-sita/preferences')
    expect(prefs.language).toBe('ne')
  })

  it('writes PATCH /users/:id/preferences with language in the body', async () => {
    asMock(apiPatch).mockResolvedValue({ ...RAW, language: 'ne' })
    await updatePreferences('user-sita', { language: 'ne' })
    expect(apiPatch).toHaveBeenCalledWith('/users/user-sita/preferences', { language: 'ne' })
  })

  it('sends date order, clock and the start school as given', async () => {
    asMock(apiPatch).mockResolvedValue(RAW)
    await updatePreferences('user-sita', { dateFormat: 'DD/MM/YYYY', timeFormat: '24h', defaultSchoolId: 'school-sm' })
    expect(apiPatch).toHaveBeenCalledWith('/users/user-sita/preferences', { dateFormat: 'DD/MM/YYYY', timeFormat: '24h', defaultSchoolId: 'school-sm' })
  })
})
