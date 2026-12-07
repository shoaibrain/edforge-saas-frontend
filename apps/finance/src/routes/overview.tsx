/**
 * Finance Overview (Wave 3).
 *
 * Route: /finance. Opens on the whole academic year (owner decision); a month
 * on the chart or Today narrows it. Every figure is a server summary's, never
 * a whole-school list (S4-06):
 * - the year's dashboard summary: billed and paid, drafts, the owed model
 *   (`owedSummary`: owed, not due, late by age, previous dues apart), Needs
 *   you, By fee, the latest payments and bills, agreements in force;
 * - the period's payments summary (the same days Payments reads), and
 *   today's for the counter;
 * - the accounts summary: how many accounts owe, of how many.
 * A picked month or Today reads the dashboard summary narrowed to its days,
 * once it is picked. The URL holds the state (validateOverviewSearch). Export
 * audit downloads the school's finance activity log, which spans every page,
 * so it sits here. Phones branch first: upright, PortraitOverview (#756
 * §6.4, board F1); on its side, PhoneOverview (#717 A3).
 */
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { Download, FileSignature, Plus, Wallet } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermission } from '@edforge/abac'
import { InlineAlert, PageActions, PageHero, YearChip, cn, useIsPhone, useIsPhonePortrait } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { owedSummary, useAcademicYears, useDashboardSummary, usePaymentsSummary, useSchoolPaymentHistory, useStudentAccountSummary } from '@edforge/finance-services'
import { useAppStore } from '../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../layouts/FinanceLayout'
import { useSchoolToday } from '../hooks/useSchoolToday'
import { useYearLabel } from '../hooks/useYearLabel'
import { calendarKind, dayLabel, feeGroupsOf, monthKey, monthName, monthsPeriod, parseMonthKey, receivedOf, yearBilledOf, yearMonths, type OverviewSearch } from '../lib/finance'
import { paymentStudentLine } from '../lib/payment-targets'
import { OverviewBand } from '../components/overview/OverviewBand'
import { buildOverview, methodsToday, type OverviewPeriod } from '../components/overview/overview-view'
import { phoneNeedsYou } from '../components/overview/needs-you'
import { ByFee, NeedsYou } from '../components/overview/OverviewCards'
import { AgreementsCard, Counter, Latest, type LatestPayment } from '../components/overview/OverviewSide'
import { AuditExportDialog } from '../components/billing/audit/AuditExportDialog'
import { useLocalNumbers } from '../hooks/useLocalNumbers'
import { YearUnavailable } from '../components/shared/YearUnavailable'
import { PhoneOverview } from './phone/PhoneOverview'
import { PortraitOverview } from './phone/PortraitOverview'

