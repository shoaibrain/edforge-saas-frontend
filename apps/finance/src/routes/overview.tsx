/**
 * Finance overview (F-3, review screen finance-overview-home). Route: /finance.
 *
 * Who to chase today, and what is in the drawer right now. The families more
 * than 30 days late lead; then one sentence on the year's money and the usual
 * jobs; the families to call first; the drawer; how late the money still to
 * come in is; and what was received today. The month by month figures belong
 * to Reports, not here.
 *
 * From 768 px two columns (7 : 5): the lead, the sentence, the jobs and the
 * families to call on the left; the drawer, the ageing and today on the
 * right. A phone stacks them in the order the accountant works: the lead,
 * the sentence, the jobs, the drawer, then the calls. An accountant upright
 * on a phone never lands here: their Today is their overview
 * (`uprightPhoneRedirect`). The reads are `useFinanceOverview`'s. The
 * finance audit export spans every page, so it stays in this page's head
 * until Reports takes it.
 */
import { useState } from 'react'
import { Download } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, FreshLine, InlineAlert, MobilePageFrame, OfflineBanner, PageHero, useIsPhone } from '@edforge/ui'
import { formatSchoolDate } from '@edforge/date-utils'
import { useFinanceOverview, type FinanceOverview } from '../components/overview/useFinanceOverview'
import { AgeingCard, CollectedLine, Drawer, FamiliesToCall, Jobs, LeadCard, OverviewSkeleton, ReceivedToday, SetUpCard } from '../components/overview/OverviewHome'
import { YearUnavailable } from '../components/shared/YearUnavailable'
import { AuditExportDialog } from '../components/billing/audit/AuditExportDialog'

export function Overview() {
  const { t, i18n } = useTranslation('payments')
  const isPhone = useIsPhone()
  const data = useFinanceOverview()
  const [auditOpen, setAuditOpen] = useState(false)
  const k = (key: string) => t(`overviewPage.home.${key}`)

  if (!data.schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('overview.selectSchoolDescription')}</div>

  const title = data.accountant ? k('titleAccountant') : k('title')
  const sub = data.accountant ? formatSchoolDate(data.today, 'long', { calendar: data.settings.calendarSystem, language: i18n.language }) : data.yearLabel
  const fresh = data.asOf !== null && <FreshLine asOf={data.asOf} newest={data.latest.map((p) => p.paidAt ?? p.createdAt)} timeZone={data.timeZone} />
  const yearsFailed = data.yearsQuery.isError

  if (isPhone) {
    return (
      <>
        <OfflineBanner />
        <MobilePageFrame chrome="root" title={title}>
          <div className="mb-3 flex flex-col gap-1 text-phone-subhead text-[rgb(var(--text-secondary))]">
            {sub && <span>{sub}</span>}
            {fresh}
          </div>
          {yearsFailed ? <YearUnavailable error={data.yearsQuery.error} onRetry={() => void data.yearsQuery.refetch()} /> : <OverviewBody data={data} phone />}
        </MobilePageFrame>
      </>
    )
  }

  return (
    <div data-page="finance-overview" className="flex flex-col gap-4 p-4 lg:p-5">
      <OfflineBanner />
      <div>
        <PageHero
          variant="page"
          title={title}
          className="pb-0 md:pb-0"
          menu={
            <Button variant="ghost" size="sm" onClick={() => setAuditOpen(true)} className="text-[rgb(var(--tint))]">
              <Download className="h-4 w-4" aria-hidden="true" />
              {t('overviewPage.audit.action')}
            </Button>
          }
        />
        <div className="flex flex-col text-phone-subhead text-[rgb(var(--text-secondary))]">
          {sub && <span>{sub}</span>}
          {fresh}
        </div>
      </div>
      {yearsFailed ? <YearUnavailable error={data.yearsQuery.error} onRetry={() => void data.yearsQuery.refetch()} /> : <OverviewBody data={data} />}
      {auditOpen && <AuditExportDialog schoolId={data.schoolId} settings={data.settings} today={data.today} onClose={() => setAuditOpen(false)} />}
    </div>
  )
}

function OverviewBody({ data, phone = false }: { data: FinanceOverview; phone?: boolean }) {
  const { t } = useTranslation('payments')
  const k = (key: string) => t(`overviewPage.home.${key}`)

  if (data.noYear) return <p className="m-0 rounded-2xl bg-[rgb(var(--background-secondary))] px-4 py-3.5 text-phone-subhead text-[rgb(var(--text-secondary))]">{t('overviewPage.portrait.noYear')}</p>

  if (data.yearSummary.isError) {
    return (
      <div className="flex flex-col gap-5">
        <Jobs />
        <InlineAlert variant="danger" title={k('error.title')}>
          <span className="flex flex-wrap items-center gap-3">
            {k('error.body')}
            <Button variant="secondary" size="sm" onClick={() => void data.yearSummary.refetch()}>{k('retry')}</Button>
          </span>
        </InlineAlert>
        <ReceivedToday data={data} />
      </div>
    )
  }

  if (!data.server) return <OverviewSkeleton />
  if (data.notStarted) return <SetUpCard data={data} />

  const lead = (
    <div className="flex flex-col gap-4">
      <LeadCard data={data} />
      <CollectedLine data={data} />
      <Jobs />
    </div>
  )

  if (phone) {
    return (
      <div data-page="finance-overview-body" className="flex flex-col gap-5">
        {lead}
        <Drawer data={data} />
        <FamiliesToCall data={data} />
        <AgeingCard data={data} />
        <ReceivedToday data={data} />
      </div>
    )
  }

  return (
    <div data-page="finance-overview-body" className="grid items-start gap-5 md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        {lead}
        <FamiliesToCall data={data} />
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <Drawer data={data} />
        <AgeingCard data={data} />
        <ReceivedToday data={data} />
      </div>
    </div>
  )
}

export default Overview
