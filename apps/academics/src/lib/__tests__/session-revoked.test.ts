import { describe, it, expect, vi } from 'vitest'

const onSessionRevoked = vi.fn()
vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: async () => null,
  onSessionRevoked: () => onSessionRevoked(),
}))

import { api } from '../api'

describe('API client and a revoked session', () => {
  it('signs the user out on 401 "Session has been revoked"', async () => {
    const error = Object.assign(new Error('Request failed with status code 401'), {
      isAxiosError: true,
      response: { status: 401, data: { statusCode: 401, message: 'Session has been revoked' } },
    })
    await expect(api.get('/x', { adapter: async () => Promise.reject(error) })).rejects.toBe(error)
    expect(onSessionRevoked).toHaveBeenCalledTimes(1)
  })
})
