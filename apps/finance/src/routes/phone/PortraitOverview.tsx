/**
 * Finance on an upright phone (#756 §6.4, board F1). A root screen titled
 * "Finance", then, top to bottom:
 * - the search that finds a student to take a payment, as it worked before
 *   (F-1): it opens Student accounts on what was typed;
 * - two stat tiles, "Not due yet" and "Overdue" in danger ink: two figures,
 *   never one card (F-2), each noted in accounts where the summary's aging
 *   counts them exactly (`owedByAge`), otherwise in invoices;
 * - Needs you, one line each (`phoneNeedsYou`);
 * - "Collected today · amount" and the latest payments, each with its grade
 *   when the payment carries one ("Grade 6 · Cash · 10:12");
 * - the row that opens the account sheet, where fee structures and discount
 *   rules are set up.
 *
 * Reads: the school's years, the year's dashboard summary and today's
 * payments summary. Today reads the same two summaries under the same keys,
 * so after Today this page asks for nothing new. Needs you's lead row counts
 * accounts more than 30 days late when the summary sends them
 * (`overdueAccounts`), and opens Accounts; an older server counts invoices by
 * age only, so the row then says "invoices" and opens Invoices. A phone on its
 * side keeps PhoneOverview. An accountant never lands here upright: their
 * Today is their overview, so the shell opens it for `/finance`
 * (`uprightPhoneRedirect`).
 */
import type { ReactNode } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { CalendarClock, Coins, FileText, Receipt } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { openAccountSheet } from '@edforge/config/account-sheet'
import {
  Button,
  GroupedList,
  GroupedListSkeleton,
  IconChip,
  ListRow,
  MobileCardRow,
  MobilePageFrame,
  OfflineBanner,
  RowInitials,
  SearchBar,
  SetupRow,
  StatTile,
  encodeFilters,
} from '@edforge/ui'
import type { DashboardSummary } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { owedSummary, useAcademicYears, useDashboardSummary, usePaymentsSummary, useSchoolPaymentHistory } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { useSchoolTimeZone, useSchoolToday } from '../../hooks/useSchoolToday'
import { useYearLabel } from '../../hooks/useYearLabel'
import { useLocalNumbers } from '../../hooks/useLocalNumbers'
import { owedByAge, paymentDay, paymentMoment, receivedOf, type OverviewSearch, type OwedBucket } from '../../lib/finance'
import { OwedLines } from '../../components/overview/OwedLines'
import { phoneMethodLabel } from '../../lib/phone-list-filters'
import { paymentStudentLine } from '../../lib/payment-targets'
import { phoneNeedsYou, type PhoneNeed } from '../../components/overview/needs-you'
import { timeOf } from '../../components/billing/payments-month/PaymentsList'
import { gradeLabelOf } from '../../components/billing/generate-invoice/labels'

/** The latest payments under "Collected today" (board F1). */
const LATEST_PAYMENTS = 3

const HEADING = 'm-0 pb-2 text-xl font-bold leading-tight tracking-[-0.01em] text-[rgb(var(--text-primary))]'
const CARD = 'rounded-2xl bg-[rgb(var(--background-secondary))] px-3.5 py-3.5'
/** Payments that hold the money they show: voided, refunded, pending and failed ones are not "collected". */
const COLLECTED = new Set(['completed', 'partially_refunded'])

type RecentPayment = DashboardSummary['recentPayments'][number]

/** Today's latest payments that kept their money, newest first. */
function latestToday(payments: readonly RecentPayment[], today: string, timeZone: string | undefined, limit = LATEST_PAYMENTS): RecentPayment[] {
  return payments
    .filter((p) => COLLECTED.has(p.status) && paymentDay({ paidAt: p.paidAt ?? null, createdAt: p.createdAt }, timeZone) === today)
    .sort((a, b) => paymentMoment({ paidAt: b.paidAt ?? null, createdAt: b.createdAt }).localeCompare(paymentMoment({ paidAt: a.paidAt ?? null, createdAt: a.createdAt })))
    .slice(0, limit)
}

