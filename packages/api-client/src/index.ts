/**
 * @edforge/api-client
 *
 * Shared API client with Cognito JWT injection, tenant header extraction,
 * and typed HTTP helpers. Used by shell and all MFE apps via Module Federation
 * singleton to ensure a single configured axios instance.
 *
 * Shell registers response interceptors (401 redirect, 403 toast) on top.
 */

import { checkPageSize } from './page-limits'
import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type InternalAxiosRequestConfig,
} from 'axios'
import { getIdToken, isSessionRevokedError, onUnauthorized } from '@edforge/auth'
import { installHostingGuard } from './hosting-guard'
import { installRateLimitBackoff } from './rate-limit'
import { isApiRequest as isRequestUnderBase } from './request-guard'
import { installSessionRenewal } from './session-renewal'

// ============================================================================
// TYPES
// ============================================================================

/** Which of the caller's roles at the school an academics request acts in. */
export type RoleContext = 'Staff' | 'Parent' | 'Student'

export interface ApiRequestMeta {
  /** Skip the global 401 → logout redirect for this request. */
  skipAuthRedirect?: boolean
  /** Skip the global 403 toast for this request. */
  gracefulDegradation?: boolean
  /** Sent as `X-Role-Context` on academics requests. Without it the server acts as the most senior role held. */
  roleContext?: RoleContext
}

export interface ApiError {
  message: string
  code?: string
  details?: Record<string, string[]>
}

/**
 * Extract a human-readable error message from an Axios error response.
 * Falls back to the generic Axios message if the response body has no message.
 */
export function extractApiErrorMessage(error: unknown): string {
  const axiosErr = error as AxiosError<{ message?: string; errors?: Array<{ message?: string }> }>
  const data = axiosErr?.response?.data
  if (data?.message) return data.message
  if (data?.errors?.length) {
    return data.errors.map(e => e.message).filter(Boolean).join('; ')
  }
  if (axiosErr?.message) return axiosErr.message
  return 'An unexpected error occurred'
}

/** Optional extra config forwarded to Axios (e.g. meta overrides). */
export type ExtraConfig = AxiosRequestConfig & { meta?: ApiRequestMeta }

// ============================================================================
// API CLIENT SETUP
// ============================================================================

const API_BASE_URL = '/api'

export const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
})

// A throttled read waits and tries again; a write never does (S1-12).
installRateLimitBackoff(api)
// Before any app's own handler, so none of them reads a hosting answer as a refusal.
installHostingGuard(api)
// And so none of them signs anyone out over a token that can be renewed.
installSessionRenewal(api)

// ============================================================================
// REQUEST INTERCEPTOR — JWT + tenant + correlation ID + role context
// ============================================================================

// Only the academics service reads X-Role-Context, and the other services' CORS preflights refuse it.
const ROLE_AWARE_URL = /^\/?(academics|messages)(\/|\?|$)/

/**
 * The token and tenant go only to the API: a request whose URL, as the
 * browser will send it (`..` and `%2e%2e` resolved), stays under the client's
 * own base URL (same-origin `/api/` today). An absolute or protocol-relative URL, a per-request `baseURL`, or
 * a backslash gets neither, so a URL from data can never carry the token off.
 */
export function isApiRequest(config: AxiosRequestConfig): boolean {
  return isRequestUnderBase(config, api)
}

api.interceptors.request.use(
  async (config: InternalAxiosRequestConfig & { meta?: ApiRequestMeta }) => {
    const correlationId = crypto.randomUUID()
    config.headers.set('X-Correlation-Id', correlationId)

    const roleContext = config.meta?.roleContext
    if (roleContext && ROLE_AWARE_URL.test(config.url ?? '')) {
      config.headers.set('X-Role-Context', roleContext)
    }

    if (!isApiRequest(config)) {
      config.headers.delete('Authorization')
      config.headers.delete('X-Tenant-Id')
      return config
    }

    checkPageSize(config.url ?? '', config.params)

    try {
      const token = await getIdToken()

      if (token) {
        config.headers.set('Authorization', `Bearer ${token}`)

        try {
          const payloadBase64 = token.split('.')[1]
          const payload = JSON.parse(atob(payloadBase64))
          const tenantId = payload['custom:tenantId'] as string
          if (tenantId) {
            config.headers.set('X-Tenant-Id', tenantId)
          }
        } catch (parseError) {
          console.warn('[API] Could not parse tenant from token:', parseError)
        }
      }
    } catch (error) {
      console.warn('[API] Failed to get auth token:', error)
    }

    return config
  },
  (error) => {
    return Promise.reject(error)
  },
)

// ============================================================================
// RESPONSE UNWRAPPER
// ============================================================================

function unwrapResponse<T>(response: unknown): T {
  if (response && typeof response === 'object' && 'data' in response) {
    return (response as Record<string, unknown>).data as T
  }
  return response as T
}

