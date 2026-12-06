/**
 * Finance Overview (Wave 3).
 *
 * Route: /finance. Opens on the whole academic year (owner decision); a month
 * on the chart or Today narrows it. The year's billed totals, its drafts, the
 * agreements in force and By fee come from one server summary of the year.
 * Every other figure is the one Invoices, Payments and Student accounts show,
 * computed from the same loaded data with the same rules, so the pages agree.
 * The URL holds the state (validateOverviewSearch). Export audit downloads the
 * school's finance activity log, which spans every page, so it sits here.
 * Phones branch before the year's whole-school reads: upright, PortraitOverview
 * (#756 §6.4, board F1); on its side, PhoneOverview (#717 A3).
 */
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Download, FileSignature, Plus, Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { InlineAlert, YearChip, cn, useIsPhone, useIsPhonePortrait } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicYears, useDashboardSummary, useFeeStructures, useSchoolAgreements, useSchoolOpenInvoices, useSchoolPaymentHistory, useSchoolStudentAccounts, useStudentAccountSummary, useYearInvoices } from '@edforge/finance-services'
import { useAppStore } from '../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../layouts/FinanceLayout'
import { useSchoolToday } from '../hooks/useSchoolToday'
import { useYearLabel } from '../hooks/useYearLabel'
import { calendarKind, comingDue, counterDay, dayLabel, feeGroupsOf, lateByGrade, monthName, paidAhead, parseMonthKey, previousDuesOf, yearBilledOf, yearMonths, type OverviewSearch } from '../lib/finance'
import { gradeLabelOf } from '../components/billing/generate-invoice/labels'
import { compareGrades } from '../components/billing/generate-invoice/selection'
import { collapseFees } from '../components/billing/generate-invoice/catalog'
import { buildAccountRows, buildAccountsView } from '../components/billing/accounts-list/accounts-view'
import { OverviewBand } from '../components/overview/OverviewBand'
import { buildOverview, type OverviewPeriod } from '../components/overview/overview-view'
import { needsYou } from '../components/overview/needs-you'
import { ByFee, LateByGrade, NeedsYou } from '../components/overview/OverviewCards'
import { AgreementsCard, ComingDue, Counter, Latest } from '../components/overview/OverviewSide'
import { nextBillingDay } from '../components/configuration/fee-form/fee-form-model'
import { AuditExportDialog } from '../components/billing/audit/AuditExportDialog'
import { useLocalNumbers } from '../hooks/useLocalNumbers'
import { YearUnavailable } from '../components/shared/YearUnavailable'
import { PhoneOverview } from './phone/PhoneOverview'
import { PortraitOverview } from './phone/PortraitOverview'

const ACT = 'inline-flex h-10 items-center gap-2 rounded-xl pl-1.5 pr-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const TILE = 'grid h-7 w-7 place-items-center rounded-lg'
const ONCE = new Set(['one_time', 'annual'])

export function Overview() {
  const isPhone = useIsPhone()
  const portrait = useIsPhonePortrait()
  if (!isPhone) return <DesktopOverview />
  return portrait ? <PortraitOverview /> : <PhoneOverview />
}

