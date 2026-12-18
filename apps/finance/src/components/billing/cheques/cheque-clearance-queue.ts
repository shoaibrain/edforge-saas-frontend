/**
 * Marking a cheque cleared goes through the shared save queue (FS-12), so a
 * clearance made offline waits on this device and sends itself.
 *
 * The clearance endpoint takes no idempotency key, but a settled cheque is
 * never settled twice: a resend after a lost answer meets 409
 * CHEQUE_ALREADY_SETTLED, which means the cheque is already settled, so the
 * save is done and the list read again shows how. A bounce never queues: it
 * reverses a receipt and must hear the server (the page disables it offline).
 */
import { enqueueSave, registerSaveHandler } from '@edforge/api-client/save-queue'
import { readApiError } from '@edforge/api-client/errors'
import { setChequeClearance } from '@edforge/finance-services'
import type { Payment } from '@edforge/types'

/** The waiting-saves kind: the Finance extension's Payment clearance (Ed-Fi map). */
export const CHEQUE_CLEARANCE_KIND = 'PaymentClearance'

export interface QueuedClearance {
  schoolId: string
  paymentId: string
}

export async function sendClearance(payload: QueuedClearance): Promise<Payment | null> {
  try {
    return await setChequeClearance(payload.schoolId, payload.paymentId, { outcome: 'cleared' })
  } catch (err) {
    if (readApiError(err).code === 'CHEQUE_ALREADY_SETTLED') return null
    throw err
  }
}

let unregister: (() => void) | null = null

/** Sends what waits as soon as Finance loads, and keeps sending while the app is open. */
export function registerChequeClearances(): void {
  if (unregister) return
  unregister = registerSaveHandler<QueuedClearance, Payment | null>(CHEQUE_CLEARANCE_KIND, { send: (payload) => sendClearance(payload) })
}

/** Tests only. */
export function resetChequeClearancesForTests(): void {
  unregister?.()
  unregister = null
}

/** Keeps one clearance on this device and starts sending it; `label` names the cheque for the sign-out question. */
export function queueClearance(clearance: QueuedClearance, label: string): string {
  registerChequeClearances()
  return enqueueSave<QueuedClearance>({ kind: CHEQUE_CLEARANCE_KIND, payload: clearance, subject: { schoolId: clearance.schoolId, paymentId: clearance.paymentId }, label })
}
