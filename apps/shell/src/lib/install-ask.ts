/**
 * The ask to add EdForge to the Home Screen (design `navigation/install`): from
 * a person's second visit, on Today, and never again once it is closed or done.
 * Kept on the device.
 */
import { useState, useSyncExternalStore } from 'react'

const VISIT_COUNT_KEY = 'edforge:pwa-install-visits'
const DISMISSED_KEY = 'edforge:pwa-install-dismissed'

let visitRecorded = false
let dismissedHere = false
const subscribers = new Set<() => void>()

function readVisits(): number {
  try {
    const parsed = Number.parseInt(window.localStorage.getItem(VISIT_COUNT_KEY) ?? '', 10)
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  } catch {
    return 0
  }
}

/** One visit per load of the app, however often Today is opened in it. */
function recordVisitOnce(): number {
  if (visitRecorded) return readVisits()
  visitRecorded = true
  const next = readVisits() + 1
  try {
    window.localStorage.setItem(VISIT_COUNT_KEY, String(next))
  } catch {
    // Storage is full or blocked: the ask stays a first visit.
  }
  return next
}

function isDismissed(): boolean {
  if (dismissedHere) return true
  try {
    return window.localStorage.getItem(DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

export function dismissInstallAsk(): void {
  dismissedHere = true
  try {
    window.localStorage.setItem(DISMISSED_KEY, '1')
  } catch {
    // Storage is blocked: the ask stays closed until the app loads again.
  }
  subscribers.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  subscribers.add(notify)
  return () => {
    subscribers.delete(notify)
  }
}

export function useInstallAsk(): boolean {
  const [visits] = useState(() => (typeof window === 'undefined' ? 0 : recordVisitOnce()))
  const dismissed = useSyncExternalStore(subscribe, isDismissed, () => true)
  return visits >= 2 && !dismissed
}

export function resetInstallAskForTests(): void {
  visitRecorded = false
  dismissedHere = false
}
