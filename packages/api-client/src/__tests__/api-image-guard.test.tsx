/**
 * The token goes only to the API's own image paths: an absolute, signed,
 * protocol-relative, data, blob or traversing URL is never fetched with it.
 * Spied at the network layer (MSW), so a bypass of the hook is caught too.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { http, HttpResponse } from 'msw'
import type { ReactNode } from 'react'
import { server } from '../../../../test-utils/mocks/server'

const TOKEN = `h.${btoa(JSON.stringify({ 'custom:tenantId': 'tenant-1' }))}.s`

vi.mock('@edforge/auth', async () => ({
  ...(await vi.importActual<object>('@edforge/auth')),
  getIdToken: async () => TOKEN,
}))

import { api, apiGetImage, isApiImagePath, isApiRequest } from '../index'
import { rowPhotoPath, useApiImage } from '../photos'

const STAFF = '9e8d7c6b-aaaa-4bbb-8ccc-ddddeeeeffff'
const USER = '3f2a1b0c-1111-4222-8333-444455556666'
const SIGNED = 'https://bucket.s3.amazonaws.com/photos/u.webp?X-Amz-Signature=abc&X-Amz-Expires=300'
const PNG_DATA = 'data:image/png;base64,iVBORw0KGgo='

const seen: { url: string; authorization: string | null; tenant: string | null }[] = []
const spy = ({ request }: { request: Request }) => {
  seen.push({ url: request.url, authorization: request.headers.get('authorization'), tenant: request.headers.get('x-tenant-id') })
}
// No body: MSW cannot copy a jsdom XHR blob body, and only the headers sent matter here.
const image = () => new HttpResponse(null, { status: 204, headers: { 'Content-Type': 'image/png' } })

let client: QueryClient
const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

beforeEach(() => {
  seen.length = 0
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  server.events.on('request:start', spy)
  server.use(http.get('*', image))
  Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:http://localhost/obj-1'), revokeObjectURL: vi.fn() })
})
afterEach(() => {
  server.events.removeListener('request:start', spy)
})

const settle = () => new Promise((r) => setTimeout(r, 30))

const UNSAFE = [
  ['an absolute https URL', 'https://evil.test/users/u/photo?v=1'],
  ['an absolute http URL', 'http://evil.test/staff/s/photo'],
  ['a protocol-relative URL', '//evil.test/staff/s/photo?v=1'],
  ['a presigned S3 URL', SIGNED],
  ['a data: URL', PNG_DATA],
  ['a blob: URL', 'blob:http://localhost/obj-9'],
  ['a javascript: URL', 'javascript:alert(1)'],
  ['a /../ traversal', `/staff/${STAFF}/../../tenants/photo`],
  ['a traversal id', '/staff/../photo'],
  ['an encoded %2e%2e id', '/staff/%2e%2e/photo?v=1'],
  ['an encoded %2E%2E%2F id', '/users/%2E%2E%2Ftenants/photo'],
  ['a backslash', '/staff\\..\\evil.test/photo'],
  ['an encoded backslash id', `/staff/${STAFF}%5c..%5c/photo`],
  ['another API path', '/tenants/me'],
  ["a traversal id in a collector's photo", '/academics/students/../collectors/c1/photo'],
  ["another path under a student's collectors", '/academics/students/s1/collectors/c1/accept'],
  ['a fragment', `/staff/${STAFF}/photo#x`],
] as const

describe('apiGetImage', () => {
  it.each(UNSAFE)('refuses %s before any request is made', async (_, path) => {
    await expect(apiGetImage(path)).rejects.toThrow('Not an API image path')
    await settle()
    expect(seen).toEqual([])
  })

  it("reads a collector's photo", async () => {
    await apiGetImage(`/academics/students/${USER}/collectors/${STAFF}/photo?schoolId=s1&size=96&v=2`)
    expect(seen.map((s) => new URL(s.url).pathname)).toEqual([`/api/academics/students/${USER}/collectors/${STAFF}/photo`])
  })

  it('reads a staff photo with the token and tenant', async () => {
    await apiGetImage(`/staff/${STAFF}/photo?v=3&size=96`)
    expect(seen).toHaveLength(1)
    expect(new URL(seen[0].url).pathname).toBe(`/api/staff/${STAFF}/photo`)
    expect(new URL(seen[0].url).search).toBe('?v=3&size=96')
    expect(seen[0].authorization).toBe(`Bearer ${TOKEN}`)
    expect(seen[0].tenant).toBe('tenant-1')
  })

  it('reads a user photo and a school logo with the token', async () => {
    await apiGetImage(`/users/${USER}/photo?v=a%2Fb`)
    await apiGetImage('/schools/s1/logo?v=3')
    expect(seen.map((s) => new URL(s.url).pathname)).toEqual([`/api/users/${USER}/photo`, '/api/schools/s1/logo'])
    expect(seen.every((s) => s.authorization === `Bearer ${TOKEN}`)).toBe(true)
  })
})

describe('useApiImage', () => {
  it.each([
    ['a presigned S3 URL', SIGNED],
    ['an https URL', 'https://cdn.test/logo.png'],
    ['a raster data: URL', PNG_DATA],
    ['a blob: URL', 'blob:http://localhost/obj-9'],
  ])('shows %s as it is, without fetching it', async (_, path) => {
    const { result } = renderHook(() => useApiImage(path), { wrapper })
    expect(result.current).toBe(path)
    await settle()
    expect(seen).toEqual([])
  })

  it.each([
    ['a protocol-relative URL', '//evil.test/staff/s/photo?v=1'],
    ['an http URL', 'http://evil.test/photo.png'],
    ['a javascript: URL', 'javascript:alert(1)'],
    ['an SVG data: URL', 'data:image/svg+xml,<svg/>'],
    ['an html data: URL', 'data:text/html,<p>x</p>'],
    ['an https URL with credentials', 'https://user:pass@evil.test/p.png'],
    ['a /../ traversal', `/staff/${STAFF}/../../tenants/photo`],
    ['an encoded %2e%2e id', '/staff/%2e%2e/photo?v=1'],
    ['a backslash', '/staff\\..\\evil.test/photo'],
  ])('shows nothing for %s and fetches nothing', async (_, path) => {
    const { result } = renderHook(() => useApiImage(path), { wrapper })
    await settle()
    expect(result.current).toBeNull()
    expect(seen).toEqual([])
  })

  it('reads a staff row photo with the token and gives an object URL', async () => {
    const { result } = renderHook(() => useApiImage(rowPhotoPath(`/staff/${STAFF}/photo?v=3`)), { wrapper })
    await waitFor(() => expect(result.current).toBe('blob:http://localhost/obj-1'))
    expect(seen).toHaveLength(1)
    expect(new URL(seen[0].url).search).toBe('?v=3&size=96')
    expect(seen[0].authorization).toBe(`Bearer ${TOKEN}`)
  })
})

describe('the request interceptor', () => {
  it.each([
    ['an absolute URL', 'https://evil.test/x', {}],
    ['a protocol-relative URL', '//evil.test/x', {}],
    ['a per-request baseURL', '/staff/x/photo', { baseURL: 'https://evil.test' }],
    ['a path that climbs out of /api', '/../x', {}],
    ['an encoded climb out of /api', '/%2e%2e/x', {}],
  ])('sends no token or tenant with %s', async (_, url, extra) => {
    await api.get(url, extra).catch(() => undefined)
    expect(seen).toHaveLength(1)
    expect(seen[0].authorization).toBeNull()
    expect(seen[0].tenant).toBeNull()
  })

  it('sends the token to the API', async () => {
    await api.get('/schools/s1')
    expect(seen[0].authorization).toBe(`Bearer ${TOKEN}`)
    expect(isApiRequest({ url: '/users/me/permissions', baseURL: '/api' })).toBe(true)
  })
})

describe('isApiImagePath', () => {
  it('accepts what rowPhotoPath makes of an API photo, and nothing it passes through', () => {
    expect(isApiImagePath(rowPhotoPath(`/users/${USER}/photo?v=3`))).toBe(true)
    expect(isApiImagePath(rowPhotoPath(`/staff/${STAFF}/photo`))).toBe(true)
    expect(rowPhotoPath(SIGNED)).toBe(SIGNED)
    expect(isApiImagePath(rowPhotoPath(SIGNED))).toBe(false)
    expect(isApiImagePath(undefined)).toBe(false)
  })
})
