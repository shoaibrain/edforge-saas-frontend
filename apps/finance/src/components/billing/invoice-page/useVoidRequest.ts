import { useQuery } from '@tanstack/react-query'
import { usePersonas } from '@edforge/abac'
import { apiGet } from '@edforge/api-client'
import {
  useApproveMoneyRequest,
  useAskForMoneyChange,
  useDeclineMoneyRequest,
  useMoneyApprovals,
  useMoneyRequests,
  useUserDisplayNames,
  useWithdrawMoneyRequest,
} from '@edforge/finance-services'
import { decides, isFinancePersona, moneyRight } from '../../../lib/money/rights'

/** The void that waits for the principal on one bill, and what this person may do about it. */
export function useVoidRequest(schoolId: string | undefined, invoiceId: string) {
  const personas = usePersonas(undefined, schoolId).filter(isFinancePersona)
  const right = moneyRight(personas, 'void-invoice')
  // The server's answer says whether this school holds requests.
  const requests = useMoneyRequests(right === 'none' ? undefined : schoolId)
  const live = requests.state === 'ready'
  const waiting = live ? requests.rows.find((r) => r.kind === 'invoice_void' && r.status === 'pending' && r.targetId === invoiceId) : undefined
  const approvals = useMoneyApprovals(waiting ? schoolId : undefined)
  const mine = !!waiting && !!approvals.data?.items.find((a) => a.id === waiting.id)?.canWithdraw
  const asker = useUserDisplayNames(waiting ? [waiting.requestedBy] : [])[waiting?.requestedBy ?? '']
  const principal = useQuery({
    queryKey: ['school-principal', schoolId],
    queryFn: () => apiGet<{ principalName?: string }>(`/schools/${encodeURIComponent(schoolId ?? '')}`),
    enabled: !!schoolId,
    staleTime: 5 * 60 * 1000,
  }).data?.principalName
  return {
    /** Whether a void already waits could not be checked. */
    unchecked: requests.state === 'failed',
    recheck: requests.refetch,
    waiting,
    mine,
    asker,
    principal,
    deciding: !!waiting && decides(right) && !mine,
    /** The accountant asks; the principal and the admin void. */
    asks: live && right === 'ask',
    /** Not yet known whether this person's cancel is a request. */
    checking: right === 'ask' && requests.state !== 'ready' && requests.state !== 'off' && requests.state !== 'failed',
    /** The principal and the admin void without asking anyone. */
    principals: right === 'approve',
    ask: useAskForMoneyChange(schoolId ?? ''),
    approve: useApproveMoneyRequest(schoolId ?? ''),
    decline: useDeclineMoneyRequest(schoolId ?? ''),
    withdraw: useWithdrawMoneyRequest(schoolId ?? ''),
  }
}

export type VoidRequest = ReturnType<typeof useVoidRequest>
