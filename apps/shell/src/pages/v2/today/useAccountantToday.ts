/**
 * The money reads behind an accountant's Today. No student record is read:
 * names come with the payments themselves.
 */
import { useQuery } from '@tanstack/react-query'
import { getSchoolPayments, getStudentAccounts, useDashboardSummary, useFinanceSwitches, useLateBills, usePayment, usePaperDelivery, usePaymentsSummary, useRefundRequests, useSendPapers } from '@edforge/finance-services'
import type { ReadState } from '@edforge/api-client/hooks'
import { needsOf, takenToday, unsentOf, type NeedCheck } from './model/accountant-today'
import { paymentsTaken } from './model/leader-page'

/** One page is a busy morning; past it, the ways paid aren't counted. */
const PAGE = 100

/** Off and refused are answers: there is nothing of that kind for this person. */
const answered = (state: ReadState): NeedCheck => (state === 'loading' ? 'waiting' : state === 'failed' || state === 'missing' ? 'failed' : 'done')

export function useAccountantToday(schoolId: string, today: string, dayOf: (iso: string) => string, canMoney: boolean) {
  // Taken since today began, which is today's.
  const till = usePaymentsSummary(schoolId, { from: today }, { enabled: canMoney })
  const late = useLateBills(schoolId, { canRead: canMoney })
  // The same read `late` is counted from, held here to ask it again.
  const dashboard = useDashboardSummary(schoolId, undefined, { enabled: canMoney })
  const oldest = useQuery({
    queryKey: ['today', 'oldest-late', schoolId],
    queryFn: () => getStudentAccounts(schoolId, { sort: 'daysLate', limit: 1 }),
    enabled: canMoney,
    staleTime: 5 * 60_000,
  })
  const payments = useQuery({
    queryKey: ['today', 'payments-today', schoolId],
    // The list comes ordered by status, then date, so money taken is read status by status:
    // one unfiltered page can hold only old refunds and waiting payments.
    queryFn: async () => (await Promise.all((['completed', 'partially_refunded'] as const).map((status) => getSchoolPayments(schoolId, { status, limit: PAGE })))).flatMap((r) => r.items),
    enabled: canMoney,
    staleTime: 60_000,
  })
  const taken = takenToday(payments.data ?? [], today, dayOf)

  const switches = useFinanceSwitches(schoolId, { canRead: canMoney })
  const delivers = switches.state === 'ready' && !!switches.data?.finDeliveryStatus
  const delivery = usePaperDelivery(schoolId, 'receipt', taken.map((p) => p.id), { canRead: canMoney && delivers })
  const unsent = delivery.state === 'ready' ? unsentOf(taken, delivery.data ?? []) : null
  const send = useSendPapers(schoolId)

  const refunds = useRefundRequests(schoolId, { status: 'pending_approval', canRead: canMoney })
  const waiting = refunds.state === 'ready' ? refunds.rows : []
  const refunded = usePayment(waiting[0]?.paymentId ?? null, schoolId)

  const lateStates = [late.count.state, late.amount.state]
  // A count the server couldn't finish can't say there is none.
  const lateShort = late.count.state === 'known' && !!late.count.partial && !late.count.value
  const checks = {
    receipts: !payments.data
      ? (payments.isError ? 'failed' : 'waiting')
      : !taken.length ? 'done' : !delivers ? answered(switches.state) : answered(delivery.state),
    late: lateStates.includes('loading') ? 'waiting' : lateStates.includes('unavailable') || lateShort ? 'failed' : 'done',
    refunds: refunds.state === 'ready' && refunds.partial && !waiting.length ? 'failed' : answered(refunds.state),
  } satisfies Record<string, NeedCheck>
  const { failed, clear } = needsOf(checks)
  // A failed payments read has its own block and button on the page.
  const unread = failed.filter((part) => part !== 'receipts' || !payments.isError)

  const retry = () => {
    if (checks.late === 'failed') void dashboard.refetch()
    if (checks.refunds === 'failed') refunds.refetch()
    if (checks.receipts === 'failed') {
      if (switches.state === 'failed') switches.refetch()
      else delivery.refetch()
    }
  }

  return {
    needs: { failed: unread, clear, waiting: !clear && !failed.length, retry },
    till,
    late,
    daysLate: oldest.data?.items?.[0]?.daysLate,
    payments,
    taken,
    /** Every payment of the day is in the page read. */
    complete: !!payments.data && !!till.data && paymentsTaken(till.data) <= PAGE,
    unsent,
    send,
    waiting,
    refundedFor: waiting[0] ? refunded.data?.studentName : undefined,
  }
}
