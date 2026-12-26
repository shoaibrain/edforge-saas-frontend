/**
 * The hosting can answer an API call with its own browser check (403 with `x-vercel-mitigated: challenge`).
 * A background request cannot pass it, so each client says it happened and the shell decides how to recover.
 * Nothing here sends a request again.
 */
import type { AxiosInstance, InternalAxiosRequestConfig } from 'axios'
import { asHostingFailure, isHostingChallenge } from './errors'

export const HOSTING_CHALLENGE_EVENT = 'edforge:hosting-challenge'

export interface HostingChallengeDetail {
  /** The refused request was a save: it did not reach the server. */
  write: boolean
}

type Tracked = InternalAxiosRequestConfig & { edforgeWrite?: boolean }

const READS = new Set(['get', 'head', 'options'])
// Each module can bundle its own copy of this package; they count into one place.
const counter = globalThis as typeof globalThis & { __edforgeWritesInFlight?: number }

/** Saves sent from any client and not yet answered: a page must not reload itself over one. */
export function writesInFlight(): number {
  return counter.__edforgeWritesInFlight ?? 0
}

function settle(config: Tracked | undefined): void {
  if (!config?.edforgeWrite) return
  config.edforgeWrite = false
  counter.__edforgeWritesInFlight = writesInFlight() - 1
}

/** Install before the client's own response handlers, so none of them reads a hosting answer as a refusal. */
export function installHostingGuard(instance: AxiosInstance): void {
  instance.interceptors.request.use((config: Tracked) => {
    if (!READS.has((config.method ?? 'get').toLowerCase())) {
      config.edforgeWrite = true
      counter.__edforgeWritesInFlight = writesInFlight() + 1
    }
    return config
  })
  instance.interceptors.response.use(
    (response) => {
      settle(response.config as Tracked)
      return response
    },
    (error) => {
      const config = error?.config as Tracked | undefined
      const write = !READS.has((config?.method ?? 'get').toLowerCase())
      settle(config)
      asHostingFailure(error)
      if (isHostingChallenge(error) && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent<HostingChallengeDetail>(HOSTING_CHALLENGE_EVENT, { detail: { write } }))
      }
      return Promise.reject(error)
    },
  )
}
