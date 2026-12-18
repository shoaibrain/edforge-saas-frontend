import type { AxiosInstance, AxiosRequestConfig } from 'axios'

export type ApiClient = Pick<AxiosInstance, 'defaults' | 'getUri'>

/**
 * Whether a request may carry the token and tenant: the URL it resolves to,
 * as the browser will send it (`..` and `%2e%2e` resolved), has the origin of
 * the client's own configured `baseURL` and a path under it. A relative base
 * (`/api`) means same-origin under `/api/`; an absolute one
 * (`https://api.example.com/v1`) means that origin under `/v1/`. An
 * absolute or protocol-relative URL elsewhere, a per-request `baseURL`
 * elsewhere, a path that climbs out of the base, or a backslash gets
 * neither, so a URL from data can never carry the token off.
 */
export function isApiRequest(config: AxiosRequestConfig, client: ApiClient): boolean {
  const here = globalThis.location?.origin ?? 'http://localhost'
  let target: URL
  let base: URL
  try {
    const full = client.getUri(config)
    if (full.includes('\\')) return false
    target = new URL(full, here)
    base = new URL(client.defaults.baseURL ?? '/', here)
  } catch {
    return false
  }
  return target.origin === base.origin && target.pathname.startsWith(`${base.pathname.replace(/\/+$/, '')}/`)
}
