/**
 * The money reads behind an accountant's Today. No student record is read:
 * names come with the payments themselves.
 */
import { useQuery } from '@tanstack/react-query'
import { getSchoolPayments, getStudentAccounts, useFinanceSwitches, useLateBills, usePayment, usePaperDelivery, usePaymentsSummary, useRefundRequests, useSendPapers } from '@edforge/finance-services'
import { takenToday, unsentOf } from './model/accountant-today'

/** One page is a busy morning; past it, the ways paid aren't counted. */
const PAGE = 100

export function useAccountantToday(schoolId: string, today: string, dayOf: (iso: string) => string, canMoney: boolean) {
  // Taken since today began, which is today's.
  const till = usePaymentsSummary(schoolId, { from: today }, { enabled: canMoney })
  const late = useLateBills(schoolId, { canRead: canMoney })
  const oldest = useQuery({
    queryKey: ['today', 'oldest-late', schoolId],
    queryFn: () => getStudentAccounts(schoolId, { sort: 'daysLate', limit: 1 }),
    enabled: canMoney,
    staleTime: 5 * 60_000,
  })
  const payments = useQuery({
    queryKey: ['today', 'payments-today', schoolId],
    queryFn: () => getSchoolPayments(schoolId, { limit: PAGE }),
    enabled: canMoney,
    staleTime: 60_000,
  })
  const taken = takenToday(payments.data?.items ?? [], today, dayOf)

  const switches = useFinanceSwitches(schoolId, { canRead: canMoney })
  const delivers = switches.state === 'ready' && !!switches.data?.finDeliveryStatus
  const delivery = usePaperDelivery(schoolId, 'receipt', taken.map((p) => p.id), { canRead: canMoney && delivers })
  const unsent = delivery.state === 'ready' ? unsentOf(taken, delivery.data ?? []) : null
  const send = useSendPapers(schoolId)

  const refunds = useRefundRequests(schoolId, { status: 'pending_approval', canRead: canMoney })
  const waiting = refunds.state === 'ready' ? refunds.rows : []
  const refunded = usePayment(waiting[0]?.paymentId ?? null, schoolId)

  return {
    till,
    late,
    daysLate: oldest.data?.items?.[0]?.daysLate,
    payments,
    taken,
    /** Every payment of the day is in the page read. */
    complete: !!payments.data && (till.data?.totalCount ?? 0) <= PAGE,
    unsent,
    send,
    waiting,
    refundedFor: waiting[0] ? refunded.data?.studentName : undefined,
  }
}
