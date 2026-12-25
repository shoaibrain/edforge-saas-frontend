/**
 * Payments: the money that came in, month by month and day by day.
 *
 * One band (the year, the twelve months by method, Collected in the month,
 * Cash in the drawer today, the month's things to check), then search, the
 * method chips and the payments grouped by day. "All year" and Collected are
 * the server's payments summary; the rest is counted from the school's
 * payments through `lib/finance`, which the list needs anyway (the payment
 * list has no date filter). The URL holds the view.
 * Route: /finance/payments. Phones get PhonePayments (#717 A3, M2).
 */
import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { InlineAlert, LIST_DEFAULT_PAGE_SIZE, ListToolbar, PageHero, PillSelect, QuickLookFrame, SelectionContextBar, cn, useIsPhone, type SelectionAction } from '@edforge/ui'
import { useAcademicYears, useCloseDrawer, useExportPaymentsCsv, usePaymentsSummary, useSchoolPaymentHistory } from '@edforge/finance-services'
import type { Payment } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { csvCell } from '@edforge/ui/csv'
import { useFinanceFlag, usePermission, usePersonas } from '@edforge/abac'
import { CloseDrawerDialog } from '../../../components/billing/payments-month/CloseDrawerDialog'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolTimeZone, useSchoolToday } from '../../../hooks/useSchoolToday'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { YearUnavailable } from '../../../components/shared/YearUnavailable'
import { decides, isFinancePersona, reversalRight, type Reversal } from '../../../lib/money/rights'
import { backendPending } from '../../../lib/backend-pending'
import { paymentSearchText, paymentStudentLine, paymentTargetLabel } from '../../../lib/payment-targets'
import { addIsoDays } from '@edforge/date-utils'
import { calendarKind, dayLabel, isVoided, keptAmount, monthKey, monthName, monthOf, monthsPeriod, paymentMethod, paymentMoment, receivedOf, withPageReset, yearMonths, type PageSize, type PaymentMethod, type PaymentsSearch } from '../../../lib/finance'
import { PaymentsActions, PaymentsBand } from '../../../components/billing/payments-month/PaymentsBand'
import { CounterOpen } from '../../../components/billing/payments-month/CounterOpen'
import { PaymentsList } from '../../../components/billing/payments-month/PaymentsList'
import { PaymentQuickLook } from '../../../components/billing/payments-month/PaymentQuickLook'
import { paymentColumns, paymentsListSpec } from '../../../components/billing/payments-month/payments-list-spec'
import { usePaymentActions } from '../../../components/billing/payments-month/usePaymentActions'
import { buildPaymentsView, paymentTwins } from '../../../components/billing/payments-month/payment-view'
import { PhonePayments } from './phone/PhonePayments'
import { CHIP, CHIP_OFF, CHIP_SELECTED } from '../../../components/shared/chip-styles'


export default function PaymentsPage() {
  const isPhone = useIsPhone()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const search = useSearch({ strict: false }) as PaymentsSearch
  return isPhone ? <PhonePayments key={schoolId} schoolId={schoolId} search={search} /> : <DesktopPayments />
}

