/**
 * The API is throttling (429, edforge#1599 has no server fix yet): a read is
 * tried again after the server's `Retry-After`, at most twice, with a little
 * jitter so a page's reads do not all come back at once. A write is never
 * sent twice on its own. When a read runs out of tries, or a write is
 * throttled, the app says so honestly: "EdForge is busy — try again in a
 * moment" (the shell shows it on the `edforge:api-busy` window event, so a
 * remote with its own copy of this client reaches it too).
 */
import type { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios'
import { isHostingChallenge } from './errors'

export const RATE_LIMIT_MAX_RETRIES = 2
/** No `Retry-After`: wait a second. */
const DEFAULT_WAIT_MS = 1000
/** Never hold a read longer than this, whatever the header says. */
const MAX_WAIT_MS = 10_000
/** The i18n key (common namespace) the shell shows. */
export const BUSY_MESSAGE_KEY = 'apiBusy'
export const API_BUSY_EVENT = 'edforge:api-busy'

const READS = new Set(['get', 'head', 'options'])

/** `Retry-After` in milliseconds: delta-seconds or an HTTP date; a second when absent or unreadable. */
export function retryAfterMs(header: unknown, now = Date.now()): number {
  const raw = Array.isArray(header) ? header[0] : header
  if (raw == null || raw === '') return DEFAULT_WAIT_MS
  const text = String(raw).trim()
  const ms = /^\d+(\.\d+)?$/.test(text) ? Number(text) * 1000 : Date.parse(text) - now
  if (!Number.isFinite(ms)) return DEFAULT_WAIT_MS
  return Math.min(MAX_WAIT_MS, Math.max(0, ms))
}

/** True once a 429 has been given up on (a read out of tries, or a write). */
export function isApiBusyError(err: unknown): boolean {
  return (err as { edforgeBusy?: boolean } | null)?.edforgeBusy === true
}

export interface RateLimitOptions {
  maxRetries?: number
  sleep?: (ms: number) => Promise<void>
  random?: () => number
  onBusy?: (err: AxiosError) => void
}

type RetriedConfig = InternalAxiosRequestConfig & { rateLimitRetries?: number }

function announceBusy(err: AxiosError): void {
  if (typeof window === 'undefined') return
  try {
    window.dispatchEvent(new CustomEvent(API_BUSY_EVENT, { detail: { method: err.config?.method, url: err.config?.url } }))
  } catch {
    // no window events (tests without a DOM)
  }
}

const installed = new WeakSet<AxiosInstance>()

export function installRateLimitBackoff(instance: AxiosInstance, opts: RateLimitOptions = {}): void {
  if (installed.has(instance)) return
  installed.add(instance)
  const maxRetries = opts.maxRetries ?? RATE_LIMIT_MAX_RETRIES
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))
  const random = opts.random ?? Math.random
  const onBusy = opts.onBusy ?? announceBusy

  instance.interceptors.response.use(
    (response) => response,
    async (error: AxiosError) => {
      const config = error.config as RetriedConfig | undefined
      // The hosting's browser check can also answer 429; waiting does not clear it (hosting-guard).
      if (error.response?.status !== 429 || !config || isHostingChallenge(error)) return Promise.reject(error)
      const tries = config.rateLimitRetries ?? 0
      const read = READS.has((config.method ?? 'get').toLowerCase())
      if (read && tries < maxRetries && !config.signal?.aborted) {
        const wait = retryAfterMs(error.response.headers?.['retry-after'])
        // Up to a quarter more, so the page's throttled reads spread out.
        await sleep(Math.round(wait + wait * 0.25 * random()))
        if (!config.signal?.aborted) {
          config.rateLimitRetries = tries + 1
          return instance.request(config)
        }
      }
      Object.assign(error, { edforgeBusy: true })
      onBusy(error)
      return Promise.reject(error)
    },
  )
}
