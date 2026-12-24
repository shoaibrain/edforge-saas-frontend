/**
 * True once the person has touched, typed or moved. What the frame reads only
 * for a figure waits for that, so loading a page never pays for it; a figure
 * already in the cache is drawn at once. The mocked capture build reads
 * straight away, so the design check sees what a person sees after that.
 */
import { useSyncExternalStore } from 'react'
import { isSampleCapture } from '@edforge/abac'
import { useAuthStore } from '../stores/auth.store'

const EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const
const listeners = new Set<() => void>()
let used = false

const detach = () => EVENTS.forEach((name) => window.removeEventListener(name, onUse, true))
function onUse() {
  used = true
  detach()
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!used) EVENTS.forEach((name) => window.addEventListener(name, onUse, { capture: true, passive: true }))
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) detach()
  }
}

export function useAfterFirstUse(): boolean {
  const seen = useSyncExternalStore(subscribe, () => used)
  return seen || isSampleCapture(() => useAuthStore.getState().user?.tenantId)
}
