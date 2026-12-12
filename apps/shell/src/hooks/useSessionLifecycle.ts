import { useEffect } from 'react'

import { useAuthStore } from '@/stores/auth.store'
import { registerSession, touchSession } from '@/services/users.service'

/** How often to rebind the session to the current access token (SR.3). */
const HEARTBEAT_INTERVAL_MS = 5 * 60 * 1000

/** Waits before each retry of a failed register: a sign-in without a row cannot be revoked. */
export const REGISTER_RETRY_DELAYS_MS = [1000, 3000, 9000] as const

/** No answer, a timeout, rate limiting or a server error may pass; any other refusal will not. */
function worthRetrying(err: unknown): boolean {
  const status = (err as { response?: { status?: number } } | null)?.response?.status
  return status === undefined || status === 408 || status === 429 || status >= 500
}

/**
 * One register request per sign-in, shared by every mount that asks for it at
 * the same moment. React's StrictMode runs an effect twice on mount, so without
 * this a single sign-in registered two session rows (and every route paid an
 * extra POST). The request is forgotten as soon as it settles, so a retry is a
 * real new request.
 */
let inFlight: { userId: string; promise: Promise<Awaited<ReturnType<typeof registerSession>>> } | null = null

function registerOnce(userId: string): Promise<Awaited<ReturnType<typeof registerSession>>> {
  if (inFlight?.userId === userId) return inFlight.promise
  const promise = registerSession(userId).finally(() => {
    if (inFlight?.promise === promise) inFlight = null
  })
  inFlight = { userId, promise }
  return promise
}

/** Forget the shared register request between tests. */
export function resetRegisterOnce(): void {
  inFlight = null
}

/**
 * Registers the caller's session after sign-in (SR.1) and keeps it fresh with a
 * periodic heartbeat that rebinds the row to the current access token after a
 * silent Cognito refresh (SR.3). Mount once inside the authenticated shell.
 *
 * The session id goes to the auth store so sign-out can end this row. Session
 * tracking must never break the app: a failed register is retried with backoff
 * and then dropped. A revoked or expired session surfaces through the api
 * client's global 401 interceptor (which signs the user out), not here.
 */
export function useSessionLifecycle(): void {
  const userId = useAuthStore((s) => s.user?.id)
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated)

  useEffect(() => {
    const { setSessionId } = useAuthStore.getState()
    if (!isAuthenticated || !userId) {
      setSessionId(null)
      return
    }

    let cancelled = false
    let retry: ReturnType<typeof setTimeout> | undefined
    let heartbeat: ReturnType<typeof setInterval> | undefined

    const beat = async () => {
      const sessionId = useAuthStore.getState().sessionId
      if (!sessionId) return
      try {
        await touchSession(userId, sessionId)
      } catch {
        // best-effort; 401s are handled by the api interceptor
      }
    }

    const register = async (attempt: number) => {
      try {
        const session = await registerOnce(userId)
        if (cancelled) return
        setSessionId(session.sessionId)
        heartbeat = setInterval(beat, HEARTBEAT_INTERVAL_MS)
      } catch (err) {
        if (cancelled) return
        const delay = REGISTER_RETRY_DELAYS_MS[attempt]
        if (delay !== undefined && worthRetrying(err)) {
          retry = setTimeout(() => void register(attempt + 1), delay)
        }
      }
    }

    void register(0)

    return () => {
      cancelled = true
      clearTimeout(retry)
      clearInterval(heartbeat)
    }
  }, [userId, isAuthenticated])
}
