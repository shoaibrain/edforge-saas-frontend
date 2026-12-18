/**
 * The token and tenant go only to requests under the client's own configured
 * base URL, whether that base is relative (`/api`) or absolute
 * (`https://api.example.com/v1`). Spied at the network layer (MSW).
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import axios, { type AxiosInstance } from 'axios'
import { http, HttpResponse } from 'msw'
import { server } from '../../../../test-utils/mocks/server'
import { isApiRequest } from '../request-guard'

const seen: { url: string; authorization: string | null; tenant: string | null }[] = []
const spy = ({ request }: { request: Request }) => {
  seen.push({ url: request.url, authorization: request.headers.get('authorization'), tenant: request.headers.get('x-tenant-id') })
}

function guarded(baseURL: string): AxiosInstance {
  const client = axios.create({ baseURL })
  client.interceptors.request.use((config) => {
    if (!isApiRequest(config, client)) {
      config.headers.delete('Authorization')
      config.headers.delete('X-Tenant-Id')
      return config
    }
    config.headers.set('Authorization', 'Bearer t')
    config.headers.set('X-Tenant-Id', 'tenant-1')
    return config
  })
  return client
}

beforeEach(() => {
  seen.length = 0
  server.events.on('request:start', spy)
  server.use(http.all('*', () => HttpResponse.json({})))
})
afterEach(() => {
  server.events.removeListener('request:start', spy)
})

const here = globalThis.location.origin

describe.each([
  ['a relative /api base', '/api', `${here}/api/schools/s1`],
  ['an absolute https://api.example.com/v1 base', 'https://api.example.com/v1', 'https://api.example.com/v1/schools/s1'],
])('with %s', (_, baseURL, expected) => {
  const client = guarded(baseURL)

  it('sends the token and tenant to the API', async () => {
    await client.get('/schools/s1')
    expect(seen).toHaveLength(1)
    expect(seen[0].url).toBe(expected)
    expect(seen[0].authorization).toBe('Bearer t')
    expect(seen[0].tenant).toBe('tenant-1')
  })

  it.each([
    ['an absolute URL on another origin', 'https://evil.test/x', {}],
    ['a protocol-relative URL', '//evil.test/x', {}],
    ['a per-request baseURL', '/schools/s1', { baseURL: 'https://evil.test' }],
    ['a path that climbs out of the base', '/../x', {}],
    ['an encoded climb out of the base', '/%2e%2e/x', {}],
    ['a backslash', '/schools\\..\\..\\x', {}],
    ['a caller-set Authorization header off the API', 'https://evil.test/x', { headers: { Authorization: 'Bearer stolen', 'X-Tenant-Id': 't' } }],
  ])('sends no token or tenant with %s', async (_, url, extra) => {
    await client.get(url, extra).catch(() => undefined)
    expect(seen).toHaveLength(1)
    expect(seen[0].authorization).toBeNull()
    expect(seen[0].tenant).toBeNull()
  })
})

describe('isApiRequest', () => {
  const clients = {
    '/api': axios.create({ baseURL: '/api' }),
    'https://api.example.com/v1': axios.create({ baseURL: 'https://api.example.com/v1' }),
  }
  const relative = '/api'
  const absolute = 'https://api.example.com/v1'

  it.each([
    [relative, '/users/me/permissions', true],
    [relative, `${here}/api/x`, true],
    [relative, `${here}/apix/y`, false],
    [relative, '/../api2/x', false],
    [absolute, '/schools', true],
    [absolute, 'https://api.example.com/v1/schools', true],
    [absolute, 'https://api.example.com/v2/schools', false],
    [absolute, 'https://api.example.com/v1x/schools', false],
    [absolute, 'http://api.example.com/v1/schools', false],
    [absolute, 'https://api.example.com:8443/v1/schools', false],
    [absolute, 'https://api.example.com.evil.test/v1/schools', false],
    [absolute, `${here}/v1/schools`, false],
    [absolute, '/x/%2e%2e/%2e%2e/admin', false],
  ] as const)('under base %s, %s is an API request: %s', (base, url, expected) => {
    expect(isApiRequest({ url }, clients[base])).toBe(expected)
  })
})
