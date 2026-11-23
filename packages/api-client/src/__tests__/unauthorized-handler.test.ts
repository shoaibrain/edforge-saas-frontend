import { describe, it, expect, vi, beforeEach } from 'vitest'
import axios, { type AxiosRequestConfig } from 'axios'

const onUnauthorized = vi.fn()
vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: async () => null,
  onUnauthorized: (err: unknown) => onUnauthorized(err),
}))

import { installUnauthorizedHandler, type ExtraConfig } from '../index'

function failWith(status: number, message: string) {
  return Object.assign(new Error(`status ${status}`), { response: { status, data: { message } } })
}

function request(error: Error, extra: ExtraConfig = {}) {
  const instance = axios.create()
  installUnauthorizedHandler(instance)
  const config: AxiosRequestConfig = { ...extra, adapter: async (c) => Promise.reject(Object.assign(error, { config: c })) }
  return instance.get('/x', config)
}

describe('installUnauthorizedHandler', () => {
  beforeEach(() => onUnauthorized.mockReset())

  it('signs out on a 401, whether the token expired or the session was revoked', async () => {
    for (const error of [failWith(401, 'Unauthorized'), failWith(401, 'Session has been revoked')]) {
      await expect(request(error)).rejects.toBe(error)
      expect(onUnauthorized).toHaveBeenLastCalledWith(error)
    }
    expect(onUnauthorized).toHaveBeenCalledTimes(2)
  })

  it('adds one handler when installed twice', async () => {
    const instance = axios.create()
    installUnauthorizedHandler(instance)
    installUnauthorizedHandler(instance)
    const error = failWith(401, 'Unauthorized')
    await expect(instance.get('/x', { adapter: async () => Promise.reject(error) })).rejects.toBe(error)
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('leaves other errors alone', async () => {
    const error = failWith(403, 'Forbidden')
    await expect(request(error)).rejects.toBe(error)
    expect(onUnauthorized).not.toHaveBeenCalled()
  })

  it('respects skipAuthRedirect, except for a revoked session', async () => {
    const skip = { meta: { skipAuthRedirect: true } }
    const expired = failWith(401, 'Unauthorized')
    await expect(request(expired, skip)).rejects.toBe(expired)
    expect(onUnauthorized).not.toHaveBeenCalled()
    const revoked = failWith(401, 'Session has been revoked')
    await expect(request(revoked, skip)).rejects.toBe(revoked)
    expect(onUnauthorized).toHaveBeenCalledWith(revoked)
  })
})
