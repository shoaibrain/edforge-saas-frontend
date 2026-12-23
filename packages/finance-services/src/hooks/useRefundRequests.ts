/**
 * Refunds that wait for a yes: someone asks, the principal decides, the office
 * pays it back. Who may ask and who may decide is `usePersonas` in
 * @edforge/abac; the server checks again.
 */
import type { ApproveRefundDto, CreateRefundRequestDto, RefundRequest, RefundStatus, RejectRefundDto } from '@aibrains/shared-types'
import { apiGet, apiPost } from '@edforge/api-client'
import { given, metaFor, seg, useKindPages, useKindRead, useKindWrite, type Access, type Id, type ListPage } from '@edforge/api-client/hooks'
import { ledgerAuditKeys } from './useLedgerAudit'
import { paymentKeys } from './usePayments'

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
    fetch: (cursor) => apiGet<ListPage<RefundRequest>>(base(schoolId), given({ status, cursor }), quiet),
    ready: !!schoolId, canRead,
  })
}

export function useRefundRequest(schoolId: Id, refundId: Id, { canRead }: Access = {}) {
  return useKindRead({
    queryKey: refundRequestKeys.record(schoolId, refundId),
    fetch: () => apiGet<RefundRequest>(`${base(schoolId)}/${seg(refundId ?? '')}`, undefined, quiet),
    ready: !!schoolId && !!refundId, canRead,
  })
}

/** Asks for money to go back to a family. Nothing moves until the principal says yes. */
export function useAskForRefund(schoolId: Id) {
  return useKindWrite((body: CreateRefundRequestDto) => apiPost<RefundRequest>(base(schoolId), body, quiet), touched)
}

function useStep<Body extends object>(schoolId: Id, step: 'approve' | 'reject' | 'withdraw' | 'process' | 'complete') {
  return useKindWrite(({ refundId, ...body }: Body & { refundId: string }) => apiPost<RefundRequest>(`${base(schoolId)}/${seg(refundId)}/${step}`, body, quiet), touched)
}

export const useApproveRefund = (schoolId: Id) => useStep<ApproveRefundDto>(schoolId, 'approve')
export const useDeclineRefund = (schoolId: Id) => useStep<RejectRefundDto>(schoolId, 'reject')
/** For the person who asked, while it waits. On the server from its next release: offer it only when the approval's `canWithdraw` is true. */
export const useWithdrawRefund = (schoolId: Id) => useStep<object>(schoolId, 'withdraw')
/** The office starts to pay an approved refund back. */
export const useStartRefund = (schoolId: Id) => useStep<object>(schoolId, 'process')
/** The money has gone back. */
export const useFinishRefund = (schoolId: Id) => useStep<object>(schoolId, 'complete')
