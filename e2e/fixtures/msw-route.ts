/**
 * Serve MSW request handlers to a Playwright page, so the e2e and parity
 * harnesses answer from the same handler sets the vitest suites use
 * (test-utils/mocks/*, test-utils/scenarios/*) instead of a second, drifting
 * copy of every endpoint.
 *
 * One route on `**​/api/**`: the first handler that matches answers; a request
 * no handler matches falls back to the routes registered before this one (the
 * shell mocks), and so does any request `skip` names. A handler that delays
 * forever holds the request, as a loading state needs.
 */

import type { Page } from '@playwright/test'
import { getResponse, type RequestHandler } from 'msw'

export async function serveHandlers(page: Page, handlers: readonly RequestHandler[], opts: { skip?: (url: URL) => boolean; rewrite?: (url: URL) => URL; rewriteBody?: (body: string) => string } = {}): Promise<void> {
  const list = [...handlers]
  await page.route('**/api/**', async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    if (opts.skip?.(url)) return route.fallback()
    const asked = opts.rewrite ? opts.rewrite(url) : url
    const body = req.method() === 'GET' || req.method() === 'HEAD' ? undefined : (req.postDataBuffer() ?? undefined)
    const request = new Request(asked, { method: req.method(), headers: await req.allHeaders(), body })
    const res = await getResponse(list, request, { baseUrl: url.origin })
    if (!res) return route.fallback()
    const headers: Record<string, string> = {}
    res.headers.forEach((v, k) => (headers[k] = v))
    const raw = Buffer.from(await res.arrayBuffer())
    const body2 = opts.rewriteBody && /json/.test(headers['content-type'] ?? '') ? Buffer.from(opts.rewriteBody(raw.toString('utf8'))) : raw
    if (body2 !== raw) delete headers['content-length']
    await route.fulfill({ status: res.status, headers, body: body2 }).catch(() => undefined)
  })
}