function DesktopPayments() {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`paymentsMonth.${key}`, opts)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as PaymentsSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const can = useCanMoney(schoolId)
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const schoolToday = useSchoolToday()
  const timeZone = useSchoolTimeZone()
  const { formatWhole, formatCompact } = useCurrency(settings, { platformLanguage: i18n.language })
  const calendar = calendarKind(settings.calendarSystem)

  const set = (patch: Partial<PaymentsSearch>) =>
    void navigate({ to: '/payments', search: (prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) }), replace: true })
  const listTop = useRef<HTMLDivElement>(null)
  const goPage = (page: number) => {
    set({ page: page > 1 ? page : undefined })
    listTop.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label: labelOf, options: yearOptions } = useYearLabel()
  const yearLabel = labelOf(year)
  const paymentsQuery = useSchoolPaymentHistory(schoolId)
  const exportCsv = useExportPaymentsCsv()
  const actions = usePaymentActions(schoolId)
  // Void and refund undo money already taken: only roles that may delete
  // billing records (not a Vice Principal). Once the school's money rule is on,
  // the server refuses all but what the receipt page offers.
  const canReverse = usePermission('delete', 'billing', schoolId || undefined)
  const moneyRules = useFinanceFlag('finMoneyApprovals')
  const personas = usePersonas(undefined, schoolId).filter(isFinancePersona)
  const reverses = (action: Reversal) => {
    if (!moneyRules) return canReverse || personas.includes('admin')
    const right = reversalRight(personas, action, moneyRules)
    return right === 'do' || decides(right)
  }
  const voids = (p: Payment) => {
    const at = p.paidAt ?? p.createdAt
    const day = at.includes('T') ? new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date(at)) : at
    return reverses(day === schoolToday ? 'void-payment-same-day' : 'void-payment-after-close')
  }

  // A placeholder until settings resolve and the payments load: never a short total.
  const ready = settingsReady && !paymentsQuery.isLoading
  const money = (amount: number) => (ready ? formatWhole(amount) : '—')
  const short = (amount: number) => (ready ? formatCompact(amount) : '—')

  const all: Payment[] = useMemo(() => paymentsQuery.data ?? [], [paymentsQuery.data])
  const months = useMemo(() => (year ? yearMonths(year.startDate, calendar) : []), [year, calendar])
  const currentMonthKey = monthKey(monthOf(schoolToday, calendar))
  const effective: PaymentsSearch = useMemo(() => {
    if (search.month) return search
    return { ...search, month: months.some((m) => monthKey(m) === currentMonthKey) ? currentMonthKey : 'all' }
  }, [search, months, currentMonthKey])

  const who = (p: Payment) => paymentStudentLine(p, t) ?? '—'
  const applied = (p: Payment) => paymentTargetLabel(p, t, settings) ?? '—'
  const twins = useMemo(() => paymentTwins(all), [all])
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all])
  const twinReceipt = (p: Payment) => {
    const id = twins.get(p.id)
    return id ? (byId.get(id)?.receiptNumber ?? null) : null
  }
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
        // Every invoice a payment paid, not only the row's label ("2 invoices" on a family payment).
        matches: (p, q) => `${p.receiptNumber ?? ''} ${paymentSearchText(p, t, settings)}`.toLowerCase().includes(q),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the matcher only reads settings and t, which `all`/`effective` re-render with
    [all, months, effective, calendar, timeZone, schoolToday, twins],
  )

  const yearPeriod = monthsPeriod(months, calendar, year)
  const pickedPeriod = view.picked ? monthsPeriod([view.picked.month], calendar, year) : yearPeriod
  const yearSummary = usePaymentsSummary(schoolId, yearPeriod, { enabled: !!yearPeriod })
  const pickedSummary = usePaymentsSummary(schoolId, pickedPeriod, { enabled: !!pickedPeriod })
  const summaryFailed = yearSummary.isError || pickedSummary.isError
  const summaryTruncated = !!yearSummary.data?.truncated || !!pickedSummary.data?.truncated

  const drawerContract = useFinanceFlag('finS6Contracts')
  const closeDrawer = useCloseDrawer(schoolId)
  const [closingDay, setClosingDay] = useState(false)

  const quick = search.sel ? byId.get(search.sel) : undefined
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)

  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  // Only ticked rows still on screen count: a void or a filter change can take a ticked row out of view.
  const shownIds = new Set(view.days.flatMap((d) => d.payments.map((p) => p.id)))
  const pickedRows = all.filter((p) => picked.has(p.id) && shownIds.has(p.id))
  const clearPicked = () => setPicked(new Set())
  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const toggleAll = (ids: string[], on: boolean) =>
    setPicked((prev) => {
      const next = new Set(prev)
      for (const id of ids) {
        if (on) next.add(id)
        else next.delete(id)
      }
      return next
    })
  const pickedKept = pickedRows.reduce((n, p) => n + keptAmount(p), 0)
  const pickedCash = pickedRows.filter((p) => paymentMethod(p.gateway) === 'cash').reduce((n, p) => n + keptAmount(p), 0)
  const sendPending = () => backendPending(k('pending.send'), ['POST send to guardians · invoice, receipt, statement (B10)'], { everyClick: true })
  const exportRows = (rows: Payment[]) => {
    const head = ['Receipt', 'Paid at', 'Paid for', 'Applied to', 'Method', 'Amount', 'Kept', 'Status']
    const cells = rows.map((p) => [p.receiptNumber ?? '', p.paidAt ?? p.createdAt, who(p), applied(p), paymentMethod(p.gateway), p.amount, keptAmount(p), p.status])
    const csv = [head, ...cells].map((r) => r.map(csvCell).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `payments-${schoolToday}.csv`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 100)
  }
  // Two ticked payments that are one payment's twin: offer to void the later one.
  const pair = pickedRows.length === 2 && twins.get(pickedRows[0]!.id) === pickedRows[1]!.id ? [...pickedRows].sort((a, b) => (paymentMoment(a) < paymentMoment(b) ? -1 : 1)) : null
  const selectionActions: SelectionAction[] = [
    { id: 'send', label: k('selection.send'), applicableIds: pickedRows.filter((p) => !isVoided(p)).map((p) => p.id), onAction: sendPending },
    { id: 'pdf', label: k('selection.pdfs'), applicableIds: pickedRows.map((p) => p.id), onAction: () => actions.exportPdfs(pickedRows, clearPicked) },
    { id: 'export', label: k('selection.export'), applicableIds: pickedRows.map((p) => p.id), onAction: () => exportRows(pickedRows) },
    ...(pair && voids(pair[1]!) && pair[1]!.status === 'completed'
      ? [{ id: 'void-twin', label: k('selection.voidOne', { receipt: pair[1]!.receiptNumber ?? '', other: pair[0]!.receiptNumber ?? '' }), applicableIds: [pair[1]!.id], danger: true, onAction: () => actions.void(pair[1]!) }]
      : []),
  ]

  const pickedName = view.picked ? monthName(view.picked.month, calendar, lang) : ''
  const filtered = !!(search.q || search.method || search.flag)
  const later = !!view.picked && view.picked.key > currentMonthKey
  const emptyText = filtered ? k('empty.filters') : later ? k('empty.later', { month: pickedName }) : k('empty.month', { month: pickedName || (year?.name ?? '') })
  // One declaration of the list (S8-01): the table's columns here, the card slots on a phone.
  const spec = paymentsListSpec({ t, money, timeZone, who, applied, twinReceipt, phoneLine: () => null, empty: emptyText })
  const period = view.picked ? `${pickedName} ${view.picked.month.year}` : k('period.allYear', { year: yearLabel })
  const methodChips: Array<{ id: PaymentMethod | 'all'; label: string }> = [
    { id: 'all', label: k('methods.all') },
    { id: 'cash', label: k('methods.cash') },
    { id: 'bank_transfer', label: k('methods.bank_transfer') },
    { id: 'cheque', label: k('methods.cheque') },
    ...(view.methods.online > 0 ? [{ id: 'online' as const, label: k('methods.online') }] : []),
  ]

  /* Offline, a first read waits with no data and no error: that is not an empty school. */
  if (yearsQuery.isError || (yearsQuery.fetchStatus === 'paused' && !yearsQuery.data)) {
    return (
      <div className="p-6">
        <PageHero variant="page" title={t('paymentsList.title')} />
        <YearUnavailable error={yearsQuery.error} onRetry={() => void yearsQuery.refetch()} />
      </div>
    )
  }

  if (!yearsQuery.isLoading && years.length === 0) {
    return (
      <div className="p-6">
        <PageHero variant="page" title={t('paymentsList.title')} />
        <InlineAlert variant="info">{t('invoicesMonth.noYear')}</InlineAlert>
      </div>
    )
  }

  // No payment has come in yet: the counter's first look (payments.html `empty`), not an empty table.
  if (ready && !paymentsQuery.isError && all.length === 0) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <PageHero
          variant="page"
          title={t('paymentsList.title')}
          description={k('counterOpen.today', { date: dayLabel(schoolToday, calendar, lang) })}
          menu={<PaymentsActions onTakePayment={can('take-payment') ? () => void navigate({ to: '/payments/record' }) : undefined} />}
        />
        <CounterOpen schoolId={schoolId} today={schoolToday} money={formatWhole} />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHero
        variant="page"
        title={t('paymentsList.title')}
        description={period}
        menu={
          <PaymentsActions
            onExport={() => exportCsv.mutate(schoolId, { onError: () => toast.error(k('error.exportFailed')) })}
            exporting={exportCsv.isPending}
            onBill={can('bill-students') ? () => void navigate({ to: '/invoices/generate' }) : undefined}
            onTakePayment={can('take-payment') ? () => void navigate({ to: '/payments/record' }) : undefined}
          />
        }
      />
      {actions.dialogs}
      {paymentsQuery.isError ? (
        <div role="alert" className="rounded-2xl border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg)/0.14)] px-5 py-4 text-sm">
          <p className="font-semibold text-[rgb(var(--text-primary))]">{k('error.title')}</p>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">{k('error.body')}</p>
          <button type="button" className="mt-3 font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={() => void paymentsQuery.refetch()}>
            {k('error.retry')}
          </button>
        </div>
      ) : (
        <>
          <PaymentsBand
            view={view}
            received={{
              year: yearSummary.data ? { ...receivedOf(yearSummary.data), refundedCount: yearSummary.data.refunded.count } : undefined,
              period: pickedSummary.data ? { ...receivedOf(pickedSummary.data), refundedCount: pickedSummary.data.refunded.count } : undefined,
              failed: summaryFailed,
              onRetry: () => {
                if (yearSummary.isError) void yearSummary.refetch()
                if (pickedSummary.isError) void pickedSummary.refetch()
              },
            }}
            years={yearOptions(years)}
            yearId={year?.yearId ?? ''}
            yearName={yearLabel}
            onYear={(yearId) => set({ year: yearId, month: undefined, sel: undefined })}
            calendar={calendar}
            currentMonthKey={currentMonthKey}
            search={effective}
            onMonth={(key) => set({ month: key ?? 'all', sel: undefined })}
            onFlag={(flag) => set({ flag, sel: undefined })}
            money={money}
            short={short}
            loading={!ready}
            onMonthReport={() => backendPending(k('pending.monthReport'), ['GET /finance/schools/:s/reports/monthly · month report'], { everyClick: true })}
            onCloseDay={() => (drawerContract ? setClosingDay(true) : backendPending(k('pending.closeDay'), ['POST /finance/schools/:s/drawer-closes · close a cashier drawer (edforge#1504)'], { everyClick: true }))}
          />
          {summaryTruncated && <InlineAlert variant="warning">{k('totals.truncated')}</InlineAlert>}
          {paymentsQuery.isLoading ? (
            <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">
              {k('loading')}
            </p>
          ) : (
            <>
              {/* Search, month, sort and method filter one list: they sit together, and the first row stays above the fold. */}
              <div className="flex flex-col gap-3">
                <ListToolbar
                  layout="desktop"
                  listName={t('paymentsList.title')}
                  placeholder={k('toolbar.search')}
                  search={search.q ?? ''}
                  onSearch={(q) => set({ q: q || undefined, sel: undefined })}
                  debounceMs={0}
                  minChars={1}
                  chips={[]}
                  onRemoveChip={() => undefined}
                  controls={
                    <PillSelect
                      label={k('toolbar.month')}
                      value={effective.month ?? 'all'}
                      active={!view.searching && !!effective.month && effective.month !== 'all'}
                      options={[{ value: 'all', label: k('toolbar.allYear') }, ...months.map((m) => ({ value: monthKey(m), label: `${monthName(m, calendar, lang)} ${m.year}` }))]}
                      onChange={(v) => set({ month: v, sel: undefined })}
                    />
                  }
                  end={
                    <PillSelect
                      label={k('toolbar.sort')}
                      value={search.sort ?? 'newest'}
                      options={[
                        { value: 'newest', label: k('toolbar.newest') },
                        { value: 'largest', label: k('toolbar.largest') },
                      ]}
                      onChange={(v) => set({ sort: v === 'largest' ? 'largest' : undefined })}
                    />
                  }
                />
                <div className="flex flex-wrap items-center gap-2">
                  <div role="group" aria-label={k('methods.label')} className="flex flex-wrap gap-2">
                    {methodChips.map((c) => {
                      const on = (search.method ?? 'all') === c.id
                      return (
                        <button key={c.id} type="button" aria-pressed={on} className={cn(CHIP, on ? CHIP_SELECTED : CHIP_OFF)} onClick={() => set({ method: c.id === 'all' ? undefined : c.id, sel: undefined })}>
                          {c.label} <b className="font-semibold tabular-nums">{view.methods[c.id]}</b>
                        </button>
                      )
                    })}
                  </div>
                  <span className="flex-1" />
                  <span className="text-xs text-[rgb(var(--text-tertiary))]">
                    {view.searching ? k('showing.search') : view.picked ? k('showing.month', { month: period }) : k('showing.year', { year: yearLabel })}
                  </span>
              </div>
              </div>
              {/* Quick look in the page (S6-07): 400 px beside the list at 1280 and up, above it below. */}
              <div ref={listTop} className="scroll-mt-4">
                <QuickLookFrame
                  width={400}
                  panel={
                    quick && (
                      <PaymentQuickLook
                        key={quick.id}
                        payment={quick}
                        schoolId={schoolId}
                        calendar={calendar}
                        lang={lang}
                        timeZone={timeZone}
                        money={money}
                        who={who(quick)}
                        twinReceipt={twinReceipt(quick)}
                        onClose={() => set({ sel: undefined })}
                        returnFocus={() => focusRow(quick.id)}
                        onOpenReceipt={() => void navigate({ to: '/payments/$paymentId/receipt', params: { paymentId: quick.id } })}
                        onSend={sendPending}
                        onRefund={reverses('refund') ? () => actions.refund(quick) : undefined}
                        onVoid={voids(quick) ? () => actions.void(quick) : undefined}
                      />
                    )
                  }
                >
                  <PaymentsList
                    days={view.days}
                    fields={paymentColumns(spec, !!quick)}
                    sort={search.sort ?? 'newest'}
                    page={search.page}
                    size={search.size ?? LIST_DEFAULT_PAGE_SIZE}
                    onPage={goPage}
                    onSize={(size) => set({ size: size === LIST_DEFAULT_PAGE_SIZE ? undefined : (size as PageSize) })}
                    schoolToday={schoolToday}
                    yesterday={addIsoDays(schoolToday, -1)}
                    calendar={calendar}
                    lang={lang}
                    money={money}
                    who={who}
                    onOpen={(p) => set({ sel: p.id })}
                    selectedId={search.sel}
                    selected={picked}
                    onToggle={toggle}
                    onToggleAll={toggleAll}
                    emptyText={emptyText}
                    onClear={filtered ? () => set({ q: undefined, method: undefined, flag: undefined }) : undefined}
                  />
                </QuickLookFrame>
              </div>
              {pickedRows.length > 0 && (
                <div className="sticky bottom-4 z-10 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-elevated))] p-1 shadow-lg">
                  <SelectionContextBar
                    selectedCount={pickedRows.length}
                    totalCount={view.rowCount}
                    onClear={clearPicked}
                    onSelectAll={() => toggleAll(view.days.flatMap((d) => d.payments.map((p) => p.id)), true)}
                    actions={selectionActions}
                    aria-label={k('selection.region')}
                    labels={{
                      selected: (count) => k('selection.summary', { count, kept: money(pickedKept), cash: money(pickedCash) }),
                      selectAll: (total) => t('headerZone.selection.selectAll', { count: total }),
                      clear: t('headerZone.selection.clear'),
                    }}
                  />
                </div>
              )}
            </>
          )}
        </>
      )}
      {closingDay && (
        <CloseDrawerDialog
          dayLabel={dayLabel(schoolToday, calendar, lang)}
          inDrawer={view.drawer.inDrawer}
          money={money}
          isPending={closeDrawer.isPending}
          onClose={() => setClosingDay(false)}
          onSubmit={(countedCash, note) => closeDrawer.mutateAsync({ day: schoolToday, countedCash, ...(note ? { note } : {}) })}
        />
      )}
    </div>
  )
}
