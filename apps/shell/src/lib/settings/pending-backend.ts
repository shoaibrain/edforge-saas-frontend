import { useEffect } from 'react'

/**
 * Settings controls whose server side is not built yet (Platform Core, Wave 3).
 * Each one renders disabled with a "Waiting on the backend" note: it never
 * fakes success and never clicks through to an error. Grep `PENDING_BACKEND`
 * or `<WaitingOnBackend` to find every place to wire when an item lands.
 */
export const PENDING_BACKEND = {
  BA1: 'GET /users/:id/security · mfaEnabled kept in step with Cognito',
  BA2: 'POST /users/:id/mfa/reset · an admin turns off another person’s two-step',
  BA3: 'GET /tenants/:id/settings · lock date and lock holder record',
  BA4: 'PATCH /users/:id · address.district and address.wardNumber',
  BA5: 'POST /users/:id/avatar · profile photo upload',
} as const

export type PendingBackendItem = keyof typeof PENDING_BACKEND

const noted = new Set<PendingBackendItem>()

/** Logs the endpoint a waiting control needs, once per page load. Never a payload. */
export function notePendingBackend(item: PendingBackendItem): void {
  if (noted.has(item)) return
  noted.add(item)
  console.info(`[pending-backend] ${item}: ${PENDING_BACKEND[item]}`)
}

export function usePendingBackend(item: PendingBackendItem): void {
  useEffect(() => notePendingBackend(item), [item])
}

export function resetPendingBackendForTest(): void {
  noted.clear()
}
