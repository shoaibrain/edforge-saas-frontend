/**
 * The offline counter (F-5b): a cash or cheque payment taken with no network
 * is kept on this device by the shared save queue and sent by itself when the
 * connection comes back.
 *
 * The queue's mutationId is the payment's `idempotencyKey`, unchanged on every
 * retry (reconnect, reload, sign-out's Send now), so the server records it
 * once (`POST …/payments/manual` replays a known key). Only the person's own
 * Send again of a refused payment is a new payment with a new key.
 */
import { enqueueSave, registerSaveHandler } from '@edforge/api-client/save-queue'
import { recordManualPayment } from '@edforge/finance-services'
import type { Payment, RecordManualPaymentDto } from '@edforge/types'
import type { ManualMethod } from '../../../lib/finance'

/** The waiting-saves kind: the Finance extension's Payment (Ed-Fi map). */
export const OFFLINE_PAYMENT_KIND = 'Payment'

/** Money that needs no network to be handed over: cash, and a cheque that clears later. */
const QUEUEABLE_METHODS = ['cash', 'cheque'] as const satisfies readonly ManualMethod[]

export function isQueueable(method: ManualMethod): boolean {
  return (QUEUEABLE_METHODS as readonly string[]).includes(method)
}

export interface OfflinePayment {
  schoolId: string
  /** The request as the counter built it; the key is added when it is sent. */
  dto: Omit<RecordManualPaymentDto, 'idempotencyKey'>
}

/** What the counter's "Waiting to send" row shows, kept beside the save. */
interface OfflinePaymentSubject extends Record<string, string> {
  schoolId: string
  studentId: string
  amount: string
  method: string
  /** When it was taken on this device, ISO. */
  takenAt: string
}

const offlinePaymentHandler = {
  send: (payload: OfflinePayment, mutationId: string): Promise<Payment> =>
    recordManualPayment(payload.schoolId, { ...payload.dto, idempotencyKey: mutationId } as RecordManualPaymentDto),
}

let unregister: (() => void) | null = null

/** Sends what waits as soon as Finance loads, and keeps sending while the app is open. */
export function registerOfflinePayments(): void {
  if (unregister) return
  unregister = registerSaveHandler<OfflinePayment, Payment>(OFFLINE_PAYMENT_KIND, offlinePaymentHandler)
}

/** Tests only. */
export function resetOfflinePaymentsForTests(): void {
  unregister?.()
  unregister = null
}

/** Keeps one payment request on this device; returns the save's id for its row. */
export function queuePayment(payment: OfflinePayment, subject: OfflinePaymentSubject, label: string): string {
  registerOfflinePayments()
  return enqueueSave<OfflinePayment>({ kind: OFFLINE_PAYMENT_KIND, payload: payment, subject, label })
}
