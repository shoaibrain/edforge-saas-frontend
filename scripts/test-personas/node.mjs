/**
 * Node-side helpers for the persona scripts: the bundle from the environment,
 * a per-persona token cache (0600, outside the repo) and API calls through the
 * app's /api proxy.
 */
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { assertTestTenant, cookiesFromSetCookie, decodeJwt, isVercelPreview, parseBundle, signInPersona, vercelBypassHeaders } from './lib.mjs'

export const DEFAULT_ORIGIN = 'https://edforge.app'

export function loadBundle(env = process.env) {
  return parseBundle(env.EDFORGE_TEST_PERSONAS)
}

export const cacheDir = (env = process.env) => env.EDFORGE_PERSONA_CACHE ?? join(tmpdir(), 'edforge-personas')

export function writePrivate(path, content) {
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 })
  writeFileSync(path, content, { mode: 0o600 })
  chmodSync(path, 0o600)
}

/** Tokens for a persona: the cached set while it has a minute left, else a fresh sign-in. */
export async function personaTokens(bundle, persona, { fresh = false, env = process.env } = {}) {
  const file = join(cacheDir(env), `${persona}.json`)
  if (!fresh && existsSync(file)) {
    try {
      const cached = JSON.parse(readFileSync(file, 'utf8'))
      await assertTestTenant(cached.IdToken)
      if (decodeJwt(cached.IdToken).exp * 1000 > Date.now() + 60_000) return cached
    } catch {
      // unreadable or foreign cache: sign in again
    }
  }
  const result = await signInPersona(bundle, persona)
  writePrivate(file, JSON.stringify({ IdToken: result.IdToken, AccessToken: result.AccessToken, RefreshToken: result.RefreshToken }))
  return result
}

/** Call the API as a persona, the way the app does (ID token + X-Tenant-Id). */
export async function apiCall(tokens, method, path, body, { origin = DEFAULT_ORIGIN } = {}) {
  const claims = await assertTestTenant(tokens.IdToken)
  const res = await fetch(`${origin}/api${path.startsWith('/') ? path : `/${path}`}`, {
    method,
    headers: {
      Authorization: `Bearer ${tokens.IdToken}`,
      'X-Tenant-Id': claims['custom:tenantId'],
      'Content-Type': 'application/json',
      'X-Correlation-Id': crypto.randomUUID(),
      ...previewHeaders(origin),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json
  try {
    json = text ? JSON.parse(text) : undefined
  } catch {
    json = text
  }
  return { status: res.status, body: json }
}

export function parseFlags(argv) {
  const positional = []
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (!a.startsWith('--')) {
      positional.push(a)
      continue
    }
    const key = a.slice(2)
    const next = argv[i + 1]
    const value = next === undefined || next.startsWith('--') ? true : (i++, next)
    flags[key] = flags[key] === undefined ? value : [].concat(flags[key], value)
  }
  return { positional, flags }
}

/** Bypass headers for a protected Vercel preview, when VERCEL_AUTOMATION_BYPASS_SECRET is set. */
export function previewHeaders(origin, env = process.env) {
  const secret = env.VERCEL_AUTOMATION_BYPASS_SECRET
  return secret && isVercelPreview(origin) ? vercelBypassHeaders(secret) : {}
}

/**
 * The bypass cookie for a protected preview, so a browser session opened from
 * the storageState gets past the Vercel login wall. Empty for other origins.
 */
export async function previewCookies(origin, env = process.env) {
  if (!isVercelPreview(origin)) return []
  if (!env.VERCEL_AUTOMATION_BYPASS_SECRET) {
    throw new Error(`${origin} is a Vercel preview; set VERCEL_AUTOMATION_BYPASS_SECRET to get past its login wall`)
  }
  const res = await fetch(origin, { headers: previewHeaders(origin, env), redirect: 'manual' })
  const cookies = cookiesFromSetCookie(res.headers.getSetCookie(), origin)
  if (!cookies.length) throw new Error(`${origin} gave no bypass cookie (HTTP ${res.status}); check the secret in Vercel`)
  return cookies
}
