/**
 * Payments on a phone (#717 A3, M2): the month, its total and how it was
 * paid, search and filters, then the payments by day with each day's total.
 * The same school payment list as desktop (the list has no date filter on
 * the server), counted by the same `buildPaymentsView`, shown 25 rows at a
 * time; the month's total is the server's payments summary, as on desktop.
 * A row opens its receipt.
 */
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Avatar, Button, FilterSheet, GroupedList, MobileCardList, MobileCardRow, MobilePageFrame, OfflineBanner, SearchBar, StatusBadge, useHigLabels, type FilterSheetSection } from '@edforge/ui'
import { useAcademicYears, usePaymentsSummary, useSchoolPaymentHistory } from '@edforge/finance-services'
import type { Payment } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { addIsoDays } from '@edforge/date-utils'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../../layouts/FinanceLayout'
import { useSchoolTimeZone, useSchoolToday } from '../../../../hooks/useSchoolToday'
import { useYearLabel } from '../../../../hooks/useYearLabel'
import { useLocalNumbers } from '../../../../hooks/useLocalNumbers'
import { paymentStudentLine, paymentTargetLabel } from '../../../../lib/payment-targets'
import { PAYMENT_FLAGS, calendarKind, dayLabel, isVoided, monthKey, monthName, monthOf, monthsPeriod, paymentMethod, paymentMoment, receivedOf, withPageReset, yearMonths, type MethodTotals, type PaymentMethod, type PaymentsSearch } from '../../../../lib/finance'
import { buildPaymentsView, isPartRefunded, paymentTwins } from '../../../../components/billing/payments-month/payment-view'
import { timeOf } from '../../../../components/billing/payments-month/PaymentsList'
import { PhoneMonthPicker } from '../../../../components/shared/PhoneMonthPicker'
import { TakePaymentLink } from '../../../../components/shared/TakePaymentLink'

const PAGE = 25
const METHODS: PaymentMethod[] = ['cash', 'bank_transfer', 'cheque', 'online']

