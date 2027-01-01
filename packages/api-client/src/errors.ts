/**
 * Reader for the backend error envelope, shared by every app.
 *
 * Errors cross the wire as
 *   { statusCode, errorCode, code?, message, errors?, details?, ...payload, timestamp, requestId, path }
 * `code` is the domain code the service threw (`INVALID_EMPLOYMENT_TRANSITION`, …) and the
 * payload keys (`allowed`, `params`, `meta`, `fields`, …) sit at the top level. `errorCode` is
 * only the HTTP status name: never branch on it.
 *
 * This module has no side effects, so apps that keep their own axios instance can import it.
 */
import { isApiBusyError } from './rate-limit'

export interface ApiErrorInfo {
  /** HTTP status, or undefined for a network error. */
  status?: number
  /** Domain error code, when the server sent one. */
  code?: string
  /** The server's message, or the transport error's message. */
  message: string
  /** Every top-level body key other than the envelope's own. */
  payload: Record<string, unknown>
}

const ENVELOPE_KEYS = new Set(['statusCode', 'errorCode', 'code', 'message', 'error', 'timestamp', 'requestId', 'path'])

interface ErrorLike {
  message?: unknown
  response?: { status?: unknown; data?: unknown }
}

function messageOf(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim() !== '') return value
  if (Array.isArray(value)) {
    const first = value.find((v) => typeof v === 'string' && v.trim() !== '')
    if (typeof first === 'string') return first
  }
  return undefined
}

export function readApiError(err: unknown): ApiErrorInfo {
  const e = (err ?? {}) as ErrorLike
  const status = typeof e.response?.status === 'number' ? e.response.status : undefined
  const data = e.response?.data && typeof e.response.data === 'object' ? (e.response.data as Record<string, unknown>) : {}
  const payload: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(data)) {
    if (!ENVELOPE_KEYS.has(key)) payload[key] = value
  }
  const code = typeof data.code === 'string' && data.code !== '' ? data.code : undefined
  const message = messageOf(data.message) ?? messageOf(e.message) ?? 'An unexpected error occurred'
  return { status, code, message, payload }
}

/** The few `errorCode` values that are domain codes rather than the HTTP status name. */
export const DOMAIN_ERROR_CODES: readonly string[] = ['BLOCK_CONFLICTS_OPERATOR_DATES', 'NO_CURRENT_AY', 'SCHOOL_ID_MISMATCH', 'PAPER_SITTING_INVALID', 'BLOCK_VERSION_CONFLICT']

/** The domain code: `code`, else an allow-listed `errorCode`, else null. */
export function readDomainCode(err: unknown): string | null {
  const code = readApiError(err).code
  if (code !== undefined) return code
  const data = (err as ErrorLike | null | undefined)?.response?.data
  const errorCode = data && typeof data === 'object' ? (data as Record<string, unknown>).errorCode : undefined
  return typeof errorCode === 'string' && DOMAIN_ERROR_CODES.includes(errorCode) ? errorCode : null
}

export function isCode(err: unknown, ...codes: string[]): boolean {
  const code = readApiError(err).code
  return code !== undefined && codes.includes(code)
}

/** How a request that got no answer is worded. The shell sets the reader's language. */
export type NoAnswer = 'offline' | 'read' | 'write'
let noAnswerWords = (kind: NoAnswer): string =>
  ({
    offline: 'No internet. This needs a connection.',
    read: 'Couldn’t reach EdForge. Check your connection and try again.',
    write: 'No answer came back, so this may have been saved. Check before trying again.',
  })[kind]

export function setNoAnswerWords(words: (kind: NoAnswer) => string): void {
  noAnswerWords = words
}

/** The transport's own words ("Network Error", "timeout of 30000ms exceeded") never reach a screen. */
function inPlainWords(err: unknown): void {
  const e = err as { isAxiosError?: boolean; code?: string; message?: string; response?: unknown; config?: { method?: string } } | null
  if (!e?.isAxiosError || e.response || e.code === 'ERR_CANCELED') return
  const offline = typeof navigator !== 'undefined' && !navigator.onLine
  e.message = noAnswerWords(offline ? 'offline' : isUnansweredWrite(err) ? 'write' : 'read')
}

