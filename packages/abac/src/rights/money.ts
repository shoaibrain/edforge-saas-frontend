/**
 * The money rule (R-9, the owner's 17 Dec rule): the principal alone approves
 * anything that lowers what a family owes or reverses a payment. The admin and
 * the accountant ask; the vice principal is the principal's lens without
 * money and proposes nothing (ruling 20:56, 23 Dec: off Set up a payment plan). A TenantAdmin approves
 * only where they also hold Principal at the school.
 *
 * The server does not apply all of this yet: edforge #2357 (and Q86 on #2200).
 * Until it does, the UI is the stricter side.
 */

import type { UserIdentity } from '@edforge/types'
import { personasAt, rolesAt, type Persona } from './personas'

export type MoneyRequest = 'credit-note' | 'refund' | 'invoice-void' | 'payment-void-after-close' | 'payment-plan'

export const MONEY_REQUESTS: readonly MoneyRequest[] = ['credit-note', 'refund', 'invoice-void', 'payment-void-after-close', 'payment-plan']

const PROPOSERS: Record<MoneyRequest, readonly Persona[]> = {
  'credit-note': ['admin', 'accountant'],
  refund: ['admin', 'accountant'],
  'invoice-void': ['admin', 'accountant'],
  'payment-void-after-close': ['admin', 'accountant'],
  'payment-plan': ['admin', 'accountant'],
}

type Who = Pick<UserIdentity, 'globalRole' | 'assignments' | 'schoolRoles'> | null | undefined

/** Approves (and declines) every money request at the school: its principal, nobody else. */
export function isMoneyApprover(user: Who, schoolId: string | null | undefined): boolean {
  if (!user || !schoolId) return false
  return rolesAt(user, schoolId).includes('Principal')
}

/** May send this kind of request to the principal. The principal approves rather than asks. */
export function canProposeMoney(user: Who, schoolId: string | null | undefined, request: MoneyRequest): boolean {
  if (isMoneyApprover(user, schoolId)) return false
  const held = personasAt(user, schoolId)
  return PROPOSERS[request].some((p) => held.includes(p))
}

/** A same-day payment void, before the day's close, needs nobody's approval; after the close it is a request. */
export function paymentVoidNeedsApproval(paidOn: string, dayClosed: boolean, today: string): boolean {
  return paidOn !== today || dayClosed
}

/** Sees the money group among the approvals: the principal, who decides, and the admin, who only reads it. */
export const seesMoneyApprovals = (personas: readonly Persona[]): boolean => personas.includes('principal') || personas.includes('admin')
