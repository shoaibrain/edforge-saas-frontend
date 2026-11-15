import { createAvatar } from '@dicebear/core'
import * as adventurer from '@dicebear/adventurer'
import * as lorelei from '@dicebear/lorelei'

// Rendering and validation for api/avatar.ts. The underscore keeps Vercel from
// serving this file as a function of its own.
// GET /avatar/v1/<style>/<seed>.svg is rewritten to api/avatar by vercel.json. The seed is
// the truncated SHA-256 hex that `avatarUrl` in packages/ui/src/avatar.ts
// builds from a person's UUID; any other input is a 400, so a name can never
// seed a picture.

const STYLES = { adventurer, lorelei } as const
type StyleName = keyof typeof STYLES

const PATH = /^\/?(?:avatar\/)?v1\/([a-z]+)\/([0-9a-f]{32})\.svg$/
const BACKGROUND = ['b6e3f4', 'c0aede', 'd1d4f9', 'ffd5dc', 'ffdfbf']

export const SVG_HEADERS: Record<string, string> = {
  'Content-Type': 'image/svg+xml',
  'Cache-Control': 'public, max-age=31536000, immutable',
  'CDN-Cache-Control': 'public, max-age=31536000, immutable',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'",
  'Cross-Origin-Resource-Policy': 'same-origin',
}

const ERROR_HEADERS: Record<string, string> = {
  'Content-Type': 'text/plain; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'",
}

export function parseAvatarPath(path: string): { style: StyleName; seed: string } | null {
  const m = PATH.exec(path)
  if (!m || !Object.prototype.hasOwnProperty.call(STYLES, m[1])) return null
  return { style: m[1] as StyleName, seed: m[2] }
}

export function renderAvatar(style: StyleName, seed: string): string {
  const options = { seed, backgroundColor: BACKGROUND }
  return (style === 'adventurer' ? createAvatar(adventurer, options) : createAvatar(lorelei, options)).toString()
}

export function respond(request: Request): Response {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed\n', { status: 405, headers: { ...ERROR_HEADERS, Allow: 'GET, HEAD' } })
  }
  const url = new URL(request.url)
  // Only the rewrite's own `path` parameter, once: any other query would mint
  // extra cache entries for the same picture.
  const keys = [...url.searchParams.keys()]
  if (keys.some((k) => k !== 'path') || keys.length > 1) {
    return new Response('Bad avatar request\n', { status: 400, headers: ERROR_HEADERS })
  }
  const parsed = parseAvatarPath(url.searchParams.get('path') ?? url.pathname)
  if (!parsed) return new Response('Bad avatar request\n', { status: 400, headers: ERROR_HEADERS })
  const body = renderAvatar(parsed.style, parsed.seed)
  return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers: SVG_HEADERS })
}
