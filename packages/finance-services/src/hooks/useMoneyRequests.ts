/**
 * Money that waits for the principal: a credit note, voiding an invoice or an
 * earlier day's payment, a payment plan, a returned check, and a new or larger
 * discount (edforge #2357). The office asks, the principal decides, and nothing
 * a family owes changes until then. Refunds keep their own request (`useRefundRequests`). Who may ask or decide is
 * `usePersonas` in @edforge/abac; the server checks again.
 *
 * The server gets the requests in its next release, behind the school switch
 * `finMoneyApprovals`. Until both are there `useMoneyRequests` says `off`: show
 * no request and no job that asks for one.
 *
 * The types marked "copy" are the one local copy of edforge PR 2469 at
 * 0893127c71d154dbf662eec31461caef668ae270. `unpublished-types.test.ts` fails
 * when @aibrains/shared-types has them: import those and delete these.
 */
import { useState } from 'react'
import type { CreateCreditNoteDto, CreateDiscountRuleDto, CreateInstalmentPlanDto, FinanceApprovalItem, FinanceApprovalsResponse, InstalmentPlanView, UpdateDiscountRuleDto } from '@aibrains/shared-types'
import { apiGet, apiPost } from '@edforge/api-client'
import { given, metaFor, seg, useKindPages, useKindRead, useKindWrite, type Access, type Id, type ListPage } from '@edforge/api-client/hooks'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import type { CreditNoteReasonCode } from './useCreditNoteReasons'
import { creditNoteKeys } from './useCreditNotes'
import { discountRuleKeys } from './useDiscountRules'
import { ledgerAuditKeys } from './useLedgerAudit'
import { paymentKeys } from './usePayments'

/** Copy. */
export type MoneyRequestKind = 'credit_note' | 'invoice_void' | 'payment_void' | 'instalment_plan' | 'cheque_bounce' | 'discount_rule' | 'discount_rule_change'
/** Copy. `approving` lasts while an approval is being carried out. */
export type MoneyRequestStatus = 'pending' | 'approving' | 'approved' | 'declined' | 'withdrawn'

/** Copy. */
export interface MoneyRequestRecord {
  id: string
  schoolId: string
  kind: MoneyRequestKind
  status: MoneyRequestStatus
  reason: string
  /** The payment, what the invoice still asks, the plan's total, or a fixed discount's value. 0 for a percentage discount: show its `details` instead. */
  amount: number
  currency: string
  studentIds: string[]
  /** The invoice, payment or discount it changes. Anything new has none. */
  targetId?: string
  /** The credit note, plan or discount as it was asked for. */
  details?: Record<string, unknown>
  requestedBy: string
  requestedAt: string
  decidedBy?: string
  decidedAt?: string
  approvalNotes?: string
  declineReason?: string
  /** What the approval made or changed. */
  resultId?: string
  updatedAt: string
}

/** Copy, as one shape per kind. */
export type MoneyAsk = { reason: string } & (
  | { kind: 'credit_note'; creditNote: Omit<CreateCreditNoteDto, 'type'> & { type: CreditNoteReasonCode } }
  | { kind: 'invoice_void'; invoiceId: string }
  | { kind: 'payment_void'; paymentId: string }
  | { kind: 'instalment_plan'; plan: CreateInstalmentPlanDto }
  /** `reason` is the bank's reason. */
  | { kind: 'cheque_bounce'; paymentId: string }
  | { kind: 'discount_rule'; discountRule: CreateDiscountRuleDto }
  /** Only a change that gives more off, or switches the discount back on, needs asking. */
  | { kind: 'discount_rule_change'; discountRuleId: string; discountRuleChange: UpdateDiscountRuleDto }
)

/** Copy: a plan the principal approved waits for the family to agree before it starts. */
export type PaymentPlan = Omit<InstalmentPlanView, 'state'> & {
  state: InstalmentPlanView['state'] | 'awaiting_family'
  agreedAt?: string
  agreedBy?: string
  /** `family` agreed in the app; `recorded` by the office on their behalf. */
  agreedVia?: 'family' | 'recorded'
}

/** Copy: the kinds and fields the list of approvals gains. */
export type MoneyApproval = Omit<FinanceApprovalItem, 'kind'> & {
  kind: FinanceApprovalItem['kind'] | MoneyRequestKind
  targetId?: string
  /** True for the person who asked, while it waits. */
  canWithdraw?: boolean
  withdraw?: FinanceApprovalItem['approve']
}
export type MoneyApprovals = Omit<FinanceApprovalsResponse, 'items' | 'counts' | 'kinds'> & {
  items: MoneyApproval[]
  counts: Partial<Record<MoneyApproval['kind'], number>>
  kinds: MoneyApproval['kind'][]
}

interface MoneyRequestFilters {
  status?: MoneyRequestStatus
  kind?: MoneyRequestKind
}

