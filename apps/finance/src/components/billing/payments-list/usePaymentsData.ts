/**
 * What the Payments page reads. The counts and the sums are the server's own
 * summaries, so a busy month is right before its rows are here. The rows come
 * a page at a time, the latest first, only as far back as this month's first
 * day, unless a link asks for an earlier month or for every payment. When the
 * first page doesn't hold the month, refunds and voids are asked for by status
 * too, so they are never lost behind a page that didn't load. A status whose
 * rows, by the month's summary, are all here is not asked for.
 * A read that failed says so: it is never a none or a 0.
 */
import { useEffect, useMemo } from 'react'
import { useQueries } from '@tanstack/react-query'
import { getPayment, paymentKeys, useDashboardSummary, useMoneyRequests, usePaperDelivery, usePaymentsSummary, useRefundRequests, useSchoolPaymentsInfinite } from '@edforge/finance-services'
import type { Payment } from '@edforge/types'
import { everReceived, isVoided, listedIn, moneyIn, keptAmount, monthsPeriod, monthOf, paymentDay, reachesPast, receivedIn, receivedOf, takenBackIn, type CalendarKind, type PaymentRow, type Span, type WaitingMoney } from '../../../lib/finance'
import { roundMoney } from '../../../utils/amount'

const PAGE = 100
type PaymentPages = ReturnType<typeof useSchoolPaymentsInfinite>

/**
 * The server lists the never-paid rows first, then the money taken, then the
 * voided. An old row says how far back the reading is only once it is past the
 * never-paid ones.
 */
const pastNeverPaid = (p: Payment | undefined): boolean => !!p && (p.status === 'completed' || p.status === 'refunded' || p.status === 'partially_refunded' || isVoided(p))

/** The rows read hold every payment taken since `day`. */
const readBackTo = ({ hasMore, error, items }: PaymentPages, day: string, timeZone: string | undefined): boolean => (!hasMore && !(error && items.length === 0)) || (pastNeverPaid(items.at(-1)) && reachesPast(items, day, timeZone))

/** Reads on, a page at a time, until the rows reach back past `day`; a page that fails stops it. */
function useReadBackTo(list: PaymentPages, day: string, timeZone: string | undefined): boolean {
  const { isFetchingNextPage, error, loadMore } = list
  const there = readBackTo(list, day, timeZone)
  useEffect(() => {
    if (!there && !isFetchingNextPage && !error) loadMore()
  }, [there, isFetchingNextPage, error, loadMore])
  return there
}

export interface PaymentsWanted {
  schoolId: string
  today: string
  timeZone: string | undefined
  calendar: CalendarKind
  /** The signed-in person, for "Today, mine" and the receipts they still have to send. */
  me: string | undefined
  /** Read the refunds and voids now. An accountant's wait until they press the preset. */
  reversals: boolean
  /** The school's money rule is on the server, and this person sees what waits. */
  waiting: boolean
  /** Ask whether today's own receipts reached the parent. */
  delivery: boolean
  /** Say how today's money came in. */
  methods: boolean
  /** The server names which wallet a card payment came by. */
  wallets: boolean
  /** Two letters or more: every payment the server finds, whatever its day. */
  search: string
  /** The month a link asks for, when it isn't this one. */
  asked?: Span
  /** Read every payment there is, not only the pages scrolled to. */
  everything: boolean
}

const named = (p: Payment): Payment => (typeof p.metadata?.wallet === 'string' ? { ...p, gateway: p.metadata.wallet as Payment['gateway'] } : p)

