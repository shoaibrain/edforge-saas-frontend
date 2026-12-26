/**
 * One way for every payment form to keep a payment whose answer never came.
 * The request and its key are held from before it is sent until it is known
 * to have been recorded or not, so leaving the page or reloading can only
 * send the same payment again under the same key. Session storage, per
 * school: what the request itself carries, ids and no names.
 */
import { useMemo, useSyncExternalStore } from 'react'
import type { RecordManualPaymentDto } from '@edforge/types'
import { extractApiErrorCode } from './api-validation-errors'

export interface HeldPayment {
  dto: RecordManualPaymentDto
  key: string
  from: 'drawer' | 'counter'
  /** Students whose money this is, so their next payment waits for it. */
  students: string[]
  /** Drawer: payments on the invoice before it went out; null when not loaded. */
  paymentIdsBefore?: string[] | null
}

const memory = new Map<string, string>()
const listeners = new Set<() => void>()
const nameOf = (schoolId: string) => `ef.held-payments:${schoolId}`

function raw(schoolId: string): string {
  const name = nameOf(schoolId)
  try {
    return sessionStorage.getItem(name) ?? ''
  } catch {
    return memory.get(name) ?? ''
  }
}

const parse = (stored: string): HeldPayment[] => {
  try {
    return stored ? (JSON.parse(stored) as HeldPayment[]) : []
  } catch {
    return []
  }
}

function write(schoolId: string, list: HeldPayment[]): void {
  const name = nameOf(schoolId)
  const stored = list.length ? JSON.stringify(list) : ''
  memory.set(name, stored)
  try {
    if (stored) sessionStorage.setItem(name, stored)
    else sessionStorage.removeItem(name)
  } catch {
    // Storage refused: the copy in memory still covers leaving the page.
  }
  listeners.forEach((l) => l())
}

export const heldPayments = (schoolId: string): HeldPayment[] => parse(raw(schoolId))

export const holdPayment = (schoolId: string, held: HeldPayment): void =>
  write(schoolId, [...heldPayments(schoolId).filter((h) => h.key !== held.key), held])

export const releasePayment = (schoolId: string, key: string): void =>
  write(schoolId, heldPayments(schoolId).filter((h) => h.key !== key))

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useHeldPayments(schoolId: string): HeldPayment[] {
  const stored = useSyncExternalStore(subscribe, () => raw(schoolId))
  return useMemo(() => parse(stored), [stored])
}

/**
 * True when a failed request may still have been recorded: no answer, a server
 * fault, or the first try still running. For a payment already in doubt, a
 * refusal that never reached the payment (signed out, not allowed, too many
 * requests) settles nothing either.
 */
export function mayHaveRecorded(err: unknown, inDoubt: boolean): boolean {
  const status = (err as { response?: { status?: number } } | null | undefined)?.response?.status
  if (extractApiErrorCode(err) === 'IDEMPOTENCY_REQUEST_IN_FLIGHT') return true
  if (status === undefined || status >= 500) return true
  return inDoubt && [401, 403, 408, 429].includes(status)
}
