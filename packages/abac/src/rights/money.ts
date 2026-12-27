/**
 * The money rule (R-9, the owner's rules of 17 and 24 Dec): the school's
 * principal approves anything that lowers what a family owes or reverses a
 * payment, and the tenant admin acts alone like the principal. The accountant
 * asks; the vice principal is the principal's lens without money and proposes
 * nothing (ruling 20:56, 23 Dec: off Set up a payment plan).
 *
 * The server holds the same rule where the school's money rules are on
 * (`finMoneyApprovals`): it never refuses a TenantAdmin and records that
 * nobody else saw the change.
 */

import type { UserIdentity } from '@edforge/types'
import { personasAt, rolesAt, type Persona } from './personas'

export type MoneyRequest = 'credit-note' | 'refund' | 'invoice-void' | 'payment-void-after-close' | 'payment-plan'

export const MONEY_REQUESTS: readonly MoneyRequest[] = ['credit-note', 'refund', 'invoice-void', 'payment-void-after-close', 'payment-plan']

const PROPOSERS: readonly Persona[] = ['accountant']

type Who = Pick<UserIdentity, 'globalRole' | 'assignments' | 'schoolRoles'> | null | undefined

/** Approves (and declines) every money request at the school: its principal, or the tenant admin. */
export function isMoneyApprover(user: Who, schoolId: string | null | undefined): boolean {
  if (!user || !schoolId) return false
  return rolesAt(user, schoolId).includes('Principal') || personasAt(user, schoolId).includes('admin')
}

/** May send this kind of request to the principal. Whoever approves never asks. */
export function canProposeMoney(user: Who, schoolId: string | null | undefined, _request: MoneyRequest): boolean {
  if (isMoneyApprover(user, schoolId)) return false
  const held = personasAt(user, schoolId)
  return PROPOSERS.some((p) => held.includes(p))
}

/** A same-day payment void, before the day's close, needs nobody's approval; after the close it is a request. */
export function paymentVoidNeedsApproval(paidOn: string, dayClosed: boolean, today: string): boolean {
  return paidOn !== today || dayClosed
}

/** Sees the money group among the approvals: the principal and the admin, who both decide. */
export const seesMoneyApprovals = (personas: readonly Persona[]): boolean => personas.includes('principal') || personas.includes('admin')
