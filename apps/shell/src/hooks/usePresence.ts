/**
 * Presence hooks:
 * - `usePresenceTick`: one shared 30 s interval for the whole app so relative
 *   "Online now" / "Last seen N min ago" labels stay fresh without per-row timers.
 * - `usePresenceHeartbeat`: beats `PUT /users/me?view=presence` every 90 s only
 *   while `document.visibilityState === 'visible'`. Stops permanently for the
 *   session if the backend returns 403/404 (not deployed yet) or `hidePresence` is on.
 */
import { useEffect, useSyncExternalStore } from 'react'
import { readApiError } from '@edforge/api-client/errors'
import { apiPut } from '@/lib/api'

const TICK_MS = 30_000
const HEARTBEAT_MS = 90_000

let currentTick = Date.now()
let tickTimer: ReturnType<typeof setInterval> | null = null
const listeners = new Set<() => void>()

function subscribeTick(cb: () => void) {
  listeners.add(cb)
  if (tickTimer === null && listeners.size > 0) {
    tickTimer = setInterval(() => {
      currentTick = Date.now()
      for (const fn of listeners) fn()
    }, TICK_MS)
  }
  return () => {
    listeners.delete(cb)
    if (listeners.size === 0 && tickTimer !== null) {
      clearInterval(tickTimer)
      tickTimer = null
    }
  }
}

export function usePresenceTick(): number {
  return useSyncExternalStore(subscribeTick, () => currentTick, () => currentTick)
}

let heartbeatDisabled = false

/**
 * One presence PUT at a time, shared by every beat that asks while it is in
 * flight. StrictMode runs the effect twice on mount, so without this every
 * page load sent two heartbeats.
 */
let inFlightBeat: Promise<unknown> | null = null

function putPresenceOnce(): Promise<unknown> {
  if (inFlightBeat) return inFlightBeat
  const promise = apiPut('/users/me?view=presence', {}, { meta: { gracefulDegradation: true } }).finally(() => {
    if (inFlightBeat === promise) inFlightBeat = null
  })
  inFlightBeat = promise
  return promise
}

export function resetPresenceHeartbeatForTest(): void {
  heartbeatDisabled = false
  inFlightBeat = null
}

export function usePresenceHeartbeat(enabled: boolean, hidePresence = false): void {
  useEffect(() => {
    if (!enabled || hidePresence || heartbeatDisabled) return
    if (typeof document === 'undefined') return

    let timer: ReturnType<typeof setInterval> | null = null
    let cancelled = false

    const beat = async () => {
      if (cancelled || heartbeatDisabled || document.visibilityState !== 'visible') return
      try {
        await putPresenceOnce()
      } catch (err) {
        const status = readApiError(err).status
        if (status === 403 || status === 404) {
          heartbeatDisabled = true
          if (timer !== null) {
            clearInterval(timer)
            timer = null
          }
        }
      }
    }

    const start = () => {
      if (heartbeatDisabled || document.visibilityState !== 'visible') return
      void beat()
      if (timer === null) {
        timer = setInterval(() => void beat(), HEARTBEAT_MS)
      }
    }

    const stop = () => {
      if (timer !== null) {
        clearInterval(timer)
        timer = null
      }
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') start()
      else stop()
    }

    if (document.visibilityState === 'visible') start()
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      cancelled = true
      stop()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled, hidePresence])
}
