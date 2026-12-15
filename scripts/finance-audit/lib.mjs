import { DEFAULT_ORIGIN, loadBundle, personaTokens } from '../test-personas/node.mjs'
import { assertTestTenant } from '../test-personas/lib.mjs'
import { createHash } from 'node:crypto'

export const SCHOOL_CODE = 'QASARAS'
export const TAG = 'FIN83'
const bundle = loadBundle()
async function apiCall(tokens, method, path, body, extra = {}) {
  const claims = await assertTestTenant(tokens.IdToken)
  const res = await fetch(`${DEFAULT_ORIGIN}/api${path.startsWith('/') ? path : `/${path}`}`, {
    method,
    headers: { Authorization: `Bearer ${tokens.IdToken}`, 'X-Tenant-Id': claims['custom:tenantId'], 'Content-Type': 'application/json', 'X-Correlation-Id': crypto.randomUUID(), ...extra },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json
  try { json = text ? JSON.parse(text) : undefined } catch { json = text }
  return { status: res.status, body: json }
}
export async function client(persona = 'admin') {
  let tokens = await personaTokens(bundle, persona)
  let at = Date.now()
  return async function api(method, path, body, headers) {
    if (Date.now() - at > 40 * 60_000) { tokens = await personaTokens(bundle, persona, { fresh: true }); at = Date.now() }
    for (let i = 0; i < 4; i++) {
      const r = await apiCall(tokens, method, path, body, headers)
      if (r.status === 429 || r.status >= 502) { await new Promise((s) => setTimeout(s, 1000 * (i + 1))); continue }
      return r
    }
    return apiCall(tokens, method, path, body)
  }
}
export const hash = (s) => parseInt(createHash('sha256').update(String(s)).digest('hex').slice(0, 8), 16)
export function stableUuid(key) {
  const h = createHash('sha256').update(key).digest('hex')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-${'89ab'[parseInt(h[16], 16) % 4]}${h.slice(17, 20)}-${h.slice(20, 32)}`
}
export async function pool(items, n, fn) {
  const res = new Array(items.length); let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; try { res[k] = await fn(items[k], k) } catch (e) { res[k] = { error: e.message } } } }))
  return res
}
export async function pageAll(api, path, limit = 100) {
  const out = []; let cursor
  for (;;) {
    const q = `${path}${path.includes('?') ? '&' : '?'}limit=${limit}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`
    const r = await api('GET', q)
    if (r.status !== 200) throw new Error(`${q} -> ${r.status}`)
    out.push(...(r.body.items ?? []))
    cursor = r.body.lastEvaluatedKey
    if (!r.body.hasMore || !cursor) break
  }
  return out
}
