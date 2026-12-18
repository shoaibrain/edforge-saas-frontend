/**
 * The Finance overview's reads (F-3), one hook for every width:
 *
 * - the school's years (the year the page is about);
 * - the year's dashboard summary: the lead (`overdueAccounts`), the owed
 *   model (`owedSummary`), and today at the counter (`cashToday`: the whole
 *   school's payments today, net of refunds, whatever the year) with today's
 *   latest payments. No separate payments summary is read (request budget);
 * - for an accountant, today's newest payments, to count their own drawer
 *   (the ones they took: `paidBy` is the services' user id, so it is matched
 *   against `serviceUserId`, never the Cognito `sub`);
 * - one ranked page of late accounts with their payer contact (the families
 *   to call first), never a drained list.
 */
import { useContext, useMemo } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { ABACContext, useIsSchoolAccountant, usePermission } from '@edforge/abac'
import type { DashboardSummary, Payment } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { getSchoolPayments, owedSummary, paymentKeys, useAcademicYears, useDashboardSummary, useSchoolPaymentHistory, useStudentAccountsInfinite } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { useSchoolTimeZone, useSchoolToday } from '../../hooks/useSchoolToday'
import { useYearLabel } from '../../hooks/useYearLabel'
import { paymentDay, paymentMoment, type OverviewSearch } from '../../lib/finance'
import { paymentStudentLine } from '../../lib/payment-targets'
import { ageingOf, callRows, lateMoneyOf, leadOf, methodsToday, noCallRowsReason, notStarted, ownDrawer, receivedToday } from './overview-view'

/** Today's payments listed under Received today. */
export const LATEST_PAYMENTS = 5

/** Payments that hold the money they show: voided, refunded, pending and failed ones are not "collected". */
const COLLECTED = new Set(['completed', 'partially_refunded'])

export type RecentPayment = DashboardSummary['recentPayments'][number]

/** Newest pages of payments read for an accountant's own drawer; a busier day says it counted only these. */
const DRAWER_PAGES = 3

const CALL_FILTERS = { sort: 'daysLate', include: 'payerContact', enrollment: 'active' } as const

function latestToday(payments: readonly RecentPayment[] | undefined, today: string, timeZone: string | undefined): RecentPayment[] {
  return (Array.isArray(payments) ? payments : [])
    .filter((p) => COLLECTED.has(p.status) && paymentDay({ paidAt: p.paidAt ?? null, createdAt: p.createdAt }, timeZone) === today)
    .sort((a, b) => paymentMoment({ paidAt: b.paidAt ?? null, createdAt: b.createdAt }).localeCompare(paymentMoment({ paidAt: a.paidAt ?? null, createdAt: a.createdAt })))
    .slice(0, LATEST_PAYMENTS)
}

export function useFinanceOverview() {
  const { t, i18n } = useTranslation('payments')
  const search = useSearch({ strict: false }) as OverviewSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const timeZone = useSchoolTimeZone()
  const currency = useCurrency(settings, { platformLanguage: i18n.language })
  const { label: labelOf } = useYearLabel()
  const accountant = useIsSchoolAccountant(schoolId)
  const canSetUp = usePermission('manage', 'billing', schoolId || undefined)

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: !!year?.name })
  const late = useStudentAccountsInfinite(schoolId, CALL_FILTERS)
  // The summary's recent payments may carry no student (shoaibrain/edforge#1612). The Payments list's history has them:
  // read from its cache when Payments was opened, never fetched for these rows; otherwise a row is titled by its receipt.
  const history = useSchoolPaymentHistory(schoolId, { enabled: false }).data

  const userId = useContext(ABACContext)?.user?.serviceUserId
  const own = accountant && userId ? userId : undefined
  const ownDay = useQuery({
    queryKey: [...paymentKeys.all, 'overview-own-drawer', schoolId, today] as const,
    queryFn: async () => {
      const rows: Payment[] = []
      let cursor: string | undefined
      for (let page = 0; page < DRAWER_PAGES; page++) {
        const res = await getSchoolPayments(schoolId, { limit: 100, ...(cursor ? { cursor } : {}) })
        rows.push(...res.items)
        const oldest = res.items.at(-1)
        // Newest first: once a page reaches an earlier day, today is all read.
        if (!res.hasMore || !res.lastEvaluatedKey || (oldest && paymentDay(oldest, timeZone) < today)) return { rows, short: false }
        cursor = res.lastEvaluatedKey
      }
      return { rows, short: true }
    },
    enabled: !!own && !!schoolId,
    staleTime: 30_000,
  })

  const server = settingsReady ? yearSummary.data : undefined
  const owed = useMemo(() => (server ? owedSummary(server) : null), [server])
  const received = server ? receivedToday(server.cashToday, today) : null
  const latest = server ? latestToday(server.recentPayments, today, timeZone) : []
  const toCall = useMemo(() => callRows(late.items), [late.items])
  const asOf = [yearSummary.dataUpdatedAt].filter((n) => n > 0)

  return {
    schoolId,
    settings,
    today,
    timeZone,
    currency,
    accountant,
    canSetUp,
    year,
    yearLabel: labelOf(year),
    yearsQuery,
    yearSummary,
    noYear: yearsQuery.isSuccess && years.length === 0,
    server,
    owed,
    lead: server && owed ? leadOf(server, owed) : null,
    noCallRows: noCallRowsReason(late.items, lateMoneyOf(owed)),
    ageing: owed ? ageingOf(owed) : null,
    notStarted: server ? notStarted(server) : false,
    received,
    /** The summary came back without today's figures (no `cashToday`, or another day's). */
    receivedUnknown: !!server && received === null,
    ownDrawer: own && ownDay.data ? { ...ownDrawer(ownDay.data.rows, today, timeZone, own), short: ownDay.data.short } : null,
    ownDrawerQuery: ownDay,
    // An accountant's drawer is their own; until their services id is known it waits rather than showing the school's.
    ownsDrawer: accountant,
    cashToCount: methodsToday(server?.cashToday, today)?.cash ?? null,
    latest,
    toCall,
    toCallQuery: late,
    asOf: asOf.length > 0 ? Math.min(...asOf) : null,
    studentOf: (pay: RecentPayment): string | null => paymentStudentLine(history?.find((h) => h.id === pay.id) ?? pay, t),
  }
}

export type FinanceOverview = ReturnType<typeof useFinanceOverview>
