/**
 * Finance Overview (Wave 3).
 *
 * Route: /finance. Opens on the whole academic year (owner decision); a month
 * on the chart or Today narrows it. The figures are the server's: one
 * dashboard summary for the year, one per school month up to this one, one
 * for the whole school (owed now, by grade), the student accounts summary,
 * and one page of the latest payments for today at the counter. The URL
 * holds the state (validateOverviewSearch).
 */
import { useMemo } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Plus, Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, YearChip, cn } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { readApiError } from '@edforge/api-client/errors'
import { useAcademicYears, useActiveAgreements, useDashboardSummaries, useDashboardSummary, useFeeStructures, useRecentPayments, useSchoolOpenInvoices, useStudentAccountSummary } from '@edforge/finance-services'
import { useAppStore } from '../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../layouts/FinanceLayout'
import { useSchoolToday } from '../hooks/useSchoolToday'
import { agingOf, calendarKind, comingDue, counterDay, dayLabel, dayRunsPastPage, feeGroupsOf, monthFirstDay, monthKey, monthLastDay, monthName, monthOf, monthPeriod, owedByGrade, parseMonthKey, yearMonths, type OverviewSearch } from '../lib/finance'
import { roundMoney } from '../utils/amount'
import { gradeLabelOf } from '../components/billing/generate-invoice/labels'
import { OverviewBand, type OwedBand } from '../components/overview/OverviewBand'
import { buildOverview, type OverviewPeriod } from '../components/overview/overview-view'
import { needsYou } from '../components/overview/needs-you'
import { ByFee, NeedsYou, OwedByGrade } from '../components/overview/OverviewCards'
import { AgreementsCard, ComingDue, Counter, Latest } from '../components/overview/OverviewSide'
import { nextBillingDay } from '../components/configuration/fee-form/fee-form-model'

const ACT = 'inline-flex h-10 items-center gap-2 rounded-xl pl-1.5 pr-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const TILE = 'grid h-7 w-7 place-items-center rounded-lg'
const PAST_MONTH_STALE = 5 * 60 * 1000

