/** This app keeps its own client: a 403 the hosting answered is not a refusal here either. */
import { describe, expect, it, vi } from 'vitest'
import { AxiosError, type AxiosAdapter } from 'axios'
import { isRefusal } from '@edforge/api-client/errors'

vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: async () => undefined,
}))

import { api } from '../api'

const forbidden = (data: unknown): AxiosAdapter => async (config) => {
  throw new AxiosError('Request failed', 'ERR_BAD_REQUEST', config, {}, { status: 403, statusText: 'Forbidden', data, headers: {}, config })
}
const failure = (adapter: AxiosAdapter) => api.get('/schools', { adapter }).then(() => null, (e: unknown) => e)

describe('a 403', () => {
  it('is a refusal only when the server answered it', async () => {
    expect(isRefusal(await failure(forbidden('<html></html>')))).toBe(false)
    expect(isRefusal(await failure(forbidden({ statusCode: 403 })))).toBe(true)
  })
})