const ACT = 'inline-flex h-10 items-center gap-2 rounded-xl pl-1.5 pr-3.5 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const TILE = 'grid h-7 w-7 place-items-center rounded-lg'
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
  const set = (patch: Partial<OverviewSearch>) => void navigate({ to: '/', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })
  const [auditOpen, setAuditOpen] = useState(false)

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label: labelOf, options: yearOptions } = useYearLabel()
  const yearLabel = labelOf(year)
  const months = useMemo(() => (year?.startDate ? yearMonths(year.startDate, calendar) : []), [year?.startDate, calendar])
  const period: OverviewPeriod = search.period === 'today' ? { kind: 'today' } : search.period && parseMonthKey(search.period) ? { kind: 'month', key: search.period } : { kind: 'year' }
  const pickedMonth = period.kind === 'month' ? months.find((m) => monthKey(m) === period.key) : undefined
  // The days each summary covers: the year's months as Payments reads them, the picked month's, or today.
  const yearDays = monthsPeriod(months, calendar, year)
  const pickedDays = period.kind === 'today' ? { from: today, to: today } : pickedMonth ? monthsPeriod([pickedMonth], calendar, year) : undefined

  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: !!year?.name })
  const pickedSummary = useDashboardSummary(schoolId, { ...pickedDays, academicYear: year?.name }, { enabled: !!year?.name && !!pickedDays })
  const periodPayments = usePaymentsSummary(schoolId, period.kind === 'year' ? yearDays : pickedDays, { enabled: !!(period.kind === 'year' ? yearDays : pickedDays) })
  const todayPayments = usePaymentsSummary(schoolId, { from: today, to: today })
  const accountsSummary = useStudentAccountSummary(schoolId)
  // The summary's recent payments carry no student (shoaibrain/edforge#1612). The Payments list's history has them:
  // read from its cache when Payments was opened, never fetched for these rows; otherwise a row is titled by its receipt.
  const history = useSchoolPaymentHistory(schoolId, { enabled: false }).data

  const ready = settingsReady && !!year && yearSummary.isSuccess
  const server = yearSummary.data
  const money = (n: number) => (ready ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')
  const short = (n: number) => (ready ? formatCompact(n) : '—')

  const figures = useMemo(
    () => buildOverview({
      months,
      year: server ? yearBilledOf(server) : null,
      picked: pickedDays && pickedSummary.data ? yearBilledOf(pickedSummary.data) : null,
      received: periodPayments.data ? receivedOf(periodPayments.data) : null,
      todayMethods: methodsToday(server?.cashToday, today),
      period,
      today,
      kind: calendar,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- period is derived from search.period
    [months, server, pickedSummary.data, periodPayments.data, search.period, today, calendar],
  )
  // The owed model (S3-08, L-1): the same owed, not due and late as Student accounts and Today.
  const owed = server ? owedSummary(server) : null
  const accounts = accountsSummary.data && !accountsSummary.data.truncated ? { owing: accountsSummary.data.accountsWithBalance, total: accountsSummary.data.totalAccounts } : null
  const needs = server ? phoneNeedsYou(server) : []
  const received = todayPayments.data ? receivedOf(todayPayments.data) : null
  const counter = received ? { net: received.net, payments: received.count, byMethod: methodsToday(server?.cashToday, today) } : null
  const feeGroups = useMemo(() => (server ? feeGroupsOf(server) : []), [server])
  const latestPayments: LatestPayment[] = (server?.recentPayments ?? []).map((pay) => {
    const full = history?.find((h) => h.id === pay.id)
    const name = paymentStudentLine(full ?? pay, t) ?? (pay.receiptNumber ? t('overviewPage.portrait.receiptTitle', { receipt: pay.receiptNumber }) : undefined)
    return { id: pay.id, amount: pay.amount, gateway: pay.gateway, status: pay.status, paidAt: pay.paidAt ?? null, createdAt: pay.createdAt, studentName: name, receiptNumber: pay.receiptNumber ?? null }
  })

  const periodName = period.kind === 'today'
    ? k('period.today', { date: dayLabel(today, calendar, lang) })
    : period.kind === 'month'
      ? (() => { const m = parseMonthKey(period.key)!; return `${monthName(m, calendar, lang)} ${m.year}` })()
      : k(year?.endDate && year.endDate < today ? 'period.yearEnded' : 'period.year', { year: yearLabel })

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('overview.selectSchoolDescription')}</div>
  if (yearsQuery.isError) {
    return (
      <div className="p-6">
        <PageHero variant="page" title={k('title')} />
        <YearUnavailable error={yearsQuery.error} onRetry={() => void yearsQuery.refetch()} />
      </div>
    )
  }
  // NET-3: Retry reads again only what failed.
  const retryFailed = () => {
    for (const q of [yearSummary, pickedSummary, periodPayments, todayPayments]) if (q.isError) void q.refetch()
  }
  if (yearSummary.isError || pickedSummary.isError || periodPayments.isError || todayPayments.isError) {
    return (
      <div className="p-6">
        <PageHero variant="page" title={k('title')} />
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
    </>
  )

  const actions = (
    <PageActions
      label={k('actions')}
      secondary={[
        // Agreements left the sidebar (S2-15): a header link until the overviews sprint.
        ...(managesBilling
          ? [{
              label: k('agreements.title'),
              icon: <FileSignature className="h-4 w-4" aria-hidden="true" />,
              onSelect: () => void navigate({ to: '/agreements' }),
              node: (
                <Link to="/agreements" className={cn(ACT, 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]')}>
                  <span className={cn(TILE, 'bg-[rgb(var(--crayon-teal-ink))] text-[rgb(var(--crayon-teal-soft))]')}><FileSignature className="h-4 w-4" aria-hidden="true" /></span>
                  {k('agreements.title')}
                </Link>
              ),
            }]
          : []),
        {
          label: k('audit.action'),
          icon: <Download className="h-4 w-4" aria-hidden="true" />,
          onSelect: () => setAuditOpen(true),
          node: (
            <button type="button" className={cn(ACT, 'bg-[rgb(var(--crayon-blue-soft))] text-[rgb(var(--crayon-blue-ink))]')} onClick={() => setAuditOpen(true)}>
              <span className={cn(TILE, 'bg-[rgb(var(--crayon-blue-ink))] text-[rgb(var(--crayon-blue-soft))]')}><Download className="h-4 w-4" aria-hidden="true" /></span>
              {k('audit.action')}
            </button>
          ),
        },
        {
          label: k('takePayment'),
          icon: <Wallet className="h-4 w-4" aria-hidden="true" />,
          onSelect: () => void navigate({ to: '/payments/record' }),
          node: (
            <Link to="/payments/record" className={cn(ACT, 'bg-[rgb(var(--crayon-orange-soft))] text-[rgb(var(--crayon-orange-ink))]')}>
              <span className={cn(TILE, 'bg-[rgb(var(--crayon-orange-ink))] text-[rgb(var(--crayon-orange-soft))]')}><Wallet className="h-4 w-4" aria-hidden="true" /></span>
              {k('takePayment')}
            </Link>
          ),
        },
      ]}
      primary={
        <Link to="/invoices/generate" className={cn(ACT, 'max-lg:h-11 bg-[rgb(var(--action-primary-bg))] text-[rgb(var(--action-primary-fg))]')}>
          <span className={cn(TILE, 'bg-[rgb(var(--action-primary-fg)/0.18)]')}><Plus className="h-4 w-4" aria-hidden="true" /></span>
          {k('bill')}
        </Link>
      }
    />
  )

  return (
    <div className="flex flex-col gap-5 p-6">
      <PageHero variant="page" title={k('title')} menu={actions} />
      <OverviewBand
        figures={figures}
        owed={owed}
        accounts={accounts}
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
          <NeedsYou needs={needs} year={search.year} loading={!ready} />
          <ByFee groups={feeGroups} yearName={yearLabel} short={short} loading={!ready} />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          <Counter day={counter} dayName={dayLabel(today, calendar, lang)} money={money} loading={!ready} />
          <Latest payments={latestPayments} invoices={server?.recentInvoices ?? []} timeZone={settings.timezone} calendar={calendar} lang={lang} money={money} loading={!ready} />
          <AgreementsCard coverage={server?.agreementCoverage ?? null} money={money} loading={!ready} />
        </div>
      </div>
      {auditOpen && <AuditExportDialog schoolId={schoolId} settings={settings} today={today} onClose={() => setAuditOpen(false)} />}
    </div>
  )
}

export default Overview
