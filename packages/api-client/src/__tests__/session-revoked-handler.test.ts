import { describe, it, expect, vi } from 'vitest'
import axios from 'axios'

const onSessionRevoked = vi.fn()
vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: async () => null,
  onSessionRevoked: () => onSessionRevoked(),
}))

import { installSessionRevokedHandler } from '../index'

describe('installSessionRevokedHandler', () => {
  it('signs out once per revoked response, and installing twice adds one handler', async () => {
    const instance = axios.create()
    installSessionRevokedHandler(instance)
    installSessionRevokedHandler(instance)
    const error = Object.assign(new Error('401'), { response: { status: 401, data: { message: 'Session has been revoked' } } })
    await expect(instance.get('/x', { adapter: async () => Promise.reject(error) })).rejects.toBe(error)
    expect(onSessionRevoked).toHaveBeenCalledTimes(1)
  })
})
