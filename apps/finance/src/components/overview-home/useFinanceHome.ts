/**
 * The Finance overview's reads, one hook for every width.
 *
 * The year's dashboard summary carries billed, collected, what is owed by age
 * and what was taken at the counter today. Asked with `include=overview`, a
 * school with that switch also gets the page's lists in the same answer: the
 * late accounts with who to phone, today's payments and their sum, and the
 * term's billed and collected. A list it could not read is named, and shown as
 * not loaded. Where the answer has no lists (switch off, an older server, or a
 * failed summary), each list reads for itself.
 */
import { useQuery } from '@tanstack/react-query'
import {
  drainPages,
  getSchoolPayments,
  getStudentAccounts,
  owedSummary,
  paymentKeys,
  useAcademicYears,
  useCurrentAcademicYear,
  useDashboardSummary,
  useGradingPeriods,
  usePaymentsSummary,
} from '@edforge/finance-services'
import type { DashboardSummary, Payment, PaymentsSummary, StudentAccount } from '@edforge/types'
import { useSchoolTimeZone, useSchoolToday } from '../../hooks/useSchoolToday'
import { CALL_AFTER_DAYS, LATEST_TODAY, counterToday, lateFamilies, takenToday } from '../../lib/money/home'
import { receivedOf } from '../../lib/finance'

/** Newer server fields the pinned contract does not list yet. */
type Summary = Omit<DashboardSummary, 'cashToday'> & {
  cashToday?: NonNullable<DashboardSummary['cashToday']> & { firstPaymentAt?: string | null }
  collectedOnBills?: number
  overview?: OverviewLists
}

interface OverviewLists {
  late?: Pick<StudentAccount, 'id' | 'studentId' | 'studentName' | 'familyId' | 'oldestDaysLate' | 'overdueAmount' | 'payerContact'>[]
  today?: PaymentsSummary
  latest?: Payment[]
  term?: { collectedOnBills: number; totalInvoiced: number; truncated: boolean }
  unread: ('late' | 'today' | 'latest' | 'term')[]
}

const PAGE = 100
// The server's largest page of accounts: most schools' late list is one read.
const LATE_PAGE = 200

export function useFinanceHome(schoolId: string, yearId: string | undefined, canRead: boolean) {
  const today = useSchoolToday()
  const timeZone = useSchoolTimeZone()

  // The frame already reads the current year; the list is read only for a year in the link, or when none is current.
  const current = useCurrentAcademicYear(schoolId)
  const needsList = !!yearId || current.data === null
  const years = useAcademicYears(schoolId, { enabled: needsList })
  const year = needsList ? (years.data?.find((y) => y.yearId === yearId) ?? years.data?.find((y) => y.isCurrent) ?? years.data?.[0]) : (current.data ?? undefined)
  const yearRead = needsList ? years : current
  const noYear = needsList && years.isSuccess && !year
  const periods = useGradingPeriods(schoolId, canRead ? year?.yearId : undefined)
  const term = periods.data?.find((p) => p.startDate.slice(0, 10) <= today && today <= p.endDate.slice(0, 10))
  const from = term?.startDate.slice(0, 10)
  const to = term?.endDate.slice(0, 10)
  const yearSummary = useDashboardSummary(
    schoolId,
    { academicYear: year?.name, include: 'overview', termFrom: from, termTo: to },
    { enabled: canRead && !!year && !periods.isLoading },
  )
  const summary = yearSummary.data as Summary | undefined
  const lists = summary?.overview
  const separate = canRead && (yearSummary.isError || (!!summary && !lists))
  const retryLists = () => yearSummary.refetch()
  const termSummary = useDashboardSummary(schoolId, { from, to }, { enabled: separate && !!term })

  const lateRead = useQuery({
    queryKey: [...paymentKeys.studentAccounts(schoolId), 'call-first'] as const,
    queryFn: async () => {
      let short = false
      const rows = await drainPages(
        async (cursor) => {
          const page = await getStudentAccounts(schoolId, { sort: 'owed', minDaysLate: CALL_AFTER_DAYS + 1, include: 'payerContact', limit: LATE_PAGE, ...(cursor ? { cursor } : {}) })
          // A server that ranks one page only says neither that it stopped nor how old each bill is.
          short ||= !!page.partial || (!page.hasMore && page.items.length === LATE_PAGE && page.items.every((a) => a.oldestDaysLate === undefined))
          return page
        },
        { maxPages: 20, keyOf: (a) => a.id },
      )
      return { rows, short }
    },
    enabled: separate && !!schoolId,
    staleTime: 60 * 1000,
  })

  const todaySummary = usePaymentsSummary(schoolId, { from: today, to: today }, { enabled: separate })
  const paymentsRead = useQuery({
    queryKey: [...paymentKeys.all, schoolId, 'overview-today'] as const,
    queryFn: () => getSchoolPayments(schoolId, { limit: PAGE }),
    enabled: separate && !!schoolId,
    staleTime: 60 * 1000,
  })

  const late = lists
    ? {
        data: lists.late ? { rows: lists.late as StudentAccount[], short: false } : undefined,
        isError: lists.unread.includes('late'),
        dataUpdatedAt: yearSummary.dataUpdatedAt,
        refetch: retryLists,
      }
    : lateRead
  const payments = lists ? { isError: lists.unread.includes('latest'), refetch: retryLists } : paymentsRead
  const todayTotals = lists ? lists.today : todaySummary.data
  const families = late.data && !late.data.short ? lateFamilies(late.data.rows) : null
  const termData = lists ? lists.term : (termSummary.data as Summary | undefined)
  const termWaiting = !lists && termSummary.isLoading
  const collected =
    term && termData?.collectedOnBills !== undefined && !termData.truncated
      ? { amount: termData.collectedOnBills, billed: termData.totalInvoiced, term: term.name }
      : (() => {
          const owed = summary ? owedSummary(summary) : null
          // Without a term, or a server that says what was paid on the term's bills, the year's figures.
          return owed?.ok && !termWaiting ? { amount: owed.paidSoFar.collected, billed: owed.paidSoFar.billed, term: undefined } : null
        })()

  const termFailed = periods.isError || (lists ? lists.unread.includes('term') : separate && !!term && termSummary.isError)
  const retryTerm = () => void (periods.isError ? periods.refetch() : lists ? retryLists() : termSummary.refetch())
  const totalFailed = lists ? lists.unread.includes('today') : todaySummary.isError
  const retryTotal = () => void (lists ? retryLists() : todaySummary.refetch())

  return {
    today,
    timeZone,
    termFailed,
    retryTerm,
    totalFailed,
    retryTotal,
    yearRead,
    loading: yearRead.isLoading || (!!year && (periods.isLoading || yearSummary.isLoading)),
    year,
    noYear,
    term,
    yearSummary,
    summary,
    owed: summary ? owedSummary(summary) : null,
    collected,
    counter: counterToday(summary?.cashToday, today),
    late,
    families: families?.whole ? families : null,
    received: todayTotals ? receivedOf(todayTotals) : null,
    payments,
    taken: takenToday(lists ? (lists.latest ?? []) : (paymentsRead.data?.items ?? []), today, timeZone).slice(0, LATEST_TODAY),
  }
}

export type FinanceHome = ReturnType<typeof useFinanceHome>
