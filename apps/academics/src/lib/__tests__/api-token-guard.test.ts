/**
 * The academics client sends the token and tenant only to its own `/api` base:
 * an absolute, protocol-relative, per-request-base, traversing or backslash
 * URL gets neither. Spied at the network layer (MSW).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../../test-utils/mocks/server'

const TOKEN = `h.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-1' }))}.s`

vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: async () => TOKEN,
}))

import { api } from '../api'

const seen: { url: string; authorization: string | null; tenant: string | null }[] = []
const spy = ({ request }: { request: Request }) => {
  seen.push({ url: request.url, authorization: request.headers.get('authorization'), tenant: request.headers.get('x-tenant-id') })
}

beforeEach(() => {
  seen.length = 0
  server.events.on('request:start', spy)
  server.use(http.all('*', () => HttpResponse.json({})))
})
afterEach(() => {
  server.events.removeListener('request:start', spy)
})

describe('the academics request interceptor', () => {
  it('sends the token and tenant to the API', async () => {
    await api.get('/academics/sections/s1?schoolId=sch-1')
    expect(seen).toHaveLength(1)
    expect(new URL(seen[0].url).pathname).toBe('/api/academics/sections/s1')
    expect(seen[0].authorization).toBe(`Bearer ${TOKEN}`)
    expect(seen[0].tenant).toBe('tenant-1')
  })

  it.each([
    ['an absolute URL on another origin', 'https://evil.test/x', {}],
    ['a protocol-relative URL', '//evil.test/x', {}],
    ['a per-request baseURL', '/academics/sections/s1?schoolId=sch-1', { baseURL: 'https://evil.test' }],
    ['a path that climbs out of /api', '/../x', {}],
    ['an encoded climb out of /api', '/%2e%2e/x', {}],
    ['a backslash', '/x\\..\\..\\evil.test', {}],
    ['a caller-set Authorization header off the API', 'https://evil.test/x', { headers: { Authorization: 'Bearer stolen', 'X-Tenant-Id': 't' } }],
  ])('sends no token or tenant with %s', async (_, url, extra) => {
    await api.get(url, extra).catch(() => undefined)
    expect(seen).toHaveLength(1)
    expect(seen[0].authorization).toBeNull()
    expect(seen[0].tenant).toBeNull()
  })
})