// ============================================================================
// TYPED API HELPERS
// ============================================================================

export async function apiGet<T>(
  url: string,
  params?: Record<string, unknown>,
  config?: ExtraConfig,
): Promise<T> {
  const response = await api.get<T>(url, { ...config, params })
  return unwrapResponse<T>(response.data)
}

export async function apiPost<T, B = unknown>(
  url: string,
  body?: B,
  config?: ExtraConfig,
): Promise<T> {
  const response = await api.post<T>(url, body, config)
  return unwrapResponse<T>(response.data)
}

/**
 * POST helper that preserves the HTTP status code alongside the unwrapped
 * body. Use when the caller needs to discriminate 2xx variants — e.g.,
 * `finance/invoices/bulk-generate` returns 200 + { generated, skipped }
 * for sync and 202 + { jobId } for async, and the JSON shape doesn't
 * include the status.
 *
 * Kept as a separate function (not a config flag on `apiPost`) so the
 * common case stays simple and the unwrap behavior is shared verbatim.
 */
export async function apiPostWithStatus<T, B = unknown>(
  url: string,
  body?: B,
  config?: ExtraConfig,
): Promise<{ status: number; data: T }> {
  const response = await api.post<T>(url, body, config)
  return { status: response.status, data: unwrapResponse<T>(response.data) }
}

export async function apiPut<T, B = unknown>(
  url: string,
  body?: B,
  config?: ExtraConfig,
): Promise<T> {
  const response = await api.put<T>(url, body, config)
  return unwrapResponse<T>(response.data)
}

export async function apiPatch<T, B = unknown>(
  url: string,
  body?: B,
  config?: ExtraConfig,
): Promise<T> {
  const response = await api.patch<T>(url, body, config)
  return unwrapResponse<T>(response.data)
}

export async function apiDelete<T>(
  url: string,
  config?: ExtraConfig,
): Promise<T> {
  const response = await api.delete<T>(url, config)
  return unwrapResponse<T>(response.data)
}

const API_IMAGE_PATH = /^\/(?:(?:users|staff)\/[A-Za-z0-9_-]+\/photo|schools\/[A-Za-z0-9_-]+\/logo)(?:\?[^#\\]*)?$/

/**
 * The paths the API serves images at, as its responses carry them:
 * `/users/{id}/photo`, `/staff/{staffId}/photo`, `/schools/{schoolId}/logo`,
 * with an optional query (`?v=…&size=96`). The id is one plain segment, so
 * `..`, `%2e%2e`, an encoded slash or a backslash never matches.
 */
export function isApiImagePath(path: unknown): path is string {
  return typeof path === 'string' && API_IMAGE_PATH.test(path)
}

// Re-export axios types consumers may need
/**
 * An image the API serves behind sign-in (a school logo, a person's photo):
 * an <img src> cannot send the token, so it is read as a blob. `Accept` must
 * name an image type, or the gateway sends the body as base64 text (#1628).
 * Only the API's own image paths are read; anything else is refused before a
 * request is made, so the token is never sent with it.
 */
export async function apiGetImage(path: string): Promise<Blob> {
  if (!isApiImagePath(path)) throw new Error('Not an API image path')
  const response = await api.get<Blob>(path, { responseType: 'blob', headers: { Accept: 'image/*' } })
  return response.data
}

export type { AxiosError, AxiosInstance, AxiosRequestConfig }
export { installSessionRenewal }
export { installRateLimitBackoff, isApiBusyError, retryAfterMs, API_BUSY_EVENT, BUSY_MESSAGE_KEY, RATE_LIMIT_MAX_RETRIES } from './rate-limit'
export { readApiError, readDomainCode, DOMAIN_ERROR_CODES, isCode, isRefusal, isTransientError, retryTransient, retrySingleHolder, singleHolderMessageKey, type ApiErrorInfo } from './errors'

const unauthorizedHandlerInstalled = new WeakSet<AxiosInstance>()

/**
 * Signs the user out on a 401, as the shell does. A remote that bundles this package without
 * Module Federation sharing it (finance, and academics through finance-services) gets its own
 * `api` instance, so it calls this when it loads. Safe to call more than once.
 */
export function installUnauthorizedHandler(instance: AxiosInstance = api): void {
  if (unauthorizedHandlerInstalled.has(instance)) return
  unauthorizedHandlerInstalled.add(instance)
  instance.interceptors.response.use(
    (response) => response,
    async (error: unknown) => {
      const err = error as { response?: { status?: number }; config?: { meta?: ApiRequestMeta } } | null
      if (err?.response?.status === 401 && (!err.config?.meta?.skipAuthRedirect || isSessionRevokedError(error))) {
        await onUnauthorized(error)
      }
      return Promise.reject(error)
    },
  )
}
