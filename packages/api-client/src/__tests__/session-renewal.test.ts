/**
 * One 401 is not the end of a session: the token is renewed and the request sent
 * again. Sign-in out of reach reads as a failed request, never as signed out.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios'

const auth = vi.hoisted(() => ({ checkSession: vi.fn(), getIdToken: vi.fn(), onUnauthorized: vi.fn(), isSigningOut: vi.fn() }))
vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  ...auth,
}))

import { api, installUnauthorizedHandler } from '../index'
import { isTransientError, readApiError } from '../errors'
import { keepsIdempotencyKey } from '../idempotency'

installUnauthorizedHandler(api)

/** Refuses the first `refusals` sends, then answers. */
function server(refusals: number, message = 'Unauthorized') {
  const sent: InternalAxiosRequestConfig[] = []
  const adapter: AxiosAdapter = async (config) => {
    sent.push(config)
    if (sent.length <= refusals) {
      throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, {}, { status: 401, statusText: 'Unauthorized', data: { message }, headers: {}, config })
    }
    return { status: 200, statusText: 'OK', data: { saved: true }, headers: {}, config }
  }
  return { sent, adapter }
}

const save = (adapter: AxiosAdapter) =>
  api.post('/academics/section-attendance', { mark: 'present' }, { adapter, headers: { 'Idempotency-Key': 'k1' } })
const failureOf = (p: Promise<unknown>) => p.then(() => null, (e: unknown) => e)

beforeEach(() => {
  vi.resetAllMocks()
  auth.checkSession.mockResolvedValue('valid')
  auth.isSigningOut.mockReturnValue(false)
})

const answer = (config: InternalAxiosRequestConfig) => ({ status: 200, statusText: 'OK', data: {}, headers: {}, config })
const refuse = (config: InternalAxiosRequestConfig) =>
  new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, {}, { status: 401, statusText: 'Unauthorized', data: { message: 'Unauthorized' }, headers: {}, config })

describe('a 401', () => {
  it('renews the token and sends the same save once more', async () => {
    const { sent, adapter } = server(1)
    await expect(save(adapter)).resolves.toMatchObject({ data: { saved: true } })
    expect(auth.checkSession).toHaveBeenCalledWith({ renew: true })
    expect(sent).toHaveLength(2)
    expect(sent[1].data).toBe(sent[0].data)
    expect(sent[1].headers['Idempotency-Key']).toBe('k1')
    expect(auth.onUnauthorized).not.toHaveBeenCalled()
  })

  it('keeps the session when sign-in is out of reach, and reads as a save to try again', async () => {
    auth.checkSession.mockResolvedValue('unreachable')
    const { sent, adapter } = server(1)
    const error = await failureOf(save(adapter))
    expect(readApiError(error).status).toBe(504)
    expect(readApiError(error).message).toMatch(/Couldn’t reach EdForge/)
    expect(isTransientError(error)).toBe(true)
    expect(keepsIdempotencyKey(error)).toBe(true)
    expect(sent).toHaveLength(1)
    expect(auth.onUnauthorized).not.toHaveBeenCalled()
  })

  it('takes a payment once, under one key', async () => {
    const taken: unknown[] = []
    let sends = 0
    const adapter: AxiosAdapter = async (config) => {
      if (++sends === 1) throw refuse(config)
      taken.push(config.headers['Idempotency-Key'])
      return answer(config)
    }
    await api.post('/finance/payments', { amount: 500 }, { adapter, headers: { 'Idempotency-Key': 'pay-1' } })
    expect(taken).toEqual(['pay-1'])
    expect(sends).toBe(2)
  })

  it('renews once for several requests refused together', async () => {
    let done: (state: string) => void = () => {}
    auth.checkSession.mockReturnValue(new Promise((resolve) => (done = resolve)))
    const seen = new Set<string>()
    const adapter: AxiosAdapter = async (config) => {
      if (seen.has(config.url!)) return answer(config)
      seen.add(config.url!)
      throw refuse(config)
    }
    const all = Promise.all(['/schools', '/users/me', '/staff'].map((url) => api.get(url, { adapter })))
    await new Promise((resolve) => setTimeout(resolve, 20))
    done('valid')
    await all
    expect(auth.checkSession).toHaveBeenCalledTimes(1)
  })

  it('does not renew again for a request refused after another had renewed', async () => {
    auth.getIdToken.mockResolvedValueOnce('old').mockResolvedValue('new')
    const { sent, adapter } = server(1)
    await save(adapter)
    expect(auth.checkSession).not.toHaveBeenCalled()
    expect(sent[1].headers.Authorization).toBe('Bearer new')
  })

  it('never sends one person’s save as another', async () => {
    const token = (sub: string) => `x.${btoa(JSON.stringify({ sub }))}.x`
    auth.getIdToken.mockResolvedValueOnce(token('first')).mockResolvedValue(token('second'))
    const { sent, adapter } = server(1)
    const error = await failureOf(save(adapter))
    expect(error.response?.status).toBe(401)
    expect(sent).toHaveLength(1)
  })

  it('never repeats a save that failed any other way', async () => {
    let sends = 0
    const adapter: AxiosAdapter = async (config) => {
      sends++
      throw new AxiosError('timeout', 'ECONNABORTED', config, {})
    }
    await failureOf(api.post('/finance/payments', { amount: 500 }, { adapter }))
    expect(sends).toBe(1)
  })

  it('signs out when sign-in says the session is over', async () => {
    auth.checkSession.mockResolvedValue('signed-out')
    const { sent, adapter } = server(1)
    expect(readApiError(await failureOf(save(adapter))).status).toBe(401)
    expect(sent).toHaveLength(1)
    expect(auth.onUnauthorized).toHaveBeenCalled()
  })

  it('signs out when the server still refuses the renewed token, after one retry', async () => {
    const { sent, adapter } = server(2)
    expect(readApiError(await failureOf(save(adapter))).status).toBe(401)
    expect(sent).toHaveLength(2)
    expect(auth.onUnauthorized).toHaveBeenCalled()
  })

  it('never renews a revoked session', async () => {
    const { sent, adapter } = server(1, 'Session has been revoked')
    await failureOf(save(adapter))
    expect(auth.checkSession).not.toHaveBeenCalled()
    expect(sent).toHaveLength(1)
    expect(auth.onUnauthorized).toHaveBeenCalled()
  })

  it('is left alone while the person is signing out', async () => {
    auth.isSigningOut.mockReturnValue(true)
    const { sent, adapter } = server(1)
    await failureOf(save(adapter))
    expect(auth.checkSession).not.toHaveBeenCalled()
    expect(sent).toHaveLength(1)
  })
})
