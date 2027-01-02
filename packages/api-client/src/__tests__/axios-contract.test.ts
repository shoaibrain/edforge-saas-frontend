/**
 * The shared client through axios's own XHR adapter (MSW answers it), so an axios upgrade that
 * changes headers, retries, cancelling or error shapes fails here. jsdom's XHR cannot show
 * timeouts, multipart bodies or blob bodies: e2e/tests/shell/http-client-browser.spec.ts checks
 * those in Chromium.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest'
import axios from 'axios'
import { http, HttpResponse, delay } from 'msw'
import { server } from '../../../../test-utils/mocks/server'

const tokens = vi.fn<() => Promise<string | null>>()
const onUnauthorized = vi.fn()
vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: () => tokens(),
  onUnauthorized: (err: unknown) => onUnauthorized(err),
}))

import { api, installUnauthorizedHandler, isTransientError, readApiError } from '../index'

function jwt(tenantId: string): string {
  return `h.${btoa(JSON.stringify({ 'custom:tenantId': tenantId }))}.s`
}

beforeEach(() => {
  tokens.mockReset()
  onUnauthorized.mockReset()
})

describe('shared API client on the browser adapter', () => {
  it('asks for the token on every request, so a refreshed token is sent at once', async () => {
    const seen: Array<{ auth: string | null; tenant: string | null }> = []
    server.use(
      http.get('*/api/contract/me', ({ request }) => {
        seen.push({ auth: request.headers.get('authorization'), tenant: request.headers.get('x-tenant-id') })
        return HttpResponse.json({ ok: true })
      }),
    )
    tokens.mockResolvedValueOnce(jwt('tenant-a')).mockResolvedValueOnce(jwt('tenant-a') + 'refreshed')
    await api.get('/contract/me')
    await api.get('/contract/me')
    expect(tokens).toHaveBeenCalledTimes(2)
    expect(seen).toEqual([
      { auth: `Bearer ${jwt('tenant-a')}`, tenant: 'tenant-a' },
      { auth: `Bearer ${jwt('tenant-a')}refreshed`, tenant: 'tenant-a' },
    ])
  })

  it('reads a throttled GET again after Retry-After, and never sends a write twice', async () => {
    tokens.mockResolvedValue(null)
    let reads = 0
    let writes = 0
    server.use(
      http.get('*/api/contract/list', () => (++reads === 1 ? HttpResponse.json({ message: 'Too Many Requests' }, { status: 429, headers: { 'Retry-After': '0' } }) : HttpResponse.json({ items: [1] }))),
      http.post('*/api/contract/list', () => {
        writes++
        return HttpResponse.json({ message: 'Too Many Requests' }, { status: 429, headers: { 'Retry-After': '0' } })
      }),
    )
    await expect(api.get('/contract/list')).resolves.toMatchObject({ data: { items: [1] } })
    expect(reads).toBe(2)
    await expect(api.post('/contract/list', { a: 1 })).rejects.toMatchObject({ response: { status: 429 } })
    expect(writes).toBe(1)
  })

  it('treats a cancelled request as a cancel, not a failure, and does not retry it', async () => {
    tokens.mockResolvedValue(null)
    let calls = 0
    server.use(
      http.get('*/api/contract/slow', async () => {
        calls++
        await delay(200)
        return HttpResponse.json({ ok: true })
      }),
    )
    const controller = new AbortController()
    const pending = api.get('/contract/slow', { signal: controller.signal })
    await delay(20)
    controller.abort()
    const err = await pending.catch((e: unknown) => e)
    expect(axios.isCancel(err)).toBe(true)
    expect(calls).toBe(1)
  })

  it('hands page states the server envelope and a network failure in the shapes they read', async () => {
    tokens.mockResolvedValue(null)
    server.use(
      http.post('*/api/contract/save', () =>
        HttpResponse.json({ statusCode: 422, errorCode: 'UNPROCESSABLE_ENTITY', code: 'INVALID_EMPLOYMENT_TRANSITION', message: 'Not allowed now', allowed: ['active'] }, { status: 422 }),
      ),
      http.get('*/api/contract/down', () => HttpResponse.error()),
    )
    const refused = await api.post('/contract/save', {}).catch((e: unknown) => e)
    expect(axios.isAxiosError(refused)).toBe(true)
    expect(readApiError(refused)).toEqual({ status: 422, code: 'INVALID_EMPLOYMENT_TRANSITION', message: 'Not allowed now', payload: { allowed: ['active'] } })
    expect(isTransientError(refused)).toBe(false)

    const down = await api.get('/contract/down').catch((e: unknown) => e)
    expect(readApiError(down).status).toBeUndefined()
    expect(isTransientError(down)).toBe(true)
  })

  it('signs out on a 401 through the installed handler', async () => {
    tokens.mockResolvedValue(null)
    installUnauthorizedHandler(api)
    server.use(http.get('*/api/contract/private', () => HttpResponse.json({ message: 'Unauthorized' }, { status: 401 })))
    const err = await api.get('/contract/private').catch((e: unknown) => e)
    expect(onUnauthorized).toHaveBeenCalledWith(err)
  })
})
