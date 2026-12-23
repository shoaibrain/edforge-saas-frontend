/**
 * Refunds that wait for a yes: someone asks, the principal decides, the office
 * pays it back. Who may ask and who may decide is `usePersonas` in
 * @edforge/abac; the server checks again.
 *
 * The types marked "copy" are the one local copy of edforge PR 2470 at
 * d0eaaec2524ac06eaea7906d704c6846f8198129. `unpublished-types.test.ts` fails
 * when @aibrains/shared-types has them: import those and delete these.
 */
import { useState } from 'react'
import type { ApproveRefundDto, CreateRefundRequestDto, RefundRequest, RefundStatus, RejectRefundDto } from '@aibrains/shared-types'
import { apiGet, apiPost } from '@edforge/api-client'
import { given, metaFor, seg, useKindPages, useKindRead, useKindWrite, type Access, type Id, type ListPage } from '@edforge/api-client/hooks'
import { IdempotencyKeys } from '@edforge/api-client/idempotency'
import { ledgerAuditKeys } from './useLedgerAudit'
import { paymentKeys } from './usePayments'

/** Copy: one bill the money comes back from. */
export interface RefundBill {
  invoiceId: string
  amount: number
}
/** Copy: how the money goes back to the family. */
export type ReturnMethod = 'cash' | 'bank_transfer' | 'original_method'

/** Copy. */
export type RefundRecord = RefundRequest & {
  /** Absent on a request for one bill made before the next release. */
  bills?: RefundBill[]
  returnMethod?: ReturnMethod
}

/**
 * Copy: one bill, or up to 20 with how the money goes back. The server takes
 * several only while `useMoneyRequests` is ready.
 */
export type RefundAsk = CreateRefundRequestDto | { paymentId: string; bills: RefundBill[]; returnMethod: ReturnMethod; reason: string }

export const refundRequestKeys = {
  list: (schoolId: Id, status?: RefundStatus) => ['refund-requests', schoolId, 'pages', status ?? null] as const,
  record: (schoolId: Id, refundId: Id) => ['refund-requests', schoolId, 'record', refundId] as const,
}

const quiet = metaFor()
const base = (schoolId: Id) => `/finance/schools/${seg(schoolId ?? '')}/refunds`
const touched = [['refund-requests'], ['approvals-inbox'], ['finance-approvals'], paymentKeys.all, ledgerAuditKeys.all]

export function useRefundRequests(schoolId: Id, { status, canRead }: Access & { status?: RefundStatus } = {}) {
  return useKindPages({
    queryKey: refundRequestKeys.list(schoolId, status),
    fetch: (cursor) => apiGet<ListPage<RefundRecord>>(base(schoolId), given({ status, cursor }), quiet),
    ready: !!schoolId, canRead,
  })
}

export function useRefundRequest(schoolId: Id, refundId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: refundRequestKeys.record(schoolId, refundId),
    fetch: () => apiGet<RefundRecord>(`${base(schoolId)}/${seg(refundId ?? '')}`, undefined, quiet),
    ready: !!schoolId && !!refundId, canRead,
  })
}

/**
 * Asks for money to go back to a family. Nothing moves until the principal says
 * yes. From the next release the same ask sent again returns the first request.
 * Until then the server ignores the key, so after a lost answer look for the
 * request among the waiting ones before asking again.
 */
export function useAskForRefund(schoolId: Id) {
  const [keys] = useState(() => new IdempotencyKeys())
  return useKindWrite(async (ask: RefundAsk) => {
    const sent = [schoolId, ask]
    try {
      const request = await apiPost<RefundRecord>(base(schoolId), { ...ask, idempotencyKey: keys.keyFor(sent) }, quiet)
      keys.settle(sent)
      return request
    } catch (error) {
      keys.settle(sent, error)
      throw error
    }
  }, touched)
}

function useStep<Body extends object>(schoolId: Id, step: 'approve' | 'reject' | 'withdraw' | 'process' | 'complete') {
  return useKindWrite(({ refundId, ...body }: Body & { refundId: string }) => apiPost<RefundRecord>(`${base(schoolId)}/${seg(refundId)}/${step}`, body, quiet), touched)
}

export const useApproveRefund = (schoolId: Id) => useStep<ApproveRefundDto>(schoolId, 'approve')
export const useDeclineRefund = (schoolId: Id) => useStep<RejectRefundDto>(schoolId, 'reject')
/** For the person who asked, while it waits. On the server from its next release: offer it only when the approval's `canWithdraw` is true. */
export const useWithdrawRefund = (schoolId: Id) => useStep<object>(schoolId, 'withdraw')
/** The office starts to pay an approved refund back. */
export const useStartRefund = (schoolId: Id) => useStep<object>(schoolId, 'process')
/** The money has gone back. */
export const useFinishRefund = (schoolId: Id) => useStep<object>(schoolId, 'complete')
