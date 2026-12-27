/**
 * Who may do, ask for or approve each money action in Finance (design 2.0,
 * modules/finance.md section 1, rulings R-9, 20:30 and 20:56 of 23 Dec, RULINGS-build).
 *
 * The school's principal approves anything that lowers what a family owes or
 * reverses a payment, and the tenant admin acts alone like the principal (owner
 * rule, 24 Dec). The accountant asks. The vice principal reads Finance and acts
 * on no money, reminders included (RULINGS-build 4 and d).
 *
 * The server does not enforce all of this yet (edforge #2357, Q86 on #2200):
 * every `ask` and `approve` stays off in the pages until `APPROVALS_LIVE`.
 *
 * Who is the principal comes from @edforge/abac (`personasAt` at one school),
 * and the five money requests agree with its `isMoneyApprover` and
 * `canProposeMoney` (held together by a test).
 */
import { personasAt, type Persona } from '@edforge/abac'
import type { UserIdentity } from '@edforge/types'

export type FinancePersona = 'admin' | 'principal' | 'vice-principal' | 'accountant' | 'parent'

/**
 * - `none`: no button, and the page that holds only this action is access denied.
 * - `do`: the person does it.
 * - `ask`: the person sends a request that waits for the principal.
 * - `approve`: the person decides requests (Approve, Decline) and never asks.
 * - `approve-or-do`: approves requests, and may also do it with nobody asking.
 */
export type MoneyRight = 'none' | 'do' | 'ask' | 'approve' | 'approve-or-do'

export type MoneyAction =
  | 'take-payment'
  | 'take-payment-from-family-record'
  | 'void-payment-same-day'
  | 'void-payment-after-close'
  | 'refund'
  | 'credit-note'
  | 'void-invoice'
  | 'fix-billed-twice'
  | 'payment-plan'
  | 'bill-students'
  | 'remind-from-accounts'
  | 'remind-from-family-record'
  | 'mark-check'
  | 'fee-setup'
  | 'pay-online'

const STAFF_ROW = (admin: MoneyRight, accountant: MoneyRight, principal: MoneyRight, vp: MoneyRight): Record<FinancePersona, MoneyRight> => ({
  admin,
  accountant,
  principal,
  'vice-principal': vp,
  parent: 'none',
})

const TABLE: Record<MoneyAction, Record<FinancePersona, MoneyRight>> = {
  // 20:30 ruling: dock.json takes the vice principal off Payment create.
  'take-payment': STAFF_ROW('do', 'do', 'do', 'none'),
  // R-9: the principal and the vice principal take payments at the counter, not from the record.
  'take-payment-from-family-record': STAFF_ROW('do', 'do', 'none', 'none'),
  'void-payment-same-day': STAFF_ROW('do', 'do', 'do', 'none'),
  'void-payment-after-close': STAFF_ROW('approve', 'ask', 'approve', 'none'),
  refund: STAFF_ROW('approve-or-do', 'ask', 'approve-or-do', 'none'),
  'credit-note': STAFF_ROW('approve-or-do', 'ask', 'approve-or-do', 'none'),
  'void-invoice': STAFF_ROW('approve', 'ask', 'approve', 'none'),
  'fix-billed-twice': STAFF_ROW('approve', 'ask', 'approve', 'none'),
  // 20:56 ruling: the vice principal is off Set up a payment plan, read view included.
  'payment-plan': STAFF_ROW('approve-or-do', 'ask', 'approve-or-do', 'none'),
  // R-9: the vice principal does not bill students.
  'bill-students': STAFF_ROW('do', 'do', 'do', 'none'),
  'remind-from-accounts': STAFF_ROW('do', 'do', 'do', 'none'),
  // R-9: the vice principal reads the family record with no jobs.
  'remind-from-family-record': STAFF_ROW('do', 'do', 'do', 'none'),
  'mark-check': STAFF_ROW('do', 'do', 'do', 'none'),
  'fee-setup': STAFF_ROW('do', 'do', 'do', 'none'),
  'pay-online': { admin: 'none', accountant: 'none', principal: 'none', 'vice-principal': 'none', parent: 'do' },
}

