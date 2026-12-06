/**
 * S1-17: every allow and deny case of the service worker's caching rules.
 */
import { describe, expect, it } from 'vitest'
import { SHELL_FILES, cachesToDelete, decide, entryAssetsFromHtml, isCacheable, precacheName, precacheUrls, runtimeName } from '../strategy'

const ORIGIN = 'https://app.edforge.test'
const get = (url: string, extra: Partial<Parameters<typeof decide>[0]> = {}) => decide({ url, method: 'GET', ...extra }, ORIGIN)

describe('decide: never cached', () => {
  it('any request that is not a GET', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS']) {
      expect(decide({ url: `${ORIGIN}/static/js/a.1.js`, method }, ORIGIN)).toBe('network')
    }
  })

  it('a request with Authorization, even for a static file', () => {
    expect(get(`${ORIGIN}/static/js/a.1.js`, { authorized: true })).toBe('network')
  })

  it('/api/* and /avatar/*, even as a navigation', () => {
    for (const path of ['/api', '/api/academics/students', '/avatar/v1/initials/aa.svg', '/avatar']) {
      expect(get(`${ORIGIN}${path}`)).toBe('network')
      expect(get(`${ORIGIN}${path}`, { mode: 'navigate' })).toBe('network')
    }
  })

  it('AWS and Cognito hosts', () => {
    for (const url of [
      'https://edforge-uploads.s3.amazonaws.com/a.png',
      'https://abc.execute-api.ap-south-1.amazonaws.com/prod/users',
      'https://cognito-idp.ap-south-1.amazonaws.com/',
      'https://edforge.auth.ap-south-1.amazoncognito.com/oauth2/token',
    ]) {
      expect(get(url)).toBe('network')
    }
  })

  it('any other origin, and an unreadable URL', () => {
    expect(get('https://fonts.gstatic.com/s/inter.woff2')).toBe('network')
    expect(get('https://evil.test/static/js/a.js')).toBe('network')
    expect(get('http://[::1')).toBe('network')
  })

  it('a same-origin file that is neither shell nor hashed static', () => {
    expect(get(`${ORIGIN}/robots.txt`)).toBe('network')
    expect(get(`${ORIGIN}/classroom-bg.png`)).toBe('network')
  })
})

describe('decide: cached', () => {
  it('a page load is network first', () => {
    expect(get(`${ORIGIN}/academics/students`, { mode: 'navigate' })).toBe('navigate')
    expect(get(`${ORIGIN}/`, { mode: 'navigate' })).toBe('navigate')
  })

  it('hashed static files are cached on first use', () => {
    expect(get(`${ORIGIN}/static/js/async/academics.ab12.js`)).toBe('static')
    expect(get(`${ORIGIN}/static/css/index.ab12.css`)).toBe('static')
  })

  it('shell files come from the precache', () => {
    for (const f of SHELL_FILES) expect(get(`${ORIGIN}${f}`)).toBe('shell')
  })
})

describe('precache', () => {
  const html = `<!doctype html><html><head>
    <link rel="manifest" href="/manifest.json">
    <link rel="icon" href="/favicon.svg">
    <link href="/static/css/index.c1.css" rel="stylesheet">
    <link rel="preload" as="font" href="/static/font/inter.f1.woff2" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter">
    <script type="application/ld+json">{}</script>
    <script src="/boot-gate.js"></script>
    <script defer src="/static/js/index.a1.js"></script>
    <script src="//cdn.test/x.js"></script>
  </head></html>`

  it('reads only the same-origin entry scripts, stylesheets and preloads from index.html', () => {
    expect(entryAssetsFromHtml(html)).toEqual(['/static/css/index.c1.css', '/static/font/inter.f1.woff2', '/boot-gate.js', '/static/js/index.a1.js'])
  })

  it('is the shell files plus the entry chunks, never the lazy chunks', () => {
    const urls = precacheUrls(html)
    expect(urls).toEqual(expect.arrayContaining([...SHELL_FILES, '/static/js/index.a1.js', '/offline.html']))
    expect(urls.some((u) => u.includes('/async/'))).toBe(false)
    expect(new Set(urls).size).toBe(urls.length)
  })
})

describe('caches by build', () => {
  it('names the caches by build id', () => {
    expect(precacheName('abc123')).toBe('edforge-shell-abc123')
    expect(runtimeName('abc123')).toBe('edforge-static-abc123')
  })

  it('activate deletes every cache that is not this build\'s', () => {
    expect(cachesToDelete(['edforge-shell-old', 'edforge-static-old', 'edforge-shell-new', 'edforge-static-new', 'workbox-precache'], 'new')).toEqual([
      'edforge-shell-old',
      'edforge-static-old',
      'workbox-precache',
    ])
  })

  it('keeps only whole, same-origin, successful answers', () => {
    expect(isCacheable({ ok: true, status: 200, type: 'basic' })).toBe(true)
    expect(isCacheable({ ok: true, status: 206, type: 'basic' })).toBe(false)
    expect(isCacheable({ ok: false, status: 404, type: 'basic' })).toBe(false)
    expect(isCacheable({ ok: false, status: 0, type: 'opaque' })).toBe(false)
  })
})
