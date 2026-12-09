/**
 * The Finance overview's reads (S10-02, P-3 board 2), one hook for every
 * width so the phone, the tablet and the desktop show the same figures:
 *
 * - the school's years (the year chip);
 * - the year's dashboard summary (`academicYear`): billed, collected, the
 *   owed model (`owedSummary`: not due + late by age, previous dues apart),
 *   drafts, due this week, money by method and today's latest payments;
 * - today's payments summary (the Today panel), the same read Today makes.
 *
 * Three reads, two waves (the summary waits for the year's name). Nothing
 * reads a whole-school list. A malformed or partial summary gives no owed
 * figure (`owedSummary` says why), never a 0.
 */
import { useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import type { DashboardSummary } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { owedSummary, useAcademicYears, useDashboardSummary, usePaymentsSummary, useSchoolPaymentHistory } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { useSchoolTimeZone, useSchoolToday } from '../../hooks/useSchoolToday'
import { useYearLabel } from '../../hooks/useYearLabel'
import { paymentDay, paymentMoment, receivedOf, type OverviewSearch } from '../../lib/finance'
import { paymentStudentLine } from '../../lib/payment-targets'
import { bandColumns, methodShares, methodsToday } from './overview-view'

/** The latest payments in the Today panel (board 2). */
export const LATEST_PAYMENTS = 3

/** Payments that hold the money they show: voided, refunded, pending and failed ones are not "collected". */
const COLLECTED = new Set(['completed', 'partially_refunded'])

export type RecentPayment = DashboardSummary['recentPayments'][number]

/** Today's latest payments that kept their money, newest first. */
export function latestToday(payments: readonly RecentPayment[] | undefined, today: string, timeZone: string | undefined, limit = LATEST_PAYMENTS): RecentPayment[] {
  return (Array.isArray(payments) ? payments : [])
    .filter((p) => COLLECTED.has(p.status) && paymentDay({ paidAt: p.paidAt ?? null, createdAt: p.createdAt }, timeZone) === today)
    .sort((a, b) => paymentMoment({ paidAt: b.paidAt ?? null, createdAt: b.createdAt }).localeCompare(paymentMoment({ paidAt: a.paidAt ?? null, createdAt: a.createdAt })))
    .slice(0, limit)
}

export function useFinanceOverview() {
  const { t, i18n } = useTranslation('payments')
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as OverviewSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const timeZone = useSchoolTimeZone()
  const currency = useCurrency(settings, { platformLanguage: i18n.language })
  const { label: labelOf, options: yearOptions } = useYearLabel()

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: !!year?.name })
  const todaySummary = usePaymentsSummary(schoolId, { from: today, to: today })
  // The summary's recent payments carry no student (shoaibrain/edforge#1612). The Payments list's history has them:
  // read from its cache when Payments was opened, never fetched for these rows; otherwise a row is titled by its receipt.
  const history = useSchoolPaymentHistory(schoolId, { enabled: false }).data

  const server = settingsReady ? yearSummary.data : undefined
  const owed = useMemo(() => (server ? owedSummary(server) : null), [server])
  const columns = useMemo(() => (server && owed ? bandColumns(server, owed) : null), [server, owed])
  const received = settingsReady && todaySummary.data ? receivedOf(todaySummary.data) : null
  const latest = server ? latestToday(server.recentPayments, today, timeZone) : []
  const noYear = yearsQuery.isSuccess && years.length === 0

  return {
    schoolId,
    settings,
    today,
    timeZone,
    currency,
    years,
    year,
    yearLabel: labelOf(year),
    yearOptions: yearOptions(years),
    setYear: (yearId: string) => void navigate({ to: '/', search: (prev: Record<string, unknown>) => ({ ...prev, year: yearId }), replace: true }),
    yearsQuery,
    yearSummary,
    todaySummary,
    noYear,
    server,
    owed,
    columns,
    methods: server ? methodShares(server.paymentsByGatewayAmount) : null,
    payments: server ? paymentCount(server.paymentsByGateway) : null,
    received,
    todayMethods: methodsToday(server?.cashToday, today),
    latest,
    studentOf: (pay: RecentPayment): string | null => paymentStudentLine(history?.find((h) => h.id === pay.id) ?? pay, t),
  }
}

/** Completed payments in the summary's period: the per-gateway counts added up; null when the server sends none. */
function paymentCount(byGateway: DashboardSummary['paymentsByGateway'] | undefined): number | null {
  if (!byGateway || typeof byGateway !== 'object') return null
  const counts = Object.values(byGateway)
  if (counts.length === 0 || !counts.every((n) => typeof n === 'number' && Number.isFinite(n))) return null
  return counts.reduce((n, c) => n + c, 0)
}

export type FinanceOverview = ReturnType<typeof useFinanceOverview>
