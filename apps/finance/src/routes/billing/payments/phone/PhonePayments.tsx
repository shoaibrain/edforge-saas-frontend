/**
 * Payments on a phone (#717 A3, M2): the month, its total and how it was
 * paid, search and filters, then the payments by day with each day's total.
 * The same school payment list as desktop (the list has no date filter on
 * the server), counted by the same `buildPaymentsView`, shown 25 rows at a
 * time; the month's total is the server's payments summary, as on desktop.
 * A row opens its receipt.
 *
 * Upright it is the one data view (#756 §6.5): a root page with the toolbar,
 * Method, Day, Month and To check (twice, part refunded, voided) in the sheet
 * over the loaded payments (so the count is the rows it then shows), chips,
 * and the honest filtered-empty state. A desktop `method`, `flag` or `month`
 * link opens as a chip. Board F2 has no month control, so upright the month
 * is the sheet's Month, as on Invoices (#777 QA 11a); the line above the list
 * says what the server counted for that month (or the year): the payments
 * received, so voided ones listed with their badge are not in it (QA 6c). On
 * its side the phone keeps the month picker.
 * Upright that line is the list board's summary line (S8-01): "Mangsir 2083:
 * NPR 11,00,400 · 186 payments", with the method split and the cash drawer
 * one tap away under Summary; the list ends "25 of 186 · Show 25 more", the
 * page kept in the URL (`page`) like the desktop pager's. Rows are the
 * Payments ListSpec's card slots, the same fields the desktop table reads.
 * Its rows are board F2's: the day's name over each group, and one line under
 * the name, "Grade 6 · RCP-0412 · Cash". The method always shows whole (#777
 * QA 4): the grade gives way first, then any refunded or twice flag, and only
 * then does a long receipt number ellipsize (it opens whole on the receipt).
 */
