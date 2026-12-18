/**
 * The Finance overview's reads (F-3), one hook for every width:
 *
 * - the school's years (the year the page is about);
 * - the year's dashboard summary: the lead (`overdueAccounts`), the owed
 *   model (`owedSummary`), cash today and today's latest payments;
 * - today's payments summary (the drawer and Received today);
 * - one ranked page of late accounts with their payer contact (the families
 *   to call first), never a drained list.
 */
import { useMemo } from 'react'
import { useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useIsSchoolAccountant, usePermission } from '@edforge/abac'
import type { DashboardSummary } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { owedSummary, useAcademicYears, useDashboardSummary, usePaymentsSummary, useSchoolPaymentHistory, useStudentAccountsInfinite } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { useSchoolTimeZone, useSchoolToday } from '../../hooks/useSchoolToday'
import { useYearLabel } from '../../hooks/useYearLabel'
import { paymentDay, paymentMoment, receivedOf, type OverviewSearch } from '../../lib/finance'
import { paymentStudentLine } from '../../lib/payment-targets'
import { ageingOf, callRows, leadOf, methodsToday, notStarted } from './overview-view'

/** Today's payments listed under Received today. */
export const LATEST_PAYMENTS = 5

/** Payments that hold the money they show: voided, refunded, pending and failed ones are not "collected". */
const COLLECTED = new Set(['completed', 'partially_refunded'])

export type RecentPayment = DashboardSummary['recentPayments'][number]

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
  const todaySummary = usePaymentsSummary(schoolId, { from: today, to: today })
  const late = useStudentAccountsInfinite(schoolId, CALL_FILTERS)
  // The summary's recent payments may carry no student (shoaibrain/edforge#1612). The Payments list's history has them:
  // read from its cache when Payments was opened, never fetched for these rows; otherwise a row is titled by its receipt.
  const history = useSchoolPaymentHistory(schoolId, { enabled: false }).data

  const server = settingsReady ? yearSummary.data : undefined
  const owed = useMemo(() => (server ? owedSummary(server) : null), [server])
  const received = settingsReady && todaySummary.data ? receivedOf(todaySummary.data) : null
  const latest = server ? latestToday(server.recentPayments, today, timeZone) : []
  const toCall = useMemo(() => callRows(late.items), [late.items])
  const asOf = [yearSummary.dataUpdatedAt, todaySummary.dataUpdatedAt].filter((n) => n > 0)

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
    todaySummary,
    noYear: yearsQuery.isSuccess && years.length === 0,
    server,
    owed,
    lead: server && owed ? leadOf(server, owed) : null,
    ageing: owed ? ageingOf(owed) : null,
    notStarted: server ? notStarted(server) : false,
    received,
    cashToCount: methodsToday(server?.cashToday, today)?.cash ?? null,
    latest,
    toCall,
    toCallQuery: late,
    asOf: asOf.length > 0 ? Math.min(...asOf) : null,
    studentOf: (pay: RecentPayment): string | null => paymentStudentLine(history?.find((h) => h.id === pay.id) ?? pay, t),
  }
}

export type FinanceOverview = ReturnType<typeof useFinanceOverview>