export function usePaymentsData(o: PaymentsWanted) {
  const { schoolId, today, timeZone } = o
  const month = useMemo<Span>(() => monthsPeriod([monthOf(today, o.calendar)], o.calendar) ?? { from: today, to: today }, [today, o.calendar])
  const day = useMemo<Span>(() => ({ from: today, to: today }), [today])

  const monthSummary = usePaymentsSummary(schoolId, month)

  const list = useSchoolPaymentsInfinite(schoolId, undefined, { limit: PAGE })
  const listFailed = !!list.error && list.items.length === 0
  /**
   * The server orders by status, then time. So the first page says how many came in today and how much only when
   * its last row is a completed payment older than today (no pending rows crowd it) and the month holds no refund
   * (a refunded payment sits in another status's run of rows).
   */
  const rowsReachBack = !list.isLoading && !listFailed && list.items.at(-1)?.status === 'completed' && reachesPast(list.items, today, timeZone)
  const monthRefunds = monthSummary.data && !monthSummary.data.truncated ? monthSummary.data.refunded.count + monthSummary.data.partiallyRefunded.count : undefined
  const monthComing = !monthSummary.data && monthSummary.fetchStatus === 'fetching' && monthSummary.failureCount === 0
  const daySettled = rowsReachBack && monthRefunds === 0
  const daySummary = usePaymentsSummary(schoolId, day, { enabled: !list.isLoading && !daySettled && !(rowsReachBack && monthComing) })
  const askedSummary = usePaymentsSummary(schoolId, o.asked, { enabled: !!o.asked })
  const back = o.everything ? '' : o.asked && o.asked.from < month.from ? o.asked.from : month.from
  const reached = useReadBackTo(list, back, timeZone)
  const complete = readBackTo(list, month.from, timeZone)
  const bySummary = listFailed || monthSummary.data?.truncated ? undefined : monthSummary.data
  /** The summary is on its way and will say which statuses to ask for; one that failed or waits offline won't. */
  const summaryComing = !listFailed && !monthSummary.data && monthSummary.fetchStatus === 'fetching' && monthSummary.failureCount === 0
  const wantsReversed = o.reversals && !list.isLoading && !complete
  const askFor = (status: Payment['status'], count: number | undefined) => {
    if (!wantsReversed || summaryComing) return ''
    const here = list.items.filter((p) => p.status === status && paymentDay(p, timeZone) >= month.from && paymentDay(p, timeZone) <= month.to).length
    return count === undefined || here < count ? schoolId : ''
  }
  // The voided come after every other row, so a link to an earlier month asks for them by status.
  const askedVoids = !!o.asked && !list.isLoading && list.hasMore
  // The server counts a payment cancelled before it was paid as failed.
  const voided = useSchoolPaymentsInfinite(askedVoids ? schoolId : askFor('cancelled', bySummary && bySummary.voided.count + bySummary.failed.count), { status: 'cancelled' }, { limit: PAGE })
  const refunded = useSchoolPaymentsInfinite(askFor('refunded', bySummary?.refunded.count), { status: 'refunded' }, { limit: PAGE })
  const partly = useSchoolPaymentsInfinite(askFor('partially_refunded', bySummary?.partiallyRefunded.count), { status: 'partially_refunded' }, { limit: PAGE })
  const voidedReached = useReadBackTo(voided, askedVoids && o.asked && o.asked.from < month.from ? o.asked.from : month.from, timeZone)
  useReadBackTo(refunded, month.from, timeZone)
  useReadBackTo(partly, month.from, timeZone)
  const found = useSchoolPaymentsInfinite(o.search ? schoolId : '', { search: o.search }, { limit: PAGE })
  const way = useMemo(() => (o.wallets ? named : (p: Payment) => p), [o.wallets])

  const payments = useMemo(() => {
    const received = (span: Span, by?: string) => receivedIn(list.items, span, timeZone, by).map(way)
    const inAsked = o.asked ? [...new Map([...list.items, ...voided.items].map((p) => [p.id, p])).values()] : []
    return { today: received(day), month: received(month), asked: o.asked ? listedIn(inAsked, o.asked, timeZone).map(way) : [], all: everReceived(list.items).map(way), mine: o.me ? received(day, o.me) : [], reversed: takenBackIn([...list.items, ...voided.items, ...refunded.items, ...partly.items], month, timeZone).map(way) }
  }, [list.items, voided.items, refunded.items, partly.items, day, month, o.asked, timeZone, o.me, way])

  const refunds = useRefundRequests(o.waiting ? schoolId : undefined, { status: 'pending_approval' })
  const voids = useMoneyRequests(o.waiting ? schoolId : undefined, { status: 'pending', kind: 'payment_void' })
  const asks = useMemo<WaitingMoney[]>(
    () => [
      ...refunds.rows.map((r) => ({ id: r.id, what: 'refund' as const, amount: r.amount, reason: r.reason, askedBy: r.requestedBy, askedAt: r.requestedAt ?? r.createdAt, paymentId: r.paymentId, studentId: r.studentId })),
      ...voids.rows.flatMap((r) => (r.targetId ? [{ id: r.id, what: 'void' as const, amount: r.amount ?? 0, reason: r.reason, askedBy: r.requestedBy, askedAt: r.requestedAt, paymentId: r.targetId, studentId: r.studentIds?.[0] }] : [])),
    ],
    [refunds.rows, voids.rows],
  )
  // A request names its payment by id only; the ones not on the pages read are asked for one by one.
  const held = useMemo(() => new Map([...list.items, ...voided.items, ...refunded.items, ...partly.items].map((p) => [p.id, way(p)])), [list.items, voided.items, refunded.items, partly.items, way])
  const missing = useMemo(() => (list.isLoading ? [] : [...new Set(asks.map((a) => a.paymentId))].filter((id) => !held.has(id))), [asks, held, list.isLoading])
  const asked = useQueries({ queries: missing.map((id) => ({ queryKey: [...paymentKeys.payment(id), schoolId], queryFn: () => getPayment(id, schoolId), staleTime: 30_000 })) })
  const askedFor = asked.map((q) => q.data).filter((p): p is Payment => !!p)
  const askedKey = askedFor.map((p) => `${p.id}:${p.updatedAt}`).join()
  const waiting = useMemo<PaymentRow[]>(() => {
    const extra = new Map(askedFor.map((p) => [p.id, p]))
    return asks.map((a) => ({ id: a.id, waiting: a, payment: held.get(a.paymentId) ?? extra.get(a.paymentId) }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the queries' array is new on every render; askedKey says when it changed
  }, [asks, held, askedKey])

  const waits = [refunds, voids]
  const waitsFailed = waits.filter((r) => r.state !== 'ready' && r.state !== 'loading' && r.state !== 'off')

  const mineIds = useMemo(() => payments.mine.map((p) => p.id), [payments.mine])
  const sent = usePaperDelivery(schoolId, 'receipt', mineIds, { canRead: o.delivery })
  const unsent = useMemo(() => {
    const not = new Set((sent.data ?? []).filter((d) => d.state === 'not_sent').map((d) => d.id))
    return payments.mine.filter((p) => not.has(p.id))
  }, [sent.data, payments.mine])

  const dayTotals = daySettled ? { count: payments.today.length, net: moneyIn(payments.today) } : daySummary.data ? receivedOf(daySummary.data) : undefined
  /** Every payment of today is among the rows, so they say how it was paid; otherwise the server does. */
  const rowsHoldToday = !!dayTotals && payments.today.length >= dayTotals.count
  /** Whose payments of today are whose is known once all of today is read. */
  const todayRead = !list.isLoading && (complete || rowsHoldToday || readBackTo(list, today, timeZone))
  const cash = useDashboardSummary(schoolId, undefined, { enabled: o.methods && !!dayTotals && !list.isLoading && !rowsHoldToday }).data?.cashToday
  /** Today's money by method, a named wallet's taken out of the cards'. */
  const byMethod = useMemo(() => {
    if (rowsHoldToday) {
      const sums: Record<string, number> = {}
      for (const p of payments.today) sums[p.gateway] = roundMoney((sums[p.gateway] ?? 0) + keptAmount(p))
      return sums
    }
    if (cash?.date !== today) return null
    const sums: Record<string, number> = { ...cash.byMethod }
    for (const p of payments.today) {
      if (p.gateway !== p.metadata?.wallet) continue
      sums.stripe = roundMoney((sums.stripe ?? 0) - p.amount)
      sums[p.gateway] = roundMoney((sums[p.gateway] ?? 0) + p.amount)
    }
    return sums
  }, [cash, today, payments.today, rowsHoldToday])

  const askedVoidsFailed = askedVoids && !!voided.error
  const m = monthSummary.data
  const reversedReads = [voided, refunded, partly]
  return {
    month,
    today: dayTotals,
    thisMonth: m ? receivedOf(m) : undefined,
    askedMonth: askedSummary.data ? receivedOf(askedSummary.data) : undefined,
    takenBack: m ? { count: m.voided.count + m.refunded.count + m.partiallyRefunded.count, amount: roundMoney(m.voided.amount + m.refunded.amount + m.partiallyRefunded.refundedAmount) } : undefined,
    /** When the figures were read. */
    readAt: (daySettled ? list.updatedAt : daySummary.dataUpdatedAt) || undefined,
    /** Today's money by the server's method name; null while it isn't known. */
    byMethod,
    payments,
    /** `payments.mine` and `unsent` hold all of today; false while it is read, and when a read failed. */
    todayRead,
    waiting,
    waitingReady: waits.every((r) => r.state === 'ready'),
    waits: { loading: waits.some((r) => r.state === 'loading'), failed: waitsFailed.length > 0, retry: () => waitsFailed.forEach((r) => r.refetch()) },
    unsent,
    delivery: sent.data,
    list: { loading: list.isLoading, failed: listFailed, earlierFailed: (!!list.error && list.items.length > 0) || askedVoidsFailed, complete, reached: reached && (!askedVoids || voidedReached), hasMore: list.hasMore, loadMore: list.loadMore, retry: () => {
      if (askedVoidsFailed) void voided.refetch()
      if (list.error && list.items.length === 0) void list.refetch()
      else if (list.error) list.loadMore()
    } },
    reversed: { loading: list.isLoading || (wantsReversed && summaryComing) || reversedReads.some((r) => r.isLoading), failed: reversedReads.some((r) => !!r.error), retry: () => [list, ...reversedReads].filter((r) => r.error).forEach((r) => r.refetch()) },
    found: { items: found.items.map(way), loading: found.isLoading, failed: !!found.error && found.items.length === 0, hasMore: found.hasMore, loadMore: found.loadMore, loadingMore: found.isFetchingNextPage, retry: found.refetch },
  }
}

export type PaymentsData = ReturnType<typeof usePaymentsData>
