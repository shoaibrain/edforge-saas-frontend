/**
 * The Collections report's reads (F-10): the school's years, the year's terms
 * and holidays, and one dashboard summary for the chosen period. The period is
 * the term in the address (`term`), `year` for the whole year, or by default
 * the term today falls in (else the whole year).
 */
import { useMemo } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicYears, useDashboardSummary, useGradingPeriods, useYearHolidays, type GradingPeriod } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { useSchoolToday } from '../../hooks/useSchoolToday'
import { useYearLabel } from '../../hooks/useYearLabel'
import { calendarKind, type ReportsSearch } from '../../lib/finance'
import { lowestMonth, reportGrades, reportMethods, reportMonths, reportTotals } from './report-model'

export const WHOLE_YEAR = 'year'

/** The term the address names, `null` for the whole year; by default the term today falls in. */
export function pickTerm(terms: readonly GradingPeriod[], wanted: string | undefined, today: string): GradingPeriod | null {
  if (wanted === WHOLE_YEAR) return null
  if (wanted) return terms.find((p) => p.termId === wanted) ?? null
  return terms.find((p) => p.isCurrent) ?? terms.find((p) => p.startDate.slice(0, 10) <= today && today <= p.endDate.slice(0, 10)) ?? null
}

export function useCollectionsReport() {
  const { i18n } = useTranslation('payments')
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as ReportsSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const ready = useFinanceSettingsReady()
  const today = useSchoolToday()
  const currency = useCurrency(settings, { platformLanguage: i18n.language })
  const { label: yearLabel } = useYearLabel()
  const kind = calendarKind(settings.calendarSystem)

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.isCurrent) ?? years[0]
  const termsQuery = useGradingPeriods(schoolId, year?.yearId)
  const terms = useMemo(() => [...(termsQuery.data ?? [])].sort((a, b) => a.startDate.localeCompare(b.startDate)), [termsQuery.data])
  const termsSettled = !year || termsQuery.isSuccess || termsQuery.isError
  const term = pickTerm(terms, search.term, today)
  const holidays = useYearHolidays(schoolId, year?.yearId).data

  const filters = term ? { academicYear: year?.name, from: term.startDate.slice(0, 10), to: term.endDate.slice(0, 10) } : { academicYear: year?.name }
  const summary = useDashboardSummary(schoolId, filters, { enabled: !!year?.name && termsSettled })
  const server = ready ? summary.data : undefined

  const months = useMemo(() => reportMonths(server, kind, holidays), [server, kind, holidays])
  const methods = useMemo(() => reportMethods(server?.paymentsByGatewayAmount), [server])
  const grades = useMemo(() => reportGrades(server?.byGradeLevel), [server])
  const totals = useMemo(() => reportTotals(server), [server])

  return {
    schoolId,
    kind,
    currency,
    today,
    year,
    yearName: yearLabel(year),
    terms,
    term,
    setTerm: (value: string | undefined) => void navigate({ to: '/reports', search: (prev: ReportsSearch) => ({ ...prev, term: value ?? WHOLE_YEAR }), replace: true }),
    yearsQuery,
    summary,
    noYear: yearsQuery.isSuccess && years.length === 0,
    loading: yearsQuery.isPending || !termsSettled || (!!year && (summary.isPending || !ready)),
    server,
    totals,
    months,
    lowest: lowestMonth(months),
    methods,
    grades,
    asOf: summary.dataUpdatedAt || null,
  }
}

export type CollectionsReport = ReturnType<typeof useCollectionsReport>