export const moneyRequestKeys = {
  list: (schoolId: Id, { status, kind }: MoneyRequestFilters = {}) => ['money-requests', schoolId, 'pages', status ?? null, kind ?? null] as const,
  record: (schoolId: Id, requestId: Id) => ['money-requests', schoolId, 'record', requestId] as const,
  approvals: (schoolId: Id) => ['finance-approvals', schoolId] as const,
  plans: (schoolId: Id, studentId: Id) => ['payment-plans', schoolId, studentId] as const,
  waitingPlans: (schoolId: Id, studentId: Id, role?: string) => ['payment-plans', schoolId, studentId, 'waiting', role ?? null] as const,
}

const quiet = metaFor()
const school = (schoolId: Id) => `/finance/schools/${seg(schoolId ?? '')}`
const requests = (schoolId: Id) => `${school(schoolId)}/money-requests`
const plans = (schoolId: Id) => `${school(schoolId)}/instalment-plans`

/** An approval makes the change itself, so everything a family owes may have moved. */
const touched = (schoolId: Id) => [
  ['money-requests', schoolId], moneyRequestKeys.approvals(schoolId), ['approvals-inbox', schoolId], ['payment-plans', schoolId],
  creditNoteKeys.all, paymentKeys.all, discountRuleKeys.all, ledgerAuditKeys.all,
]

export function useMoneyRequests(schoolId: Id, { status, kind, canRead }: Access & MoneyRequestFilters = {}) {
  return useKindPages({
    queryKey: moneyRequestKeys.list(schoolId, { status, kind }),
    fetch: (cursor) => apiGet<ListPage<MoneyRequestRecord>>(requests(schoolId), given({ status, kind, cursor }), quiet),
    ready: !!schoolId, canRead, awaitsRelease: true,
  })
}

export function useMoneyRequest(schoolId: Id, requestId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: moneyRequestKeys.record(schoolId, requestId),
    fetch: () => apiGet<MoneyRequestRecord>(`${requests(schoolId)}/${seg(requestId ?? '')}`, undefined, quiet),
    ready: !!schoolId && !!requestId, canRead, awaitsRelease: true,
  })
}

/**
 * Every money decision that waits, refunds included, with who may decide or
 * withdraw each. `truncated` means its counts are at least that many.
 */
export function useMoneyApprovals(schoolId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: moneyRequestKeys.approvals(schoolId),
    fetch: () => apiGet<MoneyApprovals>(`${school(schoolId)}/approvals`, undefined, quiet),
    ready: !!schoolId, canRead,
  })
}

/** Asks the principal. The same ask sent again after a lost answer returns the first request, not a second one. */
export function useAskForMoneyChange(schoolId: Id) {
  const [keys] = useState(() => new IdempotencyKeys())
  return useKindWrite(async (ask: MoneyAsk) => {
    const sent = [schoolId, ask]
    try {
      const request = await apiPost<MoneyRequestRecord>(requests(schoolId), { ...ask, idempotencyKey: keys.keyFor(sent) }, quiet)
      keys.settle(sent)
      return request
    } catch (error) {
      keys.settle(sent, error)
      throw error
    }
  }, touched(schoolId))
}

function useStep<Body extends object>(schoolId: Id, step: 'approve' | 'decline' | 'withdraw') {
  return useKindWrite(
    ({ requestId, ...body }: Body & { requestId: string }) => apiPost<MoneyRequestRecord>(`${requests(schoolId)}/${seg(requestId)}/${step}`, body, quiet),
    touched(schoolId),
  )
}

/** Makes the change. When it can't be made the request goes back to waiting, and the error says why. */
export const useApproveMoneyRequest = (schoolId: Id) => useStep<{ notes?: string }>(schoolId, 'approve')
export const useDeclineMoneyRequest = (schoolId: Id) => useStep<{ reason: string }>(schoolId, 'decline')
/** For the person who asked, while it waits. */
export const useWithdrawMoneyRequest = (schoolId: Id) => useStep<object>(schoolId, 'withdraw')

/** A student's payment plans, newest first. The server answers finance staff only. */
export function usePaymentPlans(schoolId: Id, studentId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: moneyRequestKeys.plans(schoolId, studentId),
    fetch: () => apiGet<{ items: PaymentPlan[] }>(plans(schoolId), { studentId }, quiet),
    ready: !!schoolId && !!studentId, canRead,
  })
}

/** Plans the principal approved that wait for this student's family to agree. The family reads them here, and only these. */
export function usePlansToAgree(schoolId: Id, studentId: Id, { role, canRead }: Access = {}) {
  return useKindRead({
    queryKey: moneyRequestKeys.waitingPlans(schoolId, studentId, role),
    fetch: () => apiGet<{ items: PaymentPlan[] }>(`${plans(schoolId)}/waiting`, { studentId }, metaFor(role)),
    ready: !!schoolId && !!studentId, canRead, awaitsRelease: true,
  })
}

/** Starts an approved plan: a parent agrees, or the office records that they did and says how in `note`. */
export function useAgreeToPlan(schoolId: Id, { role }: Pick<Access, 'role'> = {}) {
  return useKindWrite(
    ({ planId, ...body }: { planId: string; note?: string }) => apiPost<PaymentPlan>(`${plans(schoolId)}/${seg(planId)}/agree`, body, metaFor(role)),
    touched(schoolId),
  )
}