import { useId, useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import {
  FactsLine,
  FilterSheet,
  GroupedList,
  ListFilterEmpty,
  ListToolbar,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  OfflineBanner,
  Pager,
  RowInitials,
  cardSlots,
  decodeFilters,
  devicePage,
  encodeFilters,
  useIsPhonePortrait,
  useListFilters,
} from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import { useAcademicYears, usePaymentsSummary, useSchoolPaymentHistory } from '@edforge/finance-services'
import type { Payment } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { addIsoDays } from '@edforge/date-utils'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../../layouts/FinanceLayout'
import { useSchoolTimeZone, useSchoolToday } from '../../../../hooks/useSchoolToday'
import { useYearLabel } from '../../../../hooks/useYearLabel'
import { useLocalNumbers } from '../../../../hooks/useLocalNumbers'
import { paymentSearchText, paymentStudentLine } from '../../../../lib/payment-targets'
import { calendarKind, dayLabel, groupByDay, isVoided, monthKey, monthName, monthOf, monthsPeriod, paymentMethod, paymentMoment, paymentMonthKey, receivedOf, withPageReset, yearMonths, type MethodTotals, type PaymentMethod, type PaymentsSearch } from '../../../../lib/finance'
import { paymentFilters, paymentGroups, phoneMethodLabel } from '../../../../lib/phone-list-filters'
import { gradeLabelOf } from '../../../../components/billing/generate-invoice/labels'
import { UNKNOWN_GRADE } from '../../../../components/billing/generate-invoice/selection'
import { buildPaymentsView, paymentTwins } from '../../../../components/billing/payments-month/payment-view'
import { paymentFlagWords, paymentsListSpec, timeOf } from '../../../../components/billing/payments-month/payments-list-spec'
import { PaymentLine } from '../../../../components/billing/payments-month/PaymentLine'
import { PhoneMonthPicker } from '../../../../components/shared/PhoneMonthPicker'
import { CounterOpen } from '../../../../components/billing/payments-month/CounterOpen'
import { TakePaymentLink } from '../../../../components/shared/TakePaymentLink'

const PAGE = 25
const METHODS: PaymentMethod[] = ['cash', 'bank_transfer', 'cheque', 'online']

export function PhonePayments({ schoolId, search }: { schoolId: string; search: PaymentsSearch }) {
  const { t, i18n } = useTranslation('payments')
  const { num, vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`paymentsMonth.phone.${key}`, vals(o))
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const summaryId = useId()
  const [summaryOpen, setSummaryOpen] = useState(false)
  const navigate = useNavigate()
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const schoolToday = useSchoolToday()
  const timeZone = useSchoolTimeZone()
  const calendar = calendarKind(settings.calendarSystem)
  const { formatWhole, formatShort } = useCurrency(settings, { platformLanguage: i18n.language })
  const { label: labelOf } = useYearLabel()
  const portrait = useIsPhonePortrait()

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
    // Upright the month is a filter in the sheet, so the list holds every payment loaded (#777 QA 11a).
    if (portrait) return { ...search, month: 'all' }
    if (search.month) return search
    return { ...search, month: months.some((m) => monthKey(m) === currentMonthKey) ? currentMonthKey : 'all' }
  }, [search, months, currentMonthKey, portrait])

  const who = (p: Payment) => paymentStudentLine(p, t) ?? '—'
  const twins = useMemo(() => paymentTwins(all), [all])
  const view = useMemo(
    () =>
      buildPaymentsView({
        payments: all,
        months,
        // Method and the flags are the sheet's now: the view gives the month's (or the search's) payments.
        search: { ...effective, method: undefined, flag: undefined, sort: undefined },
        calendar,
        timeZone,
        schoolToday,
        twins,
        // Every invoice a payment paid, not only the row's label ("2 invoices" on a family payment).
        matches: (p, q) => `${p.receiptNumber ?? ''} ${paymentSearchText(p, t, settings)}`.toLowerCase().includes(q),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- who and the target label only read settings and t
    [all, months, effective, calendar, timeZone, schoolToday, twins],
  )

  const value = useMemo(() => paymentFilters(search, decodeFilters(search.filters), portrait), [search, portrait])
  // Upright, the month the summary counts is the Month chip's; on its side, the picker's.
  const chosenMonth = portrait ? [value.month ?? []].flat()[0] : undefined
  const pickedMonth = portrait ? (view.months.find((m) => m.key === chosenMonth) ?? null) : view.picked
  const period = pickedMonth ? monthsPeriod([pickedMonth.month], calendar, year) : monthsPeriod(months, calendar, year)
  const summary = usePaymentsSummary(schoolId, period, { enabled: !!period })
  const received = settingsReady && summary.data ? receivedOf(summary.data) : null
  const totals: MethodTotals = pickedMonth?.totals ?? view.year
  const split = METHODS.filter((m) => totals[m] > 0).map((m) => `${t(`paymentsMonth.methods.${m}`)} ${formatShort(totals[m])}`)

  const yesterday = addIsoDays(schoolToday, -1)
  const scoped = useMemo(() => view.days.flatMap((d) => d.payments), [view.days])
  const groups = useMemo(
    () =>
      paymentGroups(t, {
        payments: scoped,
        timeZone,
        today: schoolToday,
        yesterday,
        inView: (day) => !pickedMonth || view.searching || monthKey(monthOf(day, calendar)) === pickedMonth.key,
        twins,
        value,
        ...(portrait
          ? {
              months: months.map((m) => ({ key: monthKey(m), label: `${monthName(m, calendar, lang)} ${num(m.year)}` })),
              monthOf: (p: Payment) => paymentMonthKey(p, timeZone, calendar),
            }
          : {}),
      }),
    [t, scoped, timeZone, schoolToday, yesterday, pickedMonth, view.searching, calendar, twins, value, portrait, months, lang, num],
  )
  const filters = useListFilters(groups, value, (next) =>
    set({ filters: encodeFilters(next), method: undefined, flag: undefined, sel: undefined, ...(portrait ? { month: undefined } : {}) }),
  )
  const rows = filters.filter(scoped)

  // 25 at a time, the page in the URL: a new search or filter goes back to the first 25 (withPageReset).
  const shown = devicePage(rows, { page: search.page ?? 1, size: PAGE, more: true })
  const onPage = new Set(shown.rows.map((p) => p.id))
  const days = groupByDay(rows, timeZone)
    .map((d) => ({ ...d, payments: d.payments.filter((p) => onPage.has(p.id)) }))
    .filter((d) => d.payments.length > 0)

  const monthLabel = view.picked ? `${monthName(view.picked.month, calendar, lang)} ${num(view.picked.month.year)}` : k('allYear', { year: year ? labelOf(year) : '' })
  const monthOptions = [
    { value: 'all', label: k('allYear', { year: year ? labelOf(year) : '' }) },
    ...months.map((m) => ({ value: monthKey(m), label: `${monthName(m, calendar, lang)} ${num(m.year)}` })),
  ]
  const dayTitle = (day: string) => (day === schoolToday ? t('paymentsMonth.table.today') : day === yesterday ? t('paymentsMonth.table.yesterday') : dayLabel(day, calendar, lang))
  const narrowed = !!search.q || filters.on
  const pickedName = view.picked ? monthName(view.picked.month, calendar, lang) : ''
  const later = !!view.picked && view.picked.key > currentMonthKey
  const emptyTitle = later ? t('paymentsMonth.empty.later', { month: pickedName }) : t('paymentsMonth.empty.month', { month: pickedName || (year ? labelOf(year) : '') })
  const listName = t('phoneLists.payments.list')

  const methodWord = (p: Payment) => t(`paymentsMonth.methods.${paymentMethod(p.gateway)}`)
  const flags = (p: Payment) => paymentFlagWords(p, twins, k)
  // The receipt number gets its own line so it is never cut mid-number (#752 UI-12); upright it keeps whole on F2's one line.
  const phoneLine = (p: Payment) =>
    portrait ? (
      <PaymentLine
        grade={p.gradeLevel && p.gradeLevel !== UNKNOWN_GRADE ? gradeLabelOf(p.gradeLevel, t) : undefined}
        receipt={p.receiptNumber}
        method={phoneMethodLabel(t, p.gateway)}
        flags={flags(p).join(' · ')}
      />
    ) : (
      <>
        <span className="block truncate">{[methodWord(p), num(timeOf(paymentMoment(p), timeZone)), ...flags(p)].join(' · ')}</span>
        {p.receiptNumber && <span className="block font-mono text-xs">{p.receiptNumber}</span>}
      </>
    )
  const spec = paymentsListSpec({
    t,
    money: formatWhole,
    timeZone,
    who,
    applied: () => '',
    twinReceipt: () => null,
    phoneLine,
    empty: emptyTitle,
  })
  const row = (p: Payment) => (
    <MobileCardRow
      key={p.id}
      // A payment's one student, or the student its one target names (older payments carry only targets), as the overview's rows.
      leading={<RowInitials name={who(p)} src={personPicture('student', p.studentId ?? (p.targets?.length === 1 ? p.targets[0]?.studentId : undefined))} />}
      {...cardSlots(spec.fields, p)}
      href={spec.rowHref(p)}
      onPress={() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: p.id } })}
    />
  )

  const listState = paymentsQuery.isError ? 'error' : paymentsQuery.isLoading || !settingsReady ? 'loading' : rows.length === 0 ? 'empty' : 'ready'
  // No payment has come in yet: the counter's first look (payments.html `empty`).
  const counterOpen = listState === 'empty' && all.length === 0
  const month = (
    <span className="flex flex-col items-start">
      {months.length > 0 && (
        <PhoneMonthPicker
          label={monthLabel}
          ariaLabel={k('changeMonth', { month: monthLabel })}
          title={t('paymentsMonth.toolbar.month')}
          options={monthOptions}
          value={effective.month ?? 'all'}
          onSelect={(next) => set({ month: next, sel: undefined })}
        />
      )}
      {received && (
        <span className="text-[rgb(var(--text-secondary))]">
          {k('summary', { amount: formatShort(received.net), count: received.count })}
          {split.length > 0 && ` · ${split.join(', ')}`}
        </span>
      )}
    </span>
  )

  // Upright there is no picker (F2): the summary line says what the server counted, received payments, and for when (L-19).
  const periodName = pickedMonth ? `${monthName(pickedMonth.month, calendar, lang)} ${num(pickedMonth.month.year)}` : year ? labelOf(year) : ''
  const drawer = view.drawer
  const counted = received && (
    <>
      <FactsLine
        variant="summary"
        label={t('paymentsMonth.band')}
        items={[{ label: k('summaryLead', { period: periodName, amount: formatWhole(received.net) }) }, { label: k('summaryCount', { count: received.count }) }]}
        disclosure={{ expanded: summaryOpen, onToggle: () => setSummaryOpen((o) => !o), controls: summaryId }}
      />
      {summaryOpen && (
        <dl id={summaryId} className="mb-3 grid gap-2 rounded-xl bg-[rgb(var(--background-secondary))] px-3.5 py-3 text-sm">
          <div>
            <dt className="text-[rgb(var(--text-secondary))]">{t('paymentsMonth.collected.bar')}</dt>
            <dd className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{split.length > 0 ? split.join(' · ') : '—'}</dd>
          </div>
          <div>
            <dt className="text-[rgb(var(--text-secondary))]">{drawer.inDrawer < 0 ? t('paymentsMonth.drawer.labelOut') : t('paymentsMonth.drawer.label')}</dt>
            <dd className="tabular-nums">
              <b className="font-semibold text-[rgb(var(--text-primary))]">{formatWhole(Math.abs(drawer.inDrawer))}</b>{' '}
              <span className="text-[rgb(var(--text-secondary))]">{t('paymentsMonth.drawer.unit', { cashIn: formatWhole(drawer.cashIn), refunded: formatWhole(drawer.cashRefunded) })}</span>
            </dd>
          </div>
        </dl>
      )}
    </>
  )

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        chrome={portrait ? 'root' : 'pushed'}
        title={t('paymentsList.title')}
        back={{ label: k('back'), href: '/finance', onPress: () => void navigate({ to: '/' }) }}
        trailing={<TakePaymentLink label={t('overviewPage.takePayment')} />}
        subtitle={counterOpen ? t('paymentsMonth.counterOpen.today', { date: dayLabel(schoolToday, calendar, lang) }) : portrait ? undefined : month}
        accessory={
          counterOpen ? undefined : (
            <ListToolbar
              listName={listName}
              search={search.q ?? ''}
              onSearch={(q) => set({ q: q || undefined, sel: undefined })}
              chips={filters.chips}
              onRemoveChip={filters.remove}
              onOpenFilters={filters.openSheet}
            />
          )
        }
        state={yearsQuery.isError ? 'error' : 'ready'}
        errorTitle={k('yearsFailed')}
        onRetry={() => void yearsQuery.refetch()}
      >
        {portrait && !counterOpen && counted}
        {counterOpen ? (
          <CounterOpen schoolId={schoolId} today={schoolToday} money={formatWhole} />
        ) : listState === 'empty' && narrowed ? (
          <ListFilterEmpty listName={listName} onClear={() => set({ q: undefined, filters: undefined, method: undefined, flag: undefined, sel: undefined })} />
        ) : listState === 'ready' ? (
          <>
            {days.map((d) => (
              <GroupedList
                key={d.day}
                header={
                  // Upright the day's name stands alone (F2); on its side it carries the day's total.
                  portrait ? (
                    dayTitle(d.day)
                  ) : (
                    <span className="flex items-baseline justify-between gap-3">
                      <span>{dayTitle(d.day)}</span>
                      <span className="tabular-nums">{d.payments.every(isVoided) ? t('receiptDetail.state.voided') : formatWhole(d.totals.kept)}</span>
                    </span>
                  )
                }
              >
                {d.payments.map(row)}
              </GroupedList>
            ))}
            <Pager
              variant="more"
              className="mt-2"
              page={shown.page}
              pages={shown.pages}
              from={shown.from}
              to={shown.to}
              total={shown.total}
              size={PAGE}
              onPage={(page) => set({ page })}
            />
          </>
        ) : (
          <MobileCardList
            items={[] as Payment[]}
            getKey={(p) => p.id}
            renderRow={row}
            state={listState}
            aria-label={t('paymentsList.title')}
            empty={{ title: emptyTitle }}
            errorTitle={t('paymentsMonth.error.title')}
            onRetry={() => void paymentsQuery.refetch()}
          />
        )}
      </MobilePageFrame>
      <FilterSheet
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        resultCount={(draft) => filters.filter(scoped, draft).length}
      />
    </>
  )
}
