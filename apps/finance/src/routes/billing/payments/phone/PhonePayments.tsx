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
 * Its rows are board F2's: the day's name over each group, and one line under
 * the name, "Grade 6 · RCP-0412 · Cash". The method always shows whole (#777
 * QA 4): the grade gives way first, then any refunded or twice flag, and only
 * then does a long receipt number ellipsize (it opens whole on the receipt).
 */
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import {
  Button,
  FilterSheet,
  GroupedList,
  ListFilterEmpty,
  ListToolbar,
  MobileCardList,
  MobileCardRow,
  MobilePageFrame,
  OfflineBanner,
  RowInitials,
  StatusBadge,
  decodeFilters,
  encodeFilters,
  useHigLabels,
  useIsPhonePortrait,
  useListFilters,
} from '@edforge/ui'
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

  // Back to the first 25 rows whenever what is listed changes.
  const scope = `${effective.month}|${search.q ?? ''}|${encodeFilters(filters.value) ?? ''}|${search.year ?? ''}`
  const [limit, setLimit] = useState(PAGE)
  const [shownScope, setShownScope] = useState(scope)
  if (scope !== shownScope) {
    setShownScope(scope)
    setLimit(PAGE)
  }
  let left = limit
  const days = groupByDay(rows, timeZone)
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
  const dayTitle = (day: string) => (day === schoolToday ? t('paymentsMonth.table.today') : day === yesterday ? t('paymentsMonth.table.yesterday') : dayLabel(day, calendar, lang))
  const narrowed = !!search.q || filters.on
  const pickedName = view.picked ? monthName(view.picked.month, calendar, lang) : ''
  const later = !!view.picked && view.picked.key > currentMonthKey
  const emptyTitle = later ? t('paymentsMonth.empty.later', { month: pickedName }) : t('paymentsMonth.empty.month', { month: pickedName || (year ? labelOf(year) : '') })
  const listName = t('phoneLists.payments.list')

  const methodWord = (p: Payment) => t(`paymentsMonth.methods.${paymentMethod(p.gateway)}`)
  const flags = (p: Payment) => [isPartRefunded(p) ? k('refunded') : '', twins.has(p.id) ? k('twice') : '']
  const row = (p: Payment) => {
    const voided = isVoided(p)
    const details = [methodWord(p), num(timeOf(paymentMoment(p), timeZone)), ...flags(p)].filter(Boolean).join(' · ')
    // The receipt number gets its own line so it is never cut mid-number (#752 UI-12); upright it keeps whole on F2's one line.
    const meta = portrait ? (
      <PaymentLine
        grade={p.gradeLevel && p.gradeLevel !== UNKNOWN_GRADE ? gradeLabelOf(p.gradeLevel, t) : undefined}
        receipt={p.receiptNumber}
        method={phoneMethodLabel(t, p.gateway)}
        flags={flags(p).filter(Boolean).join(' · ')}
      />
    ) : (
      <>
        <span className="block truncate">{details}</span>
        {p.receiptNumber && <span className="block font-mono text-xs">{p.receiptNumber}</span>}
      </>
    )
    return (
      <MobileCardRow
        key={p.id}
        leading={<RowInitials name={who(p)} />}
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

  const listState = paymentsQuery.isError ? 'error' : paymentsQuery.isLoading || !settingsReady ? 'loading' : rows.length === 0 ? 'empty' : 'ready'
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

  // Upright there is no picker (F2): the line says what the server counted, received payments, and for when.
  const periodName = pickedMonth ? `${monthName(pickedMonth.month, calendar, lang)} ${num(pickedMonth.month.year)}` : year ? labelOf(year) : ''
  const counted = received && (
    <span className="text-[rgb(var(--text-secondary))]">
      {k('received', { amount: formatShort(received.net), count: received.count, period: periodName })}
      {split.length > 0 && ` · ${split.join(', ')}`}
    </span>
  )

  return (
    <>
      <OfflineBanner />
      <MobilePageFrame
        chrome={portrait ? 'root' : 'pushed'}
        title={t('paymentsList.title')}
        back={{ label: k('back'), href: '/finance', onPress: () => void navigate({ to: '/' }) }}
        trailing={<TakePaymentLink label={t('overviewPage.takePayment')} />}
        subtitle={portrait ? undefined : month}
        accessory={
          <ListToolbar
            listName={listName}
            search={search.q ?? ''}
            onSearch={(q) => set({ q: q || undefined, sel: undefined })}
            chips={filters.chips}
            onRemoveChip={filters.remove}
            onOpenFilters={filters.openSheet}
          />
        }
        state={yearsQuery.isError ? 'error' : 'ready'}
        errorTitle={k('yearsFailed')}
        onRetry={() => void yearsQuery.refetch()}
      >
        {portrait && counted && <div className="text-sm">{counted}</div>}
        {listState === 'empty' && narrowed ? (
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
            {rows.length > limit && (
              <Button variant="secondary" className="self-center" onClick={() => setLimit((n) => n + PAGE)}>
                {/* Upright the button names what it adds: the next 25, or fewer when fewer are left (#777 A-4). */}
                {labels.showMore(portrait ? Math.min(PAGE, rows.length - limit) : PAGE)}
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

/** A part of the line with no text of its own: blank, or only separators (a blank section, backend #1612). */
const clean = (text?: string | null) => (text ?? '').replace(/^[\s·]+|[\s·]+$/g, '')

/**
 * Board F2's line under a payment: grade · receipt · method (· flags). The
 * method never shrinks, so it always shows (#777 QA 4). When the line is too
 * long the receipt number gives way first, then the flags, and the grade
 * last, so grade and method stay readable in a 343 px row (#777 A-3). A part
 * with no text is left out with its separator, so the line never ends in, or
 * holds, an empty "· ". Each later part carries its separator in front, in
 * `whitespace-pre`, which a flex item would otherwise trim.
 */
function PaymentLine({ grade, receipt, method, flags }: { grade?: string; receipt?: string | null; method: string; flags: string }) {
  const sep = ' · '
  const fit = 'min-w-0 overflow-hidden text-ellipsis whitespace-pre'
  const parts = [
    { part: 'grade', text: clean(grade), className: `${fit} shrink` },
    { part: 'receipt', text: clean(receipt), className: `${fit} shrink-[1000]` },
    { part: 'method', text: clean(method), className: 'flex-none whitespace-pre' },
    { part: 'flags', text: clean(flags), className: `${fit} shrink-[100]` },
  ].filter((p) => p.text)
  return (
    <span className="flex min-w-0">
      {parts.map((p, i) => (
        <span key={p.part} data-part={p.part} className={p.className}>
          {i > 0 ? sep : ''}
          {p.text}
        </span>
      ))}
    </span>
  )
}