export function Overview() {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as OverviewSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { format, formatCompact } = useCurrency(settings, { platformLanguage: i18n.language })
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const set = (patch: Partial<OverviewSearch>) => void navigate({ to: '/', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })
  const money = (n: number) => (settingsReady ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')
  const short = (n: number) => (settingsReady ? formatCompact(n) : '—')

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const period: OverviewPeriod = search.period === 'today' ? { kind: 'today' } : search.period && parseMonthKey(search.period) ? { kind: 'month', key: search.period } : { kind: 'year' }

  const months = useMemo(() => (year?.startDate ? yearMonths(year.startDate, calendar) : []), [year?.startDate, calendar])
  const currentKey = monthKey(monthOf(today, calendar))
  const started = useMemo(() => months.filter((m) => monthKey(m) <= currentKey), [months, currentKey])
  const yearFilters = !year ? undefined : months.length ? { academicYear: year.name, from: monthFirstDay(months[0], calendar), to: monthLastDay(months[months.length - 1], calendar) } : { academicYear: year.name }
  const yearQuery = useDashboardSummary(schoolId, yearFilters, { enabled: !!yearFilters })
  const monthQueries = useDashboardSummaries(
    schoolId,
    year ? started.map((m) => ({ filters: { academicYear: year.name, ...monthPeriod(m, calendar) }, staleTime: monthKey(m) < currentKey ? PAST_MONTH_STALE : undefined })) : [],
  )
  const todayQuery = useDashboardSummary(schoolId, { academicYear: year?.name, from: today, to: today }, { enabled: !!year && period.kind === 'today' })
  const schoolQuery = useDashboardSummary(schoolId)
  const accountsQuery = useStudentAccountSummary(schoolId)
  const recentQuery = useRecentPayments(schoolId)
  const agreementsQuery = useActiveAgreements(schoolId)
  const openQuery = useSchoolOpenInvoices(schoolId)
  const structures = useFeeStructures(schoolId).data

  const monthSummaries = months.map((m) => monthQueries[started.findIndex((s) => monthKey(s) === monthKey(m))]?.data)
  const recent = useMemo(() => recentQuery.data?.items ?? [], [recentQuery.data])
  const counter = useMemo(() => counterDay(recent, today, settings.timezone), [recent, today, settings.timezone])
  const counterPartial = !!recentQuery.data && dayRunsPastPage(recentQuery.data, today, settings.timezone)
  const figures = buildOverview({ months, monthSummaries, year: yearQuery.data, todaySummary: todayQuery.data, counter, period, today, kind: calendar })

  const accounts = accountsQuery.data
  const school = schoolQuery.data
  const owed = useMemo<OwedBand>(() => {
    const aging = school ? agingOf(school) : { notDue: 0, d1_30: 0, d31_60: 0, d60plus: 0, total: 0 }
    const total = accounts?.totalOutstanding ?? 0
    return { owed: total, owing: accounts?.accountsWithBalance ?? 0, accounts: accounts?.totalAccounts ?? 0, notDue: aging.notDue, d1_30: aging.d1_30, d31_60: aging.d31_60, d60plus: aging.d60plus, rest: roundMoney(Math.max(0, total - aging.total)) }
  }, [accounts, school])
  const truncated = !!accounts?.truncated || [yearQuery.data, school, period.kind === 'today' ? todayQuery.data : undefined, ...monthSummaries].some((s) => s?.truncated)

  const agreements = agreementsQuery.data?.items
  const needs = useMemo(
    () => needsYou({ summary: yearQuery.data, fees: Array.isArray(structures) ? structures : [], agreements: agreements ?? [], years, yearId: year?.yearId, today }),
    [yearQuery.data, structures, agreements, years, year?.yearId, today],
  )
  const grades = useMemo(() => (school ? owedByGrade(school) : { rows: [], more: 0 }), [school])
  const feeGroups = useMemo(() => (yearQuery.data ? feeGroupsOf(yearQuery.data) : []), [yearQuery.data])
  const dueDays = useMemo(() => comingDue(openQuery.data ?? [], today, 35), [openQuery.data, today])

  const monthIndex = period.kind === 'month' ? figures.strip.findIndex((m) => m.key === period.key) : -1
  const periodLoading =
    !settingsReady ||
    !yearQuery.data ||
    (period.kind === 'today' && (!todayQuery.data || !recentQuery.data)) ||
    (period.kind === 'month' && monthIndex >= 0 && period.key <= currentKey && !monthSummaries[monthIndex])
  const periodName = period.kind === 'today'
    ? k('period.today', { date: dayLabel(today, calendar, lang) })
    : period.kind === 'month'
      ? (() => { const m = parseMonthKey(period.key)!; return `${monthName(m, calendar, lang)} ${m.year}` })()
      : k(year?.endDate && year.endDate < today ? 'period.yearEnded' : 'period.year', { year: year?.name ?? '' })

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('overview.selectSchoolDescription')}</div>
  const failed = [yearQuery, schoolQuery, accountsQuery, recentQuery, ...monthQueries].filter((q) => q.isError)
  if (failed.length) {
    const noAccess = failed.some((q) => readApiError(q.error).code === 'FINANCE_STAFF_REQUIRED')
    return (
      <div className="p-6">
        <h1 className="sr-only">{k('title')}</h1>
        <InlineAlert variant="danger">
          {noAccess ? k('noAccess') : (
            <span className="flex flex-wrap items-center gap-3">
              {k('error')}
              <button type="button" className="font-semibold underline" onClick={() => failed.forEach((q) => void q.refetch())}>{k('retry')}</button>
            </span>
          )}
        </InlineAlert>
      </div>
    )
  }

  const todayOn = period.kind === 'today'
  const head = (
    <>
      {years.length > 0 && (
        <YearChip
          years={years.map((y) => ({ yearId: y.yearId, name: y.name, isCurrent: y.isCurrent }))}
          value={year?.yearId ?? ''}
          onChange={(yearId) => set({ year: yearId, period: undefined })}
          hue="gold"
          labels={{ label: k('year.label'), current: k('year.current'), closed: k('year.closed'), change: (y, state) => k('year.change', { year: y, state }) }}
        />
      )}
      <button
        type="button"
        aria-pressed={todayOn}
        onClick={() => set({ period: todayOn ? undefined : 'today' })}
        className={cn('inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]', todayOn ? 'border-transparent bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]' : 'border-[rgb(var(--border-primary)/0.45)] text-[rgb(var(--text-secondary))]')}
      >
        {k('today')} <span className="font-normal opacity-80">{dayLabel(today, calendar, lang)}</span>
      </button>
      <span>{k('showing')} <b className="font-semibold text-[rgb(var(--text-primary))]">{periodName}</b></span>
      <span className="flex-1" />
      <span className="ml-auto flex items-center gap-2" role="group" aria-label={k('actions')}>
        <Link to="/payments/record" className={cn(ACT, 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]')}>
          <span className={cn(TILE, 'bg-[rgb(var(--crayon-orange-ink))] text-[rgb(var(--crayon-orange-soft))]')}><Wallet className="h-4 w-4" aria-hidden="true" /></span>
          {k('takePayment')}
        </Link>
        <Link to="/invoices/generate" className={cn(ACT, 'bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]')}>
          <span className={cn(TILE, 'bg-[rgb(var(--action-primary-fg)/0.18)]')}><Plus className="h-4 w-4" aria-hidden="true" /></span>
          {k('bill')}
        </Link>
      </span>
    </>
  )

  return (
    <div className="flex flex-col gap-5 p-6">
      <h1 className="sr-only">{k('title')}</h1>
      <OverviewBand
        figures={figures}
        owed={owed}
        period={period}
        periodName={periodName}
        calendar={calendar}
        lang={lang}
        loading={periodLoading}
        owedLoading={!settingsReady || !accounts || !school}
        money={money}
        short={short}
        head={head}
        onMonth={(key) => set({ period: key && key !== 'today' ? key : undefined })}
        accountsLink={<Link to="/accounts" className="whitespace-nowrap font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline">{k('owed.link')}</Link>}
      />
      {truncated && <p className="-mt-3 text-xs text-[rgb(var(--text-tertiary))]">{k('truncated')}</p>}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <NeedsYou needs={needs} yearId={year?.yearId} money={money} loading={!yearQuery.data} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <OwedByGrade rows={grades.rows} more={grades.more} money={money} short={short} gradeLabel={gradeLabel} loading={!school} />
            <ByFee groups={feeGroups} yearName={year?.name ?? ''} short={short} loading={!yearQuery.data} />
          </div>
          <ComingDue days={dueDays} picked={search.due} onPick={(due) => set({ due })} nextMonthStart={nextBillingDay(today, calendar)} calendar={calendar} lang={lang} money={money} short={short} loading={!openQuery.isSuccess} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <Counter day={counter} dayName={dayLabel(today, calendar, lang)} money={money} loading={!recentQuery.data} partial={counterPartial} />
          <Latest payments={recent} invoices={yearQuery.data?.recentInvoices ?? []} timeZone={settings.timezone} calendar={calendar} lang={lang} money={money} loading={!recentQuery.data || !yearQuery.data} />
          <AgreementsCard agreements={agreements ?? []} coverage={yearQuery.data?.agreementCoverage} today={today} money={money} loading={!yearQuery.data} />
        </div>
      </div>
    </div>
  )
}

export default Overview
