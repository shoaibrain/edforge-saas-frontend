/**
 * What the counter's workspace reads on a wide screen: the accounts that owe,
 * ranked by the server with their plan, promise and guardian (one page of
 * `student-accounts`), and the day's payments for the drawer (newest pages of
 * `payments`, stopping at the first received payment from before today). Expected today is joined here from those rows until the server
 * lists it (gap B).
 */
import { useContext, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { ABACContext, useIsSchoolAccountant } from '@edforge/abac'
import { getSchoolPayments, getStudentAccounts, paymentKeys, usePaymentsSummary } from '@edforge/finance-services'
import type { Payment, StudentAccount } from '@edforge/types'
import { isReceived, paymentDay, receivedOf } from '../../../lib/finance'
import { drawerFigures, expectedToday, owingRows } from './counter-desk'

const ACCOUNTS = 200
const PAYMENT_PAGES = 3

export function useCounterDesk(schoolId: string, today: string, timeZone: string | undefined, { enabled = true, drawer: withDrawer = true }: { enabled?: boolean; drawer?: boolean } = {}) {
  const accountant = useIsSchoolAccountant(schoolId)
  // A payment's `paidBy` is the services' user id, never the Cognito `sub` (it differs for anyone who moved user pool).
  const serviceUserId = useContext(ABACContext)?.user?.serviceUserId
  // One page, ranked by the server: a second page put the counter over its request budget at real scale
  // (two pages of 200 at 116 classrooms). Where the school owes past the page, the lists say how many they hold.
  const accounts = useQuery({
    queryKey: [...paymentKeys.studentAccounts(schoolId), 'counter'] as const,
    queryFn: () => getStudentAccounts(schoolId, { hasOutstandingBalance: true, enrollment: 'active', sort: 'followUp', include: 'payerContact', limit: ACCOUNTS }),
    enabled: enabled && !!schoolId,
    staleTime: 60_000,
  })
  const accountsShort = accounts.data?.hasMore ? accounts.data.items.length : 0
  const payments = useQuery({
    queryKey: [...paymentKeys.all, 'counter-day', schoolId, today] as const,
    queryFn: async () => {
      const rows: Payment[] = []
      let cursor: string | undefined
      for (let page = 0; page < PAYMENT_PAGES; page++) {
        const res = await getSchoolPayments(schoolId, { limit: 100, ...(cursor ? { cursor } : {}) })
        rows.push(...res.items)
        if (!res.hasMore || !res.lastEvaluatedKey) return { rows, short: false }
        // Received payments come newest first (the list's completed group): one from before today ends the day.
        const oldest = res.items.at(-1)
        if (oldest && isReceived(oldest) && paymentDay(oldest, timeZone) < today) return { rows, short: false }
        cursor = res.lastEvaluatedKey
      }
      return { rows, short: true }
    },
    // The drawer stays read while a payment is taken: the wide counter shows what the payment does to it.
    enabled: withDrawer && !!schoolId,
    staleTime: 30_000,
  })
  const summary = usePaymentsSummary(schoolId, { from: today, to: today }, { enabled: withDrawer })

  const rows = useMemo(() => accounts.data?.items as StudentAccount[] | undefined, [accounts.data])
  const expected = useMemo(() => expectedToday(rows ?? [], today), [rows, today])
  const owing = useMemo(() => owingRows(rows ?? [], 6), [rows])
  const own = accountant ? serviceUserId : undefined
  // An accountant's drawer is their own: until their services id is known it waits rather than showing the school's.
  const waitingForId = accountant && !serviceUserId
  const drawer = useMemo(() => drawerFigures(waitingForId ? [] : (payments.data?.rows ?? []), today, timeZone, own), [payments.data, today, timeZone, own, waitingForId])
  const received = summary.data ? receivedOf(summary.data) : undefined

  return {
    accountant,
    accountsLoading: accounts.isLoading,
    accountsFailed: accounts.isError,
    retryAccounts: () => void accounts.refetch(),
    // Expected today is joined from the accounts read; past its one page it may miss someone (gap B).
    accountsShort,
    expected,
    owing,
    drawer: {
      ...drawer,
      // The school's own figures for the whole counter; a cashier's drawer counts their payments.
      ...(accountant || !received ? {} : { total: received.net, count: received.count }),
    },
    drawerLoading: payments.isLoading || waitingForId,
    /** The drawer's figures are read (and, for an accountant, theirs). */
    drawerKnown: !!payments.data && !waitingForId && (accountant || !!summary.data),
    drawerFailed: payments.isError,
    drawerShort: !!payments.data?.short || !!summary.data?.truncated,
    taken: drawer.rows,
  }
}
