import { http, HttpResponse } from 'msw'
import type { ZodTypeAny } from 'zod'
import { expect } from 'vitest'
import { server } from '../../test-utils/mocks/server'
import fixture from './api-b-routes.json'

export interface CapturedRequest {
  method: string
  path: string
  query: Record<string, string>
  body: unknown
}

interface RouteTemplate {
  path: string
  segments: string[]
  methods: Set<string>
}

const templates: RouteTemplate[] = (() => {
  const byPath = new Map<string, RouteTemplate>()
  for (const entry of fixture.routes) {
    const [method, path] = entry.split(' ')
    const t = byPath.get(path) ?? { path, segments: path.split('/').slice(1), methods: new Set<string>() }
    t.methods.add(method)
    byPath.set(path, t)
  }
  return [...byPath.values()]
})()

const isParam = (segment: string) => segment.startsWith('{') && segment.endsWith('}')

/**
 * The API Gateway resource a concrete path resolves to. API Gateway prefers a
 * literal segment over a `{param}` at the same depth, then checks the method
 * on that one resource only — a method missing there is a 403, not a fallback
 * to a less specific resource.
 */
export function resolveRoute(path: string): RouteTemplate | undefined {
  const segments = path.split('/').slice(1)
  const candidates = templates.filter(
    (t) => t.segments.length === segments.length && t.segments.every((s, i) => isParam(s) || s === segments[i]),
  )
  const rank = (t: RouteTemplate) => t.segments.map((s) => (isParam(s) ? '1' : '0')).join('')
  return candidates.sort((a, b) => rank(a).localeCompare(rank(b)))[0]
}

/**
 * Routes every `/api/*` request to a recorder. The response body carries the
 * empty list shapes the services unwrap, so a call resolves without each test
 * scripting its own reply.
 */
export function captureRequests(): CapturedRequest[] {
  const captured: CapturedRequest[] = []
  server.use(
    http.all('*/api/*', async ({ request }) => {
      const url = new URL(request.url)
      const text = request.method === 'GET' || request.method === 'HEAD' ? '' : await request.text()
      captured.push({
        method: request.method,
        path: url.pathname.replace(/^\/api/, ''),
        query: Object.fromEntries(url.searchParams),
        body: text ? JSON.parse(text) : undefined,
      })
      return HttpResponse.json({ items: [], sessions: [], entries: [], hasMore: false })
    }),
  )
  return captured
}

/** Calls a service function and returns the one request it sent. */
export async function sentBy(captured: CapturedRequest[], call: () => Promise<unknown>): Promise<CapturedRequest> {
  captured.length = 0
  await call().catch(() => undefined)
  expect(captured, 'the service function sent no request').toHaveLength(1)
  return captured[0]
}

/** Fails unless the backend exposes the request's method on the resource its path resolves to. */
export function expectRouted(req: CapturedRequest, template: string) {
  const route = resolveRoute(req.path)
  expect(route?.path, `${req.method} ${req.path} does not resolve to an API-B resource`).toBe(template)
  expect([...(route?.methods ?? [])], `${template} has no ${req.method} in API-B`).toContain(req.method)
}

/** Fails unless the request body parses with the schema the backend controller validates against. */
export function expectBody(req: CapturedRequest, schema: ZodTypeAny) {
  const result = schema.safeParse(req.body)
  expect(result.success ? [] : result.error.issues, `${req.method} ${req.path} body`).toEqual([])
}
