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
        const session = await registerSession(userId)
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
