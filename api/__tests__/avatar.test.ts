// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { GET, HEAD } from '../avatar'
import { parseAvatarPath, SVG_HEADERS } from '../_avatar'
import { avatarUrl } from '../../packages/ui/src/avatar'

const SEED = '0123456789abcdef0123456789abcdef'
const req = (path: string, method = 'GET') => new Request(`https://app.test${path}`, { method })

describe('api/avatar', () => {
  it('serves an SVG with the cache and lockdown headers', async () => {
    const res = GET(req(`/api/avatar?path=adventurer/${SEED}.svg`))
    expect(res.status).toBe(200)
    for (const [k, v] of Object.entries(SVG_HEADERS)) expect(res.headers.get(k)).toBe(v)
    expect(res.headers.get('Content-Type')).toBe('image/svg+xml')
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    expect(res.headers.get('Content-Security-Policy')).toBe("default-src 'none'; style-src 'unsafe-inline'")
    expect(res.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin')
    const body = await res.text()
    expect(body.startsWith('<svg')).toBe(true)
    expect(body).not.toMatch(/<script|on\w+=|href="http/i)
  })

  it('is deterministic per seed and differs per style and seed', async () => {
    const a = await GET(req(`/api/avatar?path=lorelei/${SEED}.svg`)).text()
    expect(await GET(req(`/api/avatar?path=lorelei/${SEED}.svg`)).text()).toBe(a)
    expect(await GET(req(`/api/avatar?path=adventurer/${SEED}.svg`)).text()).not.toBe(a)
    expect(await GET(req(`/api/avatar?path=lorelei/${'f'.repeat(32)}.svg`)).text()).not.toBe(a)
  })

  it('also reads the original /avatar/... path when the rewrite keeps it', () => {
    expect(GET(req(`/avatar/adventurer/${SEED}.svg`)).status).toBe(200)
  })

  it('serves what the client helper builds', () => {
    const url = avatarUrl('student', '6f1c2a3e-1b2c-4d5e-8f90-123456789abc')!
    expect(GET(req(url)).status).toBe(200)
    expect(GET(req(`/api/avatar?path=${url.replace('/avatar/', '')}`)).status).toBe(200)
  })

  it.each([
    ['unknown style', `bottts/${SEED}.svg`],
    ['a name as seed', 'adventurer/Sita%20Rai.svg'],
    ['a raw uuid as seed', 'adventurer/6f1c2a3e-1b2c-4d5e-8f90-123456789abc.svg'],
    ['a short seed', `adventurer/${SEED.slice(1)}.svg`],
    ['a long seed', `adventurer/${SEED}0.svg`],
    ['uppercase hex', `adventurer/${SEED.toUpperCase()}.svg`],
    ['another extension', `adventurer/${SEED}.png`],
    ['a traversal', `../adventurer/${SEED}.svg`],
    ['a prototype key', `constructor/${SEED}.svg`],
    ['nothing', ''],
  ])('returns 400, uncached, for %s', (_label, path) => {
    const res = GET(req(`/api/avatar?path=${path}`))
    expect(res.status).toBe(400)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
  })

  it('rejects a bare function call with no path', () => {
    expect(GET(req('/api/avatar')).status).toBe(400)
  })

  it('answers HEAD without a body and refuses other methods', async () => {
    const head = HEAD(req(`/api/avatar?path=adventurer/${SEED}.svg`, 'HEAD'))
    expect(head.status).toBe(200)
    expect(await head.text()).toBe('')
    expect(GET(req(`/api/avatar?path=adventurer/${SEED}.svg`, 'POST')).status).toBe(405)
  })

  it('parses only allowlisted styles', () => {
    expect(parseAvatarPath(`adventurer/${SEED}.svg`)).toEqual({ style: 'adventurer', seed: SEED })
    expect(parseAvatarPath(`/avatar/lorelei/${SEED}.svg`)).toEqual({ style: 'lorelei', seed: SEED })
    expect(parseAvatarPath(`toString/${SEED}.svg`)).toBeNull()
  })
})