export function PhonePayments({ schoolId, search }: { schoolId: string; search: PaymentsSearch }) {
  const { t, i18n } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsMonth.phone.${key}`, vals(o))
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const labels = useHigLabels()
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const schoolToday = useSchoolToday()
  const timeZone = useSchoolTimeZone()
  const calendar = calendarKind(settings.calendarSystem)
  const { formatWhole, formatShort } = useCurrency(settings, { platformLanguage: i18n.language })
  const { label: labelOf } = useYearLabel()
  const [filtersOpen, setFiltersOpen] = useState(false)

  const set = (patch: Partial<PaymentsSearch>) =>
    void navigate({ to: '/payments', search: (prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) }), replace: true })

  const yearsQuery = useAcademicYears(schoolId)
  const years = useMemo(() => yearsQuery.data ?? [], [yearsQuery.data])
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const paymentsQuery = useSchoolPaymentHistory(schoolId)
  const all: Payment[] = useMemo(() => paymentsQuery.data ?? [], [paymentsQuery.data])
  const months = useMemo(() => (year ? yearMonths(year.startDate, calendar) : []), [year, calendar])
  const currentMonthKey = monthKey(monthOf(schoolToday, calendar))
  const effective: PaymentsSearch = useMemo(() => {
    if (search.month) return search
    return { ...search, month: months.some((m) => monthKey(m) === currentMonthKey) ? currentMonthKey : 'all' }
  }, [search, months, currentMonthKey])

  const who = (p: Payment) => paymentStudentLine(p, t) ?? '—'
  const twins = useMemo(() => paymentTwins(all), [all])
  const view = useMemo(
    () =>
      buildPaymentsView({
        payments: all,
        months,
        search: effective,
        calendar,
        timeZone,
        schoolToday,
        twins,
        matches: (p, q) => `${p.receiptNumber ?? ''} ${who(p)} ${paymentTargetLabel(p, t, settings) ?? ''}`.toLowerCase().includes(q),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- who and the target label only read settings and t
    [all, months, effective, calendar, timeZone, schoolToday, twins],
  )

  const period = view.picked ? monthsPeriod([view.picked.month], calendar, year) : monthsPeriod(months, calendar, year)
  const summary = usePaymentsSummary(schoolId, period, { enabled: !!period })
  const received = settingsReady && summary.data ? receivedOf(summary.data) : null
  const totals: MethodTotals = view.picked?.totals ?? view.year
  const split = METHODS.filter((m) => totals[m] > 0).map((m) => `${t(`paymentsMonth.methods.${m}`)} ${formatShort(totals[m])}`)

  // Back to the first 25 rows whenever what is listed changes.
  const scope = `${effective.month}|${search.q ?? ''}|${search.method ?? ''}|${search.flag ?? ''}|${search.year ?? ''}`
  const [limit, setLimit] = useState(PAGE)
  const [shownScope, setShownScope] = useState(scope)
  if (scope !== shownScope) {
    setShownScope(scope)
    setLimit(PAGE)
  }
  let left = limit
  const days = view.days
    .map((d) => {
      const payments = d.payments.slice(0, Math.max(0, left))
      left -= payments.length
      return { ...d, payments }
    })
    .filter((d) => d.payments.length > 0)

  const monthLabel = view.picked ? `${monthName(view.picked.month, calendar, lang)} ${num(view.picked.month.year)}` : k('allYear', { year: year ? labelOf(year) : '' })
  const monthOptions = [
    { value: 'all', label: k('allYear', { year: year ? labelOf(year) : '' }) },
    ...months.map((m) => ({ value: monthKey(m), label: `${monthName(m, calendar, lang)} ${num(m.year)}` })),
  ]
  const yesterday = addIsoDays(schoolToday, -1)
  const dayTitle = (day: string) => (day === schoolToday ? t('paymentsMonth.table.today') : day === yesterday ? t('paymentsMonth.table.yesterday') : dayLabel(day, calendar, lang))
  const filtered = !!(search.q || search.method || search.flag)
  const pickedName = view.picked ? monthName(view.picked.month, calendar, lang) : ''
  const later = !!view.picked && view.picked.key > currentMonthKey
  const emptyTitle = filtered
    ? t('paymentsMonth.empty.filters')
    : later
      ? t('paymentsMonth.empty.later', { month: pickedName })
      : t('paymentsMonth.empty.month', { month: pickedName || (year ? labelOf(year) : '') })

  const methodWord = (p: Payment) => t(`paymentsMonth.methods.${paymentMethod(p.gateway)}`)
  const sections: FilterSheetSection[] = [
    {
      id: 'method',
      label: t('paymentsMonth.methods.label'),
      type: 'single',
      options: [{ value: 'all', label: t('paymentsMonth.methods.all') }, ...METHODS.filter((m) => m !== 'online' || view.methods.online > 0).map((m) => ({ value: m, label: t(`paymentsMonth.methods.${m}`) }))],
    },
    {
      id: 'flag',
      label: k('flags.label'),
      type: 'single',
      options: [{ value: 'all', label: k('flags.all') }, ...PAYMENT_FLAGS.map((f) => ({ value: f, label: k(`flags.${f}`) }))],
    },
  ]

  const row = (p: Payment) => {
    const voided = isVoided(p)
    const details = [methodWord(p), num(timeOf(paymentMoment(p), timeZone)), isPartRefunded(p) ? k('refunded') : '', twins.has(p.id) ? k('twice') : ''].filter(Boolean).join(' · ')
    // The receipt number gets its own line so it is never cut mid-number (#752 UI-12).
    const meta = (
      <>
        <span className="block truncate">{details}</span>
        {p.receiptNumber && <span className="block font-mono text-xs">{p.receiptNumber}</span>}
      </>
    )
    return (
      <MobileCardRow
        key={p.id}
        leading={<Avatar name={who(p)} size="md" className="ring-0" />}
        title={who(p)}
        meta={meta}
        trailing={
          voided ? (
            <span className="flex flex-col items-end gap-1">
              <s className="font-normal text-[rgb(var(--text-secondary))]">{formatWhole(p.amount)}</s>
              <StatusBadge tone="neutral" size="sm">{t('receiptDetail.state.voided')}</StatusBadge>
            </span>
          ) : (
            formatWhole(p.amount)
          )
        }
        href={`/finance/payments/${p.id}/receipt`}
        onPress={() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: p.id } })}
      />
    )
  }

  const listState = paymentsQuery.isError ? 'error' : paymentsQuery.isLoading || !settingsReady ? 'loading' : view.rowCount === 0 ? 'empty' : 'ready'

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        chrome="pushed"
        title={t('paymentsList.title')}
        back={{ label: k('back'), href: '/finance', onPress: () => void navigate({ to: '/' }) }}
        trailing={<TakePaymentLink label={t('overviewPage.takePayment')} />}
        subtitle={
          <span className="flex flex-col items-start">
            {months.length > 0 && (
              <PhoneMonthPicker
                label={monthLabel}
                ariaLabel={k('changeMonth', { month: monthLabel })}
                title={t('paymentsMonth.toolbar.month')}
                options={monthOptions}
                value={effective.month ?? 'all'}
                onSelect={(month) => set({ month, sel: undefined })}
              />
            )}
            {received && (
              <span className="text-[rgb(var(--text-secondary))]">
                {k('summary', { amount: formatShort(received.net), count: received.count })}
                {split.length > 0 && ` · ${split.join(', ')}`}
              </span>
            )}
          </span>
        }
        accessory={
          <SearchBar
            value={search.q ?? ''}
            onChange={(q) => set({ q: q || undefined, sel: undefined })}
            placeholder={k('search')}
            filterCount={(search.method ? 1 : 0) + (search.flag ? 1 : 0)}
            onOpenFilters={() => setFiltersOpen(true)}
          />
        }
        state={yearsQuery.isError ? 'error' : 'ready'}
        errorTitle={k('yearsFailed')}
        onRetry={() => void yearsQuery.refetch()}
      >
        {listState === 'ready' ? (
          <>
            {days.map((d) => (
              <GroupedList
                key={d.day}
                header={
                  <span className="flex items-baseline justify-between gap-3">
                    <span>{dayTitle(d.day)}</span>
                    <span className="tabular-nums">{d.payments.every(isVoided) ? t('receiptDetail.state.voided') : formatWhole(d.totals.kept)}</span>
                  </span>
                }
              >
                {d.payments.map(row)}
              </GroupedList>
            ))}
            {view.rowCount > limit && (
              <Button variant="secondary" className="self-center" onClick={() => setLimit((n) => n + PAGE)}>
                {labels.showMore(PAGE)}
              </Button>
            )}
          </>
        ) : (
          <MobileCardList
            items={[] as Payment[]}
            getKey={(p) => p.id}
            renderRow={row}
            state={listState}
            aria-label={t('paymentsList.title')}
            empty={{ title: emptyTitle, action: filtered ? { label: t('paymentsMonth.empty.clear'), onPress: () => set({ q: undefined, method: undefined, flag: undefined }) } : undefined }}
            errorTitle={t('paymentsMonth.error.title')}
            onRetry={() => void paymentsQuery.refetch()}
          />
        )}
      </MobilePageFrame>
      <FilterSheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        sections={sections}
        value={{ method: search.method ?? 'all', flag: search.flag ?? 'all' }}
        resetValue={{ method: 'all', flag: 'all' }}
        onApply={(next) => {
          const method = next.method === 'all' ? undefined : (next.method as PaymentsSearch['method'])
          const flag = next.flag === 'all' ? undefined : (next.flag as PaymentsSearch['flag'])
          set({ method, flag, sel: undefined })
        }}
      />
    </>
  )
}
