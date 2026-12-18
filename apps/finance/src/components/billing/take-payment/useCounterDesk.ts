/**
 * What the counter's workspace reads on a wide screen: the accounts that owe,
 * ranked by the server with their plan, promise and guardian (one read of
 * `student-accounts`), and the day's payments for the drawer (newest pages of
 * `payments`). Expected today is joined here from those rows until the server
 * lists it (gap B).
 */
import { useContext, useEffect, useMemo } from 'react'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { ABACContext, useIsSchoolAccountant } from '@edforge/abac'
import { getSchoolPayments, getStudentAccounts, paymentKeys, usePaymentsSummary } from '@edforge/finance-services'
import type { Payment, StudentAccount } from '@edforge/types'
import { receivedOf } from '../../../lib/finance'
import { drawerFigures, expectedToday, owingRows } from './counter-desk'

const ACCOUNTS = 200
const ACCOUNT_PAGES = 5
const PAYMENT_PAGES = 3

export function useCounterDesk(schoolId: string, today: string, timeZone: string | undefined, { enabled = true, drawer: withDrawer = true }: { enabled?: boolean; drawer?: boolean } = {}) {
  const accountant = useIsSchoolAccountant(schoolId)
  // A payment's `paidBy` is the services' user id, never the Cognito `sub` (it differs for anyone who moved user pool).
  const serviceUserId = useContext(ABACContext)?.user?.serviceUserId
  // Page by page, so the first page shows while the rest are read (up to the cap).
  const accounts = useInfiniteQuery({
    queryKey: [...paymentKeys.studentAccounts(schoolId), 'counter'] as const,
    queryFn: ({ pageParam }) =>
      getStudentAccounts(schoolId, { hasOutstandingBalance: true, enrollment: 'active', sort: 'followUp', include: 'payerContact', limit: ACCOUNTS, ...(pageParam ? { cursor: pageParam } : {}) }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last, pages) => (pages.length < ACCOUNT_PAGES && last.hasMore && last.lastEvaluatedKey ? last.lastEvaluatedKey : undefined),
    enabled: enabled && !!schoolId,
    staleTime: 60_000,
  })
  const { hasNextPage, isFetchingNextPage, isError: accountsError, fetchNextPage } = accounts
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !accountsError) void fetchNextPage()
  }, [hasNextPage, isFetchingNextPage, accountsError, fetchNextPage])
  const pages = accounts.data?.pages
  const accountsReading = !!hasNextPage && !accountsError
  // The list stops at the cap, or where a later page failed: say how many it holds.
  const stopped = !!pages && ((pages.length >= ACCOUNT_PAGES && pages[pages.length - 1]!.hasMore) || (accountsError && !!hasNextPage))
  const accountsShort = stopped ? pages!.reduce((n, p) => n + p.items.length, 0) : 0
  const payments = useQuery({
    queryKey: [...paymentKeys.all, 'counter-day', schoolId, today] as const,
    queryFn: async () => {
      const rows: Payment[] = []
      let cursor: string | undefined
      for (let page = 0; page < PAYMENT_PAGES; page++) {
        const res = await getSchoolPayments(schoolId, { limit: 100, ...(cursor ? { cursor } : {}) })
        rows.push(...res.items)
        if (!res.hasMore || !res.lastEvaluatedKey) return { rows, short: false }
        cursor = res.lastEvaluatedKey
      }
      return { rows, short: true }
    },
    // The drawer stays read while a payment is taken: the wide counter shows what the payment does to it.
    enabled: withDrawer && !!schoolId,
    staleTime: 30_000,
  })
  const summary = usePaymentsSummary(schoolId, { from: today, to: today }, { enabled: withDrawer })

  const rows = useMemo(() => pages?.flatMap((p) => p.items as StudentAccount[]), [pages])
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
    // Later pages are still coming: an empty list may not be empty yet.
    accountsReading,
    accountsFailed: accounts.isError && !pages,
    retryAccounts: () => void accounts.refetch(),
    // Expected today is joined from the accounts read; past the page cap it may miss someone (gap B).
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
