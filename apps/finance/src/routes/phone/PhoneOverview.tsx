/**
 * Finance on a phone on its side (#717 A3, M1); upright it is
 * PortraitOverview (#756 §6.4). Find a student first, then the year,
 * today, what needs you and the three lists. Three reads, each a server
 * summary: the year's (billed, collected, drafts, the age of what is owed),
 * today's payments, and the accounts. None of the whole-school lists the
 * desktop band counts from. Collected is never divided by billed (D1).
 */
import type { MouseEvent, ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { Button, GroupedList, GroupedListSkeleton, ListRow, MobilePageFrame, OfflineBanner, SearchBar } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicYears, useDashboardSummary, usePaymentsSummary, useStudentAccountSummary, yearMoneyOf } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { useSchoolToday } from '../../hooks/useSchoolToday'
import { useYearLabel } from '../../hooks/useYearLabel'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import { previousDuesOf, receivedOf, type OverviewSearch } from '../../lib/finance'
import { TakePaymentLink } from '../../components/shared/TakePaymentLink'

const CARD = 'rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-3.5'

export function PhoneOverview() {
  const { t, i18n } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.phone.${key}`, vals(o))
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as OverviewSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const { formatWhole, formatShort } = useCurrency(settings, { platformLanguage: i18n.language })
  const { label: labelOf } = useYearLabel()

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: !!year?.name })
  const todaySummary = usePaymentsSummary(schoolId, { from: today, to: today })
  const accounts = useStudentAccountSummary(schoolId).data

  const go = (to: string, extra?: Record<string, unknown>) => () => void navigate({ to, search: (extra ?? {}) as never })
  const yearLabel = year ? labelOf(year) : ''
  const server = settingsReady ? yearSummary.data : undefined
  const owed = server ? yearMoneyOf(server) : null
  // FIN-2: previous dues sit beside the invoices' Not due and Overdue, never added into them.
  const previous = previousDuesOf(server)
  const received = settingsReady && todaySummary.data ? receivedOf(todaySummary.data) : null
  const drafts = server?.draftTotals?.count ?? 0
  const needsPending = !server && !yearSummary.isError && (!settingsReady || yearsQuery.isPending || (!!year?.name && yearSummary.isPending))

  const retryCard = (text: string, retry: () => void): ReactNode => (
    <div role="alert" className={`${CARD} flex flex-col items-start gap-2 text-sm text-[rgb(var(--text-secondary))]`}>
      {text}
      <Button variant="secondary" onClick={retry}>{t('overviewPage.retry')}</Button>
    </div>
  )

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('overview.selectSchoolDescription')}</div>

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        chrome="root"
        title={k('title')}
        trailing={<TakePaymentLink label={t('overviewPage.takePayment')} />}
        accessory={<SearchBar value="" onChange={(q) => q && void navigate({ to: '/accounts', search: { q } as never })} placeholder={k('search')} />}
        state={yearsQuery.isError ? 'error' : 'ready'}
        errorTitle={k('yearsFailed')}
        onRetry={() => void yearsQuery.refetch()}
      >
        {owed ? (
          <section aria-label={k('collected')} className={CARD}>
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('collected')}</p>
            <p className="m-0 text-2xl font-bold tabular-nums text-[rgb(var(--text-primary))]">{formatShort(owed.collected)}</p>
            <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">{k('ofBilled', { amount: formatShort(owed.billed) })}</p>
            {(owed.notDue > 0 || owed.overdue > 0) && (
              <p className="m-0 mt-2.5 flex flex-wrap justify-between gap-x-3 gap-y-1 text-sm">
                {owed.notDue > 0 && <span className="text-[rgb(var(--text-secondary))]">{k('notDue', { amount: formatShort(owed.notDue) })}</span>}
                {owed.overdue > 0 && <span className="font-semibold text-[rgb(var(--state-warning-fg))]">{k('overdue', { amount: formatShort(owed.overdue) })}</span>}
              </p>
            )}
            {previous && (
              <p className="m-0 mt-2 text-sm text-[rgb(var(--text-secondary))]">
                {previous.accounts === undefined ? k('previousDuesAmount', { amount: formatShort(previous.amount) }) : k('previousDues', { amount: formatShort(previous.amount), count: previous.accounts })}
              </p>
            )}
            {server?.truncated && <p className="m-0 mt-2 text-sm text-[rgb(var(--text-tertiary))]">{t('overviewPage.truncated', vals({ year: yearLabel }))}</p>}
          </section>
        ) : yearSummary.isError ? (
          retryCard(k('yearFailed'), () => void yearSummary.refetch())
        ) : null}

        {received ? (
          <a href="/finance/payments" onClick={pressed(go('/payments'))} className={`${CARD} flex items-center gap-3 text-[rgb(var(--text-primary))] no-underline active:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]`}>
            <span className="min-w-0 flex-1">
              <span className="block text-sm text-[rgb(var(--text-secondary))]">{k('today')}</span>
              <span className="block text-xl font-bold tabular-nums">{received.count > 0 ? k('todayLine', { amount: formatWhole(received.net), count: received.count }) : k('todayNone')}</span>
            </span>
            <ChevronRight aria-hidden="true" className="h-4.5 w-4.5 flex-none text-[rgb(var(--text-tertiary))]" />
          </a>
        ) : todaySummary.isError ? (
          retryCard(k('todayFailed'), () => void todaySummary.refetch())
        ) : null}

        {server && owed ? (
          <GroupedList header={k('needs')}>
            {owed.over60.count > 0 && (
              <ListRow
                title={k('over60')}
                value={<b className="font-semibold tabular-nums text-[rgb(var(--state-danger-fg))]">{num(owed.over60.count)}</b>}
                href="/finance/invoices?late=true&month=all"
                onPress={go('/invoices', { late: true, month: 'all' })}
              />
            )}
            {drafts > 0 && (
              <ListRow title={k('drafts')} value={<span className="tabular-nums">{num(drafts)}</span>} href="/finance/invoices?flag=drafts" onPress={go('/invoices', { flag: 'drafts' })} />
            )}
            {owed.over60.count === 0 && drafts === 0 && <ListRow title={t('overviewPage.needs.none')} />}
          </GroupedList>
        ) : (
          needsPending && <GroupedListSkeleton header={k('needs')} label={k('needsLoading')} />
        )}

        <GroupedList aria-label={k('pages')}>
          <ListRow title={t('paymentsList.title')} href="/finance/payments" onPress={go('/payments')} />
          <ListRow title={t('invoices.title')} href="/finance/invoices" onPress={go('/invoices')} />
          <ListRow
            title={t('accountsList.title')}
            value={accounts && accounts.accountsWithBalance > 0 ? k('owing', { count: accounts.accountsWithBalance }) : undefined}
            href="/finance/accounts"
            onPress={go('/accounts')}
          />
        </GroupedList>
      </MobilePageFrame>
    </>
  )
}

function pressed(run: () => void) {
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    run()
  }
}