function DesktopOverview() {
  const { t, i18n } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.${key}`, vals(o))
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as OverviewSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const managesBilling = usePermission('manage', 'billing', schoolId)
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { format, formatCompact } = useCurrency(settings, { platformLanguage: i18n.language })
  const gradeLabel = (g: string) => gradeLabelOf(g, t)
  const set = (patch: Partial<OverviewSearch>) => void navigate({ to: '/', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })
  const [auditOpen, setAuditOpen] = useState(false)

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label: labelOf, options: yearOptions } = useYearLabel()
  const yearLabel = labelOf(year)
  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: !!year?.name })
  const invoicesQuery = useYearInvoices(schoolId, year?.name)
  const paymentsQuery = useSchoolPaymentHistory(schoolId)
  const accountsQuery = useSchoolStudentAccounts(schoolId)
  const openQuery = useSchoolOpenInvoices(schoolId)
  const summary = useStudentAccountSummary(schoolId).data
  const agreements = useSchoolAgreements(schoolId).data?.items
  const structures = useFeeStructures(schoolId).data

  const ready = settingsReady && !!year && yearSummary.isSuccess && invoicesQuery.isSuccess && paymentsQuery.isSuccess && accountsQuery.isSuccess && openQuery.isSuccess
  const server = yearSummary.data
  const money = (n: number) => (ready ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')
  const short = (n: number) => (ready ? formatCompact(n) : '—')

  const months = useMemo(() => (year?.startDate ? yearMonths(year.startDate, calendar) : []), [year?.startDate, calendar])
  const period: OverviewPeriod = search.period === 'today' ? { kind: 'today' } : search.period && parseMonthKey(search.period) ? { kind: 'month', key: search.period } : { kind: 'year' }
  const figures = useMemo(
    () => buildOverview({ months, invoices: invoicesQuery.data ?? [], payments: paymentsQuery.data ?? [], year: server ? yearBilledOf(server) : { billed: 0, paid: 0, invoices: 0 }, period, today, timeZone: settings.timezone, kind: calendar }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- period is derived from search.period
    [months, invoicesQuery.data, paymentsQuery.data, server, search.period, today, settings.timezone, calendar],
  )
  const onAgreement = useMemo(
    () => new Set((agreements ?? []).filter((a) => a.status === 'active' && a.effectiveTo >= today && a.effectiveFrom <= today).flatMap((a) => a.studentIds)),
    [agreements, today],
  )
  const onceFees = useMemo(
    () => new Set(collapseFees((Array.isArray(structures) ? structures : []).filter((f) => f.isActive !== false), today).filter((r) => ONCE.has(r.fee.frequency)).flatMap((r) => r.copyIds)),
    [structures, today],
  )
  const accountRows = useMemo(
    () => buildAccountRows({ accounts: accountsQuery.data ?? [], openInvoices: openQuery.data ?? [], invoices: invoicesQuery.data ?? [], onAgreement, onceFees, today }),
    [accountsQuery.data, openQuery.data, invoicesQuery.data, onAgreement, onceFees, today],
  )
  const accounts = useMemo(
    () => buildAccountsView({ all: accountRows, search: {}, gradeLabel, compareGrades }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- gradeLabel follows t
    [accountRows, t],
  )
  // Student accounts takes its headline from the server summary when it is whole: the same here.
  const owed = summary && !summary.truncated ? { ...accounts.band, owed: summary.totalOutstanding, owing: summary.accountsWithBalance, accounts: summary.totalAccounts } : accounts.band
  const ahead = paidAhead(accountsQuery.data ?? [])
  const needs = useMemo(
    () => needsYou({ rows: accountRows, invoices: invoicesQuery.data ?? [], drafts: server?.draftTotals ?? { count: 0, amount: 0 }, fees: Array.isArray(structures) ? structures : [], agreements: agreements ?? [], years, yearId: year?.yearId, today, kind: calendar }),
    [accountRows, invoicesQuery.data, server, structures, agreements, years, year?.yearId, today, calendar],
  )
  const grades = lateByGrade(owed.byGrade)
  const dueDays = useMemo(() => comingDue(openQuery.data ?? [], today, 35), [openQuery.data, today])
  const counter = useMemo(() => counterDay(paymentsQuery.data ?? [], today, settings.timezone), [paymentsQuery.data, today, settings.timezone])
  const feeGroups = useMemo(() => (server ? feeGroupsOf(server) : []), [server])

  const periodName = period.kind === 'today'
    ? k('period.today', { date: dayLabel(today, calendar, lang) })
    : period.kind === 'month'
      ? (() => { const m = parseMonthKey(period.key)!; return `${monthName(m, calendar, lang)} ${m.year}` })()
      : k(year?.endDate && year.endDate < today ? 'period.yearEnded' : 'period.year', { year: yearLabel })

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('overview.selectSchoolDescription')}</div>
  if (yearsQuery.isError) {
    return (
      <div className="p-6">
        <h1 className="sr-only">{k('title')}</h1>
        <YearUnavailable error={yearsQuery.error} onRetry={() => void yearsQuery.refetch()} />
      </div>
    )
  }
  // NET-3: Retry reads again only what failed; the other whole-list reads are already in hand.
  const retryFailed = () => {
    for (const q of [yearSummary, invoicesQuery, paymentsQuery, accountsQuery, openQuery]) if (q.isError) void q.refetch()
  }
  if (yearSummary.isError || invoicesQuery.isError || paymentsQuery.isError || accountsQuery.isError || openQuery.isError) {
    return (
      <div className="p-6">
        <h1 className="sr-only">{k('title')}</h1>
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {k('error')}
            <button type="button" className="font-semibold underline" onClick={retryFailed}>{k('retry')}</button>
          </span>
        </InlineAlert>
      </div>
    )
  }

  const todayOn = period.kind === 'today'
  const head = (
    <>
      {years.length > 0 && (
        <YearChip
          years={yearOptions(years)}
          value={year?.yearId ?? ''}
          onChange={(yearId) => set({ year: yearId, period: undefined })}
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
        {/* Agreements left the sidebar (S2-15): a header link until the overviews sprint. */}
        {managesBilling && (
          <Link to="/agreements" className={cn(ACT, 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]')}>
            <span className={cn(TILE, 'bg-[rgb(var(--crayon-teal-ink))] text-[rgb(var(--crayon-teal-soft))]')}><FileSignature className="h-4 w-4" aria-hidden="true" /></span>
            {k('agreements.title')}
          </Link>
        )}
        <button type="button" className={cn(ACT, 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]')} onClick={() => setAuditOpen(true)}>
          <span className={cn(TILE, 'bg-[rgb(var(--crayon-blue-ink))] text-[rgb(var(--crayon-blue-soft))]')}><Download className="h-4 w-4" aria-hidden="true" /></span>
          {k('audit.action')}
        </button>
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
        paidAhead={ahead}
        previousDues={previousDuesOf(server)}
        period={period}
        periodName={periodName}
        calendar={calendar}
        lang={lang}
        loading={!ready}
        money={money}
        short={short}
        head={head}
        onMonth={(key) => set({ period: key && key !== 'today' ? key : undefined })}
        accountsLink={<Link to="/accounts" className="whitespace-nowrap font-semibold text-[rgb(var(--crayon-violet-ink))] hover:underline">{k('owed.link')}</Link>}
      />
      {server?.truncated && <InlineAlert variant="warning">{k('truncated', { year: yearLabel })}</InlineAlert>}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-5">
          <NeedsYou needs={needs} money={money} loading={!ready} />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <LateByGrade rows={grades.rows} more={grades.more} money={money} short={short} gradeLabel={gradeLabel} loading={!ready} />
            <ByFee groups={feeGroups} yearName={yearLabel} short={short} loading={!ready} />
          </div>
          <ComingDue days={dueDays} picked={search.due} onPick={(due) => set({ due })} nextMonthStart={nextBillingDay(today, calendar)} calendar={calendar} lang={lang} money={money} short={short} loading={!ready} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <Counter day={counter} dayName={dayLabel(today, calendar, lang)} money={money} loading={!ready} />
          <Latest payments={paymentsQuery.data ?? []} invoices={invoicesQuery.data ?? []} timeZone={settings.timezone} calendar={calendar} lang={lang} money={money} loading={!ready} />
          <AgreementsCard agreements={agreements ?? []} coverage={server?.agreementCoverage ?? { activeAgreements: 0, studentsCovered: 0 }} today={today} money={money} loading={!ready} />
        </div>
      </div>
      {auditOpen && <AuditExportDialog schoolId={schoolId} settings={settings} today={today} onClose={() => setAuditOpen(false)} />}
    </div>
  )
}

export default Overview