/**
 * A 403 the hosting in front of the API answered itself: the request never reached the server, so it says
 * nothing about the caller's access. The server's own refusals are JSON; the hosting marks its answer with
 * `x-vercel-mitigated` or sends a web page. The status becomes 503, so every screen reads it as a read or
 * save that failed and can be tried again, never as "not allowed".
 */
export function asHostingFailure<T>(err: T): T {
  inPlainWords(err)
  const response = (err as { response?: { status?: number; data?: unknown; headers?: Record<string, unknown> } } | null)?.response
  if (response?.status !== 403) return err
  const page = typeof response.data === 'string' && response.data.trimStart().startsWith('<')
  if (page || response.headers?.['x-vercel-mitigated']) response.status = 503
  return err
}

/**
 * A 401 while sign-in was out of reach to renew the token: the session still stands, so this is a read or
 * save that did not get through, not a sign-out. 504, so a save keeps its idempotency key: an earlier try
 * under that key may have been taken.
 */
export function asUnreachableSignIn<T>(err: T): T {
  const response = (err as { response?: { status?: number; data?: unknown } }).response
  if (response) Object.assign(response, { status: 504, data: { message: noAnswerWords('read') } })
  return err
}

/** The hosting's browser check answered in the API's place: only a full page load can pass it. */
export function isHostingChallenge(err: unknown): boolean {
  const headers = (err as { response?: { headers?: Record<string, unknown> } } | null)?.response?.headers
  return headers?.['x-vercel-mitigated'] === 'challenge'
}

/** The server refused the caller (HTTP 403): show a role message, not an empty or failed state. */
export function isRefusal(err: unknown): boolean {
  return readApiError(err).status === 403
}

/** A dry run says what a change would do and writes nothing, however it is sent. */
function isDryRun(err: unknown): boolean {
  const { url, params, data } = (err as { config?: { url?: string; params?: { dryRun?: unknown }; data?: unknown } }).config ?? {}
  return String(params?.dryRun) === 'true' || /[?&]dryRun=true\b/.test(url ?? '') || (typeof data === 'string' && /"dryRun":true\b/.test(data))
}

/**
 * A write that was sent and got no answer (a dropped connection or a timeout): the server may or may
 * not have it, so no screen may call it "not saved".
 */
export function isUnansweredWrite(err: unknown): boolean {
  const e = (err ?? {}) as { isAxiosError?: boolean; code?: string; response?: unknown; config?: { method?: string } }
  if (!e.isAxiosError || e.response || e.code === 'ERR_CANCELED' || isDryRun(err)) return false
  return ['post', 'put', 'patch', 'delete'].includes(e.config?.method?.toLowerCase() ?? '')
}

/** A dropped connection, a 5xx, a timeout (408) or a rate limit (429) may pass on a retry; any other 4xx will not. */
export function isTransientError(err: unknown): boolean {
  const status = readApiError(err).status
  return status === undefined || status >= 500 || status === 408 || status === 429
}

/**
 * A React Query `retry` that tries a transient failure up to `times` more times and never retries a refusal,
 * a 429 the client already backed off on twice (S1-12), or the hosting's browser check: asking again cannot
 * pass it and only adds to the traffic that set it off.
 */
export function retryTransient(times: number): (failureCount: number, err: unknown) => boolean {
  return (failureCount, err) => failureCount < times && isTransientError(err) && !isApiBusyError(err) && !isHostingChallenge(err)
}

/**
 * Single-holder writes (current year, default bell schedule, default calendar): the server
 * refuses a write that races another with SINGLE_HOLDER_CONTENDED. Try once more before telling
 * the user.
 */
export async function retrySingleHolder<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write()
  } catch (err) {
    if (isCode(err, 'SINGLE_HOLDER_CONTENDED')) return write()
    throw err
  }
}

/** The copy key for a single-holder refusal, or undefined for any other error. */
export function singleHolderMessageKey(err: unknown): 'holder.contended' | 'holder.tooMany' | undefined {
  const code = readApiError(err).code
  if (code === 'SINGLE_HOLDER_CONTENDED') return 'holder.contended'
  if (code === 'SINGLE_HOLDER_TOO_MANY') return 'holder.tooMany'
  return undefined
}
