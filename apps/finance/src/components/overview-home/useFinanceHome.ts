/**
 * The Finance overview's reads, one hook for every width. Each block reads for
 * itself, so one that fails leaves the others standing:
 *
 * - the year's dashboard summary: billed, collected, what is owed by age and
 *   what was taken at the counter today;
 * - the current term's summary, for "collected this term";
 * - the late accounts with who to phone;
 * - today's payments (their count and sum, and the latest rows).
 */
import { useQuery } from '@tanstack/react-query'
import {
  drainPages,
  getSchoolPayments,
  getStudentAccounts,
  owedSummary,
  paymentKeys,
  useAcademicYears,
  useDashboardSummary,
  useGradingPeriods,
  usePaymentsSummary,
} from '@edforge/finance-services'
import type { DashboardSummary } from '@edforge/types'
import { useSchoolTimeZone, useSchoolToday } from '../../hooks/useSchoolToday'
import { CALL_AFTER_DAYS, LATEST_TODAY, counterToday, lateFamilies, takenToday } from '../../lib/money/home'
import { receivedOf } from '../../lib/finance'

/** Newer server fields the pinned contract does not list yet. */
type Summary = Omit<DashboardSummary, 'cashToday'> & {
  cashToday?: NonNullable<DashboardSummary['cashToday']> & { firstPaymentAt?: string | null }
  collectedOnBills?: number
}

const PAGE = 100
// The server's largest page of accounts: most schools' late list is one read.
const LATE_PAGE = 200

export function useFinanceHome(schoolId: string, yearId: string | undefined, canRead: boolean) {
  const today = useSchoolToday()
  const timeZone = useSchoolTimeZone()

  const years = useAcademicYears(schoolId)
  const year = years.data?.find((y) => y.yearId === yearId) ?? years.data?.find((y) => y.isCurrent) ?? years.data?.[0]
  const noYear = years.isSuccess && !year
  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: canRead && !!year })
  const periods = useGradingPeriods(schoolId, canRead ? year?.yearId : undefined)
  const term = periods.data?.find((p) => p.startDate.slice(0, 10) <= today && today <= p.endDate.slice(0, 10))
  const termSummary = useDashboardSummary(
    schoolId,
    { from: term?.startDate.slice(0, 10), to: term?.endDate.slice(0, 10) },
    { enabled: canRead && !!term },
  )

  const late = useQuery({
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
    enabled: canRead && !!schoolId,
    staleTime: 60 * 1000,
  })

  const todaySummary = usePaymentsSummary(schoolId, { from: today, to: today }, { enabled: canRead })
  const payments = useQuery({
    queryKey: [...paymentKeys.all, schoolId, 'overview-today'] as const,
    queryFn: () => getSchoolPayments(schoolId, { limit: PAGE }),
    enabled: canRead && !!schoolId,
    staleTime: 60 * 1000,
  })

  const summary = yearSummary.data as Summary | undefined
  const families = late.data && !late.data.short ? lateFamilies(late.data.rows) : null
  const termData = termSummary.data as Summary | undefined
  const collected =
    term && termData?.collectedOnBills !== undefined && !termData.truncated
      ? { amount: termData.collectedOnBills, billed: termData.totalInvoiced, term: term.name }
      : (() => {
          const owed = summary ? owedSummary(summary) : null
          // Without a term, or a server that says what was paid on the term's bills, the year's figures.
          return owed?.ok && !periods.isLoading && !termSummary.isLoading ? { amount: owed.paidSoFar.collected, billed: owed.paidSoFar.billed, term: undefined } : null
        })()

  return {
    today,
    timeZone,
    years,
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
    todaySummary,
    received: todaySummary.data ? receivedOf(todaySummary.data) : null,
    payments,
    taken: takenToday(payments.data?.items ?? [], today, timeZone).slice(0, LATEST_TODAY),
  }
}

export type FinanceHome = ReturnType<typeof useFinanceHome>
