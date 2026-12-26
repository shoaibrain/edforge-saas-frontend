import type { RecordManualPaymentDto } from '@edforge/types'

/**
 * A payment sent for an invoice and not yet known to have been recorded or
 * not. It outlives the drawer and the page, so it can only be sent again
 * under its own key. Session storage keeps it across a reload of the tab.
 */
export interface HeldPayment {
  dto: RecordManualPaymentDto
  key: string
  /** Payments on the invoice before it went out; null when not loaded. */
  paymentIdsBefore: string[] | null
}

const memory = new Map<string, HeldPayment>()
const nameOf = (schoolId: string, invoiceId: string) => `ef.held-payment:${schoolId}:${invoiceId}`

export function readHeldPayment(schoolId: string, invoiceId: string): HeldPayment | null {
  const name = nameOf(schoolId, invoiceId)
  try {
    const stored = sessionStorage.getItem(name)
    return stored ? (JSON.parse(stored) as HeldPayment) : null
  } catch {
    return memory.get(name) ?? null
  }
}

export function holdPayment(schoolId: string, invoiceId: string, held: HeldPayment): void {
  const name = nameOf(schoolId, invoiceId)
  memory.set(name, held)
  try {
    sessionStorage.setItem(name, JSON.stringify(held))
  } catch {
    // Storage refused: the copy in memory still covers closing the drawer.
  }
}

export function releaseHeldPayment(schoolId: string, invoiceId: string): void {
  const name = nameOf(schoolId, invoiceId)
  memory.delete(name)
  try {
    sessionStorage.removeItem(name)
  } catch {
    // Nothing was stored.
  }
}