export function PortraitOverview() {
  const { t, i18n } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`overviewPage.portrait.${key}`, vals(o))
  const p = (key: string, o?: Record<string, unknown>) => t(`overviewPage.phone.${key}`, vals(o))
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as OverviewSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const timeZone = useSchoolTimeZone()
  const { formatWhole, formatShort } = useCurrency(settings, { platformLanguage: i18n.language })
  const { label: labelOf } = useYearLabel()

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: !!year?.name })
  const todaySummary = usePaymentsSummary(schoolId, { from: today, to: today })

  const server = settingsReady ? yearSummary.data : undefined
  const noYear = yearsQuery.isSuccess && years.length === 0
  const yearPending = !server && !yearSummary.isError && !noYear
  // The owed model (S3-08, L-1): owed = not due + late, previous dues apart; no figure when its parts disagree.
  const model = server ? owedSummary(server) : null
  const owed = model?.ok ? model : null
  // Exact account counts per bucket where the server gives them (`OwedBucket.accounts`).
  const byAge = server ? owedByAge(server) : null
  const needs: PhoneNeed[] | null = server ? phoneNeedsYou(server) : null
  const received = settingsReady && todaySummary.data ? receivedOf(todaySummary.data) : null
  const latest = server ? latestToday(server.recentPayments ?? [], today, timeZone) : []
  // The summary's recent payments carry no student (shoaibrain/edforge#1612). The Payments list's history has them:
  // read from its cache when Payments was opened, never fetched for these rows; otherwise a row is titled by its receipt.
  const history = useSchoolPaymentHistory(schoolId, { enabled: false }).data
  const studentOf = (pay: RecentPayment): string | null => {
    const full = history?.find((h) => h.id === pay.id)
    return paymentStudentLine(full ?? pay, t)
  }

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('overview.selectSchoolDescription')}</div>

  const invoices = (count: number) => (count > 0 ? k('invoices', { count }) : k('noInvoices'))
  // Accounts where the server counts them exactly (`OwedBucket.accounts`), otherwise invoices.
  const owedNote = (b: OwedBucket | undefined, invoiceCount: number) => (b?.accounts !== undefined && b.accounts > 0 ? k('accounts', { count: b.accounts }) : invoices(invoiceCount))
  const retryCard = (text: string, retry: () => void): ReactNode => (
    <div role="alert" className={`${CARD} flex flex-col items-start gap-2 text-sm text-[rgb(var(--text-secondary))]`}>
      {text}
      <Button variant="secondary" onClick={retry}>{t('overviewPage.retry')}</Button>
    </div>
  )

  const stats = owed ? (
    <div className="grid grid-cols-2 gap-3">
      <StatTile label={k('notDue')} figure={formatShort(owed.notDue.amount)} note={owedNote(byAge?.notDue, owed.notDue.invoices)} />
      <StatTile label={t('overviewPage.owedModel.late')} figure={formatShort(owed.late.amount)} figureTone={owed.late.amount > 0 ? 'danger' : undefined} note={owedNote(byAge?.overdue, owed.late.invoices)} />
      <OwedLines owed={owed} short={formatShort} className="col-span-2" />
    </div>
  ) : model && !model.ok ? (
    <p className={`${CARD} m-0 text-phone-subhead text-[rgb(var(--text-secondary))]`}>{t(`overviewPage.owedModel.${model.reason}`)}</p>
  ) : yearSummary.isError ? (
    retryCard(p('yearFailed'), () => void yearSummary.refetch())
  ) : noYear ? (
    <p className={`${CARD} m-0 text-phone-subhead text-[rgb(var(--text-secondary))]`}>{k('noYear')}</p>
  ) : (
    <div role="status" aria-label={k('figuresLoading')} className="grid grid-cols-2 gap-3">
      {[k('notDue'), t('overviewPage.owedModel.late')].map((label) => (
        <StatTile key={label} label={label} figure={<span aria-hidden="true" className="inline-block h-6 w-24 animate-pulse rounded-md bg-[rgb(var(--background-tertiary))] align-middle" />} />
      ))}
    </div>
  )

  const needRow = (need: PhoneNeed) => {
    // Accounts more than 30 days late, or with an invoice due this week, open Accounts (board F1);
    // it has no overdue or due-soon filter yet (edforge B18).
    if (need.accounts) {
      const late = need.id === 'late30'
      return (
        <ListRow
          key={need.id}
          title={k(late ? 'late30Accounts' : 'dueWeekAccounts', { count: need.count })}
          icon={late ? Coins : CalendarClock}
          iconTone={late ? 'red' : 'orange'}
          truncate
          href="/finance/accounts"
          onPress={() => void navigate({ to: '/accounts' })}
        />
      )
    }
    // Each row opens Invoices on the chip that lists the invoices it counts, in the same year.
    const status = need.id === 'late30' ? 'over30' : 'draft'
    const filters = encodeFilters({ status: [status] })
    const inYear = search.year ? { year: search.year } : {}
    return (
      <ListRow
        key={need.id}
        title={k(need.id, { count: need.count })}
        icon={need.id === 'late30' ? Coins : FileText}
        iconTone={need.id === 'late30' ? 'red' : 'blue'}
        truncate
        href={`/finance/invoices?${search.year ? `year=${encodeURIComponent(search.year)}&` : ''}filters=${filters}`}
        onPress={() => void navigate({ to: '/invoices', search: { ...inYear, filters } as never })}
      />
    )
  }

  const todayFilters = encodeFilters({ day: ['today'] })
  const collected = todaySummary.isError ? (
    retryCard(p('todayFailed'), () => void todaySummary.refetch())
  ) : !received ? (
    <GroupedListSkeleton label={k('collected')} rows={LATEST_PAYMENTS} />
  ) : (
    <GroupedList aria-label={k('collected')}>
      {latest.length > 0 ? (
        latest.map((pay) => {
          const who = studentOf(pay)
          const title = who ?? (pay.receiptNumber ? k('receiptTitle', { receipt: pay.receiptNumber }) : k('paymentTitle'))
          return (
            <MobileCardRow
              key={pay.id}
              leading={who ? <RowInitials name={who} /> : <IconChip icon={Receipt} tone="teal" />}
              title={title}
              // The grade snapshotted on the payment (edforge#1612); older payments have none, so it is left out.
              meta={[...(pay.gradeLevel ? [num(gradeLabelOf(pay.gradeLevel, t))] : []), phoneMethodLabel(t, pay.gateway), num(timeOf(paymentMoment({ paidAt: pay.paidAt ?? null, createdAt: pay.createdAt }), timeZone))].join(' · ')}
              trailing={formatWhole(pay.amount)}
              href={`/finance/payments/${pay.id}/receipt`}
              onPress={() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: pay.id } })}
            />
          )
        })
      ) : received.count > 0 ? (
        // The year summary is cached a little longer than today's: the payments are there, just not listed yet.
        <ListRow
          title={k('paymentsToday', { count: received.count })}
          href={`/finance/payments?filters=${todayFilters}`}
          onPress={() => void navigate({ to: '/payments', search: { filters: todayFilters } as never })}
        />
      ) : (
        <ListRow title={p('todayNone')} />
      )}
    </GroupedList>
  )

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        chrome="root"
        title={p('title')}
        accessory={<SearchBar value="" onChange={(q) => q && void navigate({ to: '/accounts', search: { q } as never })} placeholder={p('search')} />}
        state={yearsQuery.isError ? 'error' : 'ready'}
        errorTitle={p('yearsFailed')}
        onRetry={() => void yearsQuery.refetch()}
      >
        <div data-page="finance-overview" className="flex flex-col">
          {stats}
          {server?.truncated && <p className="m-0 mt-2 text-phone-footnote text-[rgb(var(--text-tertiary))]">{t('overviewPage.truncated', vals({ year: year ? labelOf(year) : '' }))}</p>}

          {needs === null ? (
            yearPending && (
              <div className="mt-6 flex flex-col">
                <p aria-hidden="true" className={HEADING}>{p('needs')}</p>
                <GroupedListSkeleton label={p('needsLoading')} />
              </div>
            )
          ) : (
            needs.length > 0 && (
              <div className="mt-6 flex flex-col">
                <h2 className={HEADING}>{p('needs')}</h2>
                <GroupedList aria-label={p('needs')}>{needs.map(needRow)}</GroupedList>
              </div>
            )
          )}

          <div className="mt-6 flex flex-col">
            <h2 className={HEADING}>{received && received.count > 0 ? k('collectedAmount', { amount: formatWhole(received.net) }) : k('collected')}</h2>
            {collected}
          </div>

          <SetupRow className="mt-6" label={k('setup')} onPress={openAccountSheet} />
        </div>
      </MobilePageFrame>
    </>
  )
}
