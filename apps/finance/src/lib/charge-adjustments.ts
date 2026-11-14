/**
 * Charge adjustments (refund "price reduced", "Adjust charge") are behind the
 * server flag FINANCE_CHARGE_ADJUSTMENTS_ENABLED, which the API does not
 * expose. The UI offers them only when this build sets
 * PUBLIC_FINANCE_CHARGE_ADJUSTMENTS=true, and stops offering them for the
 * rest of the session once the server answers 404 CHARGE_ADJUSTMENTS_DISABLED.
 */

import { useSyncExternalStore } from 'react'

let serverDisabled = false
const listeners = new Set<() => void>()

function buildEnabled(): boolean {
  return import.meta.env.PUBLIC_FINANCE_CHARGE_ADJUSTMENTS === 'true'
}

export function chargeAdjustmentsEnabled(): boolean {
  return buildEnabled() && !serverDisabled
}

export function markChargeAdjustmentsDisabled(): void {
  if (serverDisabled) return
  serverDisabled = true
  listeners.forEach((l) => l())
}

/** Test seam: forget what the server said. */
export function resetChargeAdjustmentsForTests(): void {
  serverDisabled = false
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useChargeAdjustmentsEnabled(): boolean {
  return useSyncExternalStore(subscribe, chargeAdjustmentsEnabled, chargeAdjustmentsEnabled)
}
