/**
 * A 403 the hosting answers itself never reached the server: it reads as a failed
 * request that can be tried again. The server's own refusal stays a refusal.
 */
import { describe, expect, it, vi } from 'vitest'
import { AxiosError, type AxiosAdapter } from 'axios'

vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: async () => undefined,
}))

import { api } from '../index'
import { isRefusal, isTransientError } from '../errors'

const forbidden = (data: unknown, headers: Record<string, string> = {}): AxiosAdapter => async (config) => {
  throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, {}, { status: 403, statusText: 'Forbidden', data, headers, config })
}
const failure = (adapter: AxiosAdapter) => api.get('/academics/students', { adapter }).then(() => null, (e: unknown) => e)

describe('a 403 from the hosting', () => {
  it.each([
    ['its marker header', forbidden('', { 'x-vercel-mitigated': 'challenge' })],
    ['a web page', forbidden('<!DOCTYPE html><html></html>')],
  ])('reads as a failed request: %s', async (_, adapter) => {
    const error = await failure(adapter)
    expect(isRefusal(error)).toBe(false)
    expect(isTransientError(error)).toBe(true)
  })

  it('leaves the server’s own refusal as a refusal', async () => {
    const error = await failure(forbidden({ statusCode: 403, message: 'Forbidden resource' }))
    expect(isRefusal(error)).toBe(true)
  })
})