const FINANCE_PERSONAS: readonly FinancePersona[] = ['admin', 'principal', 'vice-principal', 'accountant', 'parent']

export const isFinancePersona = (p: Persona): p is FinancePersona => (FINANCE_PERSONAS as readonly string[]).includes(p)

type Who = Pick<UserIdentity, 'globalRole' | 'assignments' | 'schoolRoles'> | null | undefined

/** The Finance personas the user holds at this school; a principal elsewhere is not this school's principal. */
export function financePersonasAt(user: Who, schoolId: string | null | undefined): FinancePersona[] {
  return personasAt(user, schoolId).filter(isFinancePersona)
}

/** The right the user has at this school. */
export function moneyRightAt(user: Who, schoolId: string | null | undefined, action: MoneyAction): MoneyRight {
  return moneyRight(financePersonasAt(user, schoolId), action)
}

const STRENGTH: Record<MoneyRight, number> = { none: 0, ask: 1, do: 2, approve: 3, 'approve-or-do': 4 }

/**
 * The right a person has, holding one or more personas at the school. The
 * strongest wins, so a principal who is also the accountant approves and is
 * never offered a request to themselves.
 */
export function moneyRight(personas: readonly FinancePersona[], action: MoneyAction): MoneyRight {
  let best: MoneyRight = 'none'
  for (const p of personas) {
    const r = TABLE[action][p]
    if (STRENGTH[r] > STRENGTH[best]) best = r
  }
  return best
}

export type Reversal = 'void-payment-same-day' | 'void-payment-after-close' | 'refund'

/**
 * Voiding and refunding as the server holds them now. Without the school's money
 * rule (`finMoneyApprovals` off) it refuses the admin neither, on any day.
 */
export function reversalRight(personas: readonly FinancePersona[], action: Reversal, rulesOn: boolean): MoneyRight {
  if (!rulesOn && personas.includes('admin')) return 'do'
  return moneyRight(personas, action)
}

/** The person can start the action themselves, directly or as a request. */
export function canStart(right: MoneyRight): boolean {
  return right === 'do' || right === 'ask' || right === 'approve-or-do'
}

/** The person decides requests: Approve and Decline. */
export function decides(right: MoneyRight): boolean {
  return right === 'approve' || right === 'approve-or-do'
}

/**
 * Whether the server enforces principal-only approval and has request routes
 * for credit notes, invoice voids and plans (edforge #2357). Until it does, an
 * `ask` or `approve` path is not offered: the page never fakes a request.
 */
export const APPROVALS_LIVE = false

/** The action is offered now: a `do` always is; an ask or an approval only once the server holds the rule. */
export function offeredNow(right: MoneyRight, approvalsLive: boolean = APPROVALS_LIVE): boolean {
  if (right === 'none') return false
  if (right === 'do') return true
  return approvalsLive
}

/**
 * Billed twice shows only to roles that can reverse money (ruling R-5): the
 * vice principal sees neither the preset nor its count.
 */
export function seesBilledTwice(personas: readonly FinancePersona[]): boolean {
  return moneyRight(personas, 'fix-billed-twice') !== 'none'
}

export type ExtraMoneyChoice = 'credit' | 'change' | 'refund' | 'ask-refund'

/**
 * Where money over the ticked bills can go at the counter. Cash can come back
 * as change; a check, card, Apple Pay or bank transfer has already arrived in
 * full, so it becomes credit or a refund, and a refund follows the money rule.
 * Only someone who takes payments gets a choice. Asking the principal for the
 * refund waits until the server holds requests; the principal's own refund
 * does not.
 */
export function extraMoneyChoices(
  personas: readonly FinancePersona[],
  cash: boolean,
  approvalsLive: boolean = APPROVALS_LIVE,
): ExtraMoneyChoice[] {
  const out: ExtraMoneyChoice[] = []
  if (moneyRight(personas, 'take-payment') !== 'do') return out
  const refund = moneyRight(personas, 'refund')
  out.push('credit')
  if (cash) {
    out.push('change')
    return out
  }
  if (decides(refund)) out.push('refund')
  else if (refund === 'ask' && approvalsLive) out.push('ask-refund')
  return out
}
