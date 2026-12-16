/**
 * Finance overview (S10-02, P-3 board 2, L-1). Route: /finance.
 *
 * One page at every width, in the overview grammar (S6-10): the search that
 * finds a student to take a payment comes first; then the band, whose strip
 * is the year's collection against what was billed and whose columns are
 * what to act on; then the charts (Owed by age, Collected by month, Paid by method,
 * Round 4 C-08, R4B-5) beside Today; then the pages that are links, not places, and Set up,
 * as quiet link rows.
 *
 * A phone keeps the large title and the phone frame; from 768 px the page
 * head keeps a visible title (the page-title check, S7-08: the board drew it
 * for screen readers only) beside Export audit (the finance activity log spans
 * every page, so it sits here) and Bill students. An accountant upright on
 * a phone never lands here: their Today is their overview
 * (`uprightPhoneRedirect`). The reads are `useFinanceOverview`'s.
 */
import { useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { Download, Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { BandAction, Button, GroupedList, InlineAlert, ListRow, MobilePageFrame, OfflineBanner, PageHero, SearchBar, YearChip, encodeFilters, useIsPhone, useIsPhonePortrait } from '@edforge/ui'
import { useLocalNumbers } from '../hooks/useLocalNumbers'
import { OverviewBand } from '../components/overview/OverviewBand'
import { FinanceLinks, TodayPanel } from '../components/overview/OverviewPanels'
import { MethodsChart, MonthlyCollectionsChart, OwedByAgeChart } from '../components/overview/OverviewCharts'
import { DailyCollectionsChart } from '../components/overview/DailyCollectionsChart'
import { useFinanceOverview, type FinanceOverview } from '../components/overview/useFinanceOverview'
import { AuditExportDialog } from '../components/billing/audit/AuditExportDialog'
import { YearUnavailable } from '../components/shared/YearUnavailable'

export function Overview() {
  const { t } = useTranslation('payments')
  const isPhone = useIsPhone()
  const portrait = useIsPhonePortrait()
  const navigate = useNavigate()
  const data = useFinanceOverview()
  const [auditOpen, setAuditOpen] = useState(false)
  const p = (key: string) => t(`overviewPage.phone.${key}`)

  if (!data.schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('overview.selectSchoolDescription')}</div>

  const search = <SearchBar value="" shape={isPhone ? 'field' : 'pill'} onChange={(q) => q && void navigate({ to: '/accounts', search: { q } as never })} placeholder={p('search')} />
  const body = <OverviewBody data={data} />

  if (isPhone) {
    const go = (to: string) => () => void navigate({ to })
    return (
      <>
        <OfflineBanner />
        <MobilePageFrame
          chrome="root"
          title={p('title')}
          accessory={search}
          state={data.yearsQuery.isError ? 'error' : 'ready'}
          errorTitle={p('yearsFailed')}
          onRetry={() => void data.yearsQuery.refetch()}
        >
          {body}
          {/* On its side a phone has no dock: the Finance places as rows. */}
          {!portrait && (
            <GroupedList aria-label={p('pages')} className="mt-4">
              <ListRow title={t('paymentsList.title')} href="/finance/payments" onPress={go('/payments')} />
              <ListRow title={t('invoices.title')} href="/finance/invoices" onPress={go('/invoices')} />
              <ListRow title={t('accountsList.title')} href="/finance/accounts" onPress={go('/accounts')} />
            </GroupedList>
          )}
        </MobilePageFrame>
      </>
    )
  }

  const k = (key: string) => t(`overviewPage.${key}`)
  return (
    <div data-page="finance-overview" className="flex flex-col gap-4 p-4 lg:p-5">
      <OfflineBanner />
      <PageHero
        variant="page"
        title={p('title')}
        menu={
          <>
            <BandAction tone="blue" icon={<Download className="h-4 w-4" aria-hidden="true" />} onClick={() => setAuditOpen(true)}>{k('audit.action')}</BandAction>
            <BandAction tone="primary" icon={<Plus className="h-4 w-4" aria-hidden="true" />} href="/finance/invoices/generate" onClick={() => void navigate({ to: '/invoices/generate' })}>{k('bill')}</BandAction>
          </>
        }
      />
      {data.yearsQuery.isError ? (
        <YearUnavailable error={data.yearsQuery.error} onRetry={() => void data.yearsQuery.refetch()} />
      ) : (
        <>
          {search}
          {body}
        </>
      )}
      {auditOpen && <AuditExportDialog schoolId={data.schoolId} settings={data.settings} today={data.today} onClose={() => setAuditOpen(false)} />}
    </div>
  )
}

function OverviewBody({ data }: { data: FinanceOverview }) {
  const { t } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const navigate = useNavigate()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.${key}`, vals(o))
  const yearParam = data.year && !data.year.isCurrent ? { year: data.year.yearId } : {}
  const draftFilters = encodeFilters({ status: ['draft'] })

  const band = data.yearSummary.isError ? (
    <InlineAlert variant="danger">
      <span className="flex flex-wrap items-center gap-3">
        {k('error')}
        <Button variant="secondary" onClick={() => void data.yearSummary.refetch()}>{k('retry')}</Button>
      </span>
    </InlineAlert>
  ) : data.noYear ? (
    <p className="m-0 rounded-2xl bg-[rgb(var(--background-primary))] px-4 py-3.5 text-phone-subhead text-[rgb(var(--text-secondary))]">{k('portrait.noYear')}</p>
  ) : (
    <OverviewBand
      owed={data.owed}
      columns={data.columns}
      billed={data.owed?.ok ? data.owed.paidSoFar.billed : null}
      loading={!data.server}
      short={data.currency.formatShort}
      year={
        data.years.length > 0 && (
          <YearChip
            years={data.yearOptions}
            value={data.year?.yearId ?? ''}
            onChange={data.setYear}
            labels={{ label: k('year.label'), current: k('year.current'), closed: k('year.closed'), change: (y, state) => k('year.change', { year: y, state }) }}
          />
        )
      }
      hrefs={{
        late: '/finance/accounts?chip=late',
        drafts: `/finance/invoices?${data.year && !data.year.isCurrent ? `year=${encodeURIComponent(data.year.yearId)}&` : ''}filters=${draftFilters}`,
        dueWeek: '/finance/accounts',
      }}
      go={{
        late: () => void navigate({ to: '/accounts', search: { chip: 'late' } as never }),
        drafts: () => void navigate({ to: '/invoices', search: { ...yearParam, filters: draftFilters } as never }),
        dueWeek: () => void navigate({ to: '/accounts' }),
      }}
    />
  )

  return (
    <div data-page="finance-overview-body" className="flex flex-col gap-4">
      {band}
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22.5rem)]">
        <div className="flex min-w-0 flex-col gap-4">
          {data.owed?.ok && <OwedByAgeChart owed={data.owed} short={data.currency.formatShort} />}
          <DailyCollectionsChart data={data} />
          <MonthlyCollectionsChart data={data} />
          <MethodsChart data={data} />
        </div>
        <TodayPanel data={data} />
      </div>
      <FinanceLinks data={data} />
    </div>
  )
}

export default Overview
