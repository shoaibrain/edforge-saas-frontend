/**
 * Invoices: the school's year of invoices.
 *
 * One band (the year, Due or Issued, the months, what is still owed, late
 * across the school by age, the drafts to issue), then the kit's
 * ListToolbar, the status chips with their counts, the drafts tray while
 * drafts are shown, and the list. S4-08 (L-19): the list is the server's,
 * 50 at a time, filtered by the list API (year, status or Open's status
 * list, grade, search, agreement); owed and late are the year's dashboard
 * summary through the owed model; the months and the chip counts are the
 * server's invoice totals for the same filters (`invoices/totals`), never a
 * sum of loaded rows, and left out when the totals are missing or partial.
 * A picked month filters the list and the chip counts by due or issue date
 * (S8-04, #909: `dueFrom`/`dueTo` or `issuedFrom`/`issuedTo`); a search
 * looks across the year. What the list API cannot filter (a term, a To do
 * flag) narrows the loaded rows and says so.
 * The URL holds the view. Route: /finance/invoices. Phones get PhoneInvoices
 * (#717 A3, M3).
 */
import { carryName } from '@edforge/config/carried-name'
import { useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Copy, ReceiptText } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { Button, InlineAlert, ListToolbar, PageHero, PillSelect, SelectionContextBar, Tabs, cn, useIsPhone, ErrorState, type SelectionAction } from '@edforge/ui'
import {
  owedSummary,
  useAcademicYears,
  useDashboardSummary,
  useExportInvoicesCsv,
  useFeeStructures,
  useGradingPeriods,
  useInvoiceTotals,
  useInvoicesInfinite,
  type InvoiceTotalsParams,
} from '@edforge/finance-services'
import type { Invoice, InvoiceFilterDto, InvoiceStatus } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { csvCell } from '@edforge/ui/csv'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../../hooks/useSchoolGradeOptions'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { YearUnavailable } from '../../../components/shared/YearUnavailable'
import { backendPending } from '../../../lib/backend-pending'
import { calendarKind, dayLabel, isListed, looksLikeTest, monthKey, monthName, monthOf, termsOf, withPageReset, yearMonths, type InvoicesSearch, type MonthView, type StatusChip } from '../../../lib/finance'
import { InvoicesActions, InvoicesBand } from '../../../components/billing/invoices-month/InvoicesBand'
import { CHIP, CHIP_OFF, CHIP_SELECTED } from '../../../components/shared/chip-styles'
import { lateText } from '../../../components/shared/late-tone'
import { InvoicesList } from '../../../components/billing/invoices-month/InvoicesList'
import { INVOICE_SORT_COLUMN, invoiceColumns, invoicesListSpec } from '../../../components/billing/invoices-month/invoices-list-spec'
import { bandMonths, buildInvoicesView, monthRange, wholeTotals, gradeOf, invoiceSignals, onceFeeIds } from '../../../components/billing/invoices-month/invoice-view'
import { InvoiceQuickLook } from '../../../components/billing/invoices-month/InvoiceQuickLook'
import { useInvoiceActions } from '../../../components/billing/invoices-month/useInvoiceActions'
import { DraftsTray } from '../../../components/billing/invoices-month/DraftsTray'
import { RepeatsTray } from '../../../components/billing/invoices-month/RepeatsTray'
import { PhoneInvoices } from './phone/PhoneInvoices'
import { ReadFailed } from '../../../components/shared/ReadFailed'

/** A server page of the list. */
const PAGE = 50
/** The status chips, in the board's order. */
const STATUS_CHIPS: ReadonlyArray<StatusChip | 'all'> = ['all', 'draft', 'open', 'paid', 'written_off']
/** Open, as the list API's status list. */
const OPEN_STATUSES: InvoiceStatus[] = ['issued', 'partially_paid', 'overdue']

export default function InvoicesPage() {
  const isPhone = useIsPhone()
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const search = useSearch({ strict: false }) as InvoicesSearch
  return isPhone ? <PhoneInvoices key={schoolId} schoolId={schoolId} search={search} /> : <DesktopInvoices />
}

function DesktopInvoices() {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, opts?: Record<string, unknown>) => t(`invoicesMonth.${key}`, opts)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as InvoicesSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const can = useCanMoney(schoolId)
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const schoolToday = useSchoolToday()
  const { formatWhole, formatCompact } = useCurrency(settings, { platformLanguage: i18n.language })
  const calendar = calendarKind(settings.calendarSystem)

  const set = (patch: Partial<InvoicesSearch>) =>
    void navigate({ to: '/invoices', search: (prev: Record<string, unknown>) => ({ ...prev, ...withPageReset(patch) }), replace: true })
  const listTop = useRef<HTMLDivElement>(null)

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label: labelOf, options: yearOptions } = useYearLabel()
  const yearLabel = labelOf(year)

  // The band: the year's totals from the dashboard summary, through the owed model.
  const yearSummary = useDashboardSummary(schoolId, { academicYear: year?.name }, { enabled: !!year?.name })
  const owed = yearSummary.data ? owedSummary(yearSummary.data) : null
  // The list: the server's pages, filtered by what the list API filters. Open is its status list.
  const query = search.q?.trim() ?? ''
  const searching = query.length >= 2
  const status: InvoiceStatus | InvoiceStatus[] | undefined =
    search.status ??
    (search.flag === 'drafts' || search.chip === 'draft'
      ? 'draft'
      : search.chip === 'paid'
        ? 'paid'
        : search.chip === 'written_off'
          ? 'written_off'
          : search.late
            ? 'overdue'
            : search.chip === 'open'
              ? OPEN_STATUSES
              : undefined)
  const listEnabled = !!search.agreementChainId || !!year?.name
  // The server's totals for the list's filters without the status, so every chip has its count; the months by due or issue month.
  const by: MonthView = search.by ?? 'due'
  const totalsParams: InvoiceTotalsParams = search.agreementChainId
    ? { agreementChainId: search.agreementChainId, monthBy: by }
    : { academicYear: year?.name, ...(search.grade && { gradeLevel: search.grade }), ...(searching && { search: query }), monthBy: by }
  const totalsQuery = useInvoiceTotals(schoolId, totalsParams, { enabled: listEnabled })
  const totals = wholeTotals(totalsQuery.data)
  // The months on the strip: the year's twelve in the totals' calendar; the school's month today.
  const months = useMemo(() => bandMonths(totals, (kind) => (year?.startDate ? yearMonths(year.startDate, kind) : [])), [totals, year?.startDate])
  const monthCalendar = months?.calendar ?? calendar
  const currentMonthKey = monthKey(monthOf(schoolToday, monthCalendar))
  // The picked month as AD days on the due or issue date (S8-04, #909); a search looks across the year.
  const range = searching ? null : monthRange(search.month, monthCalendar, totalsQuery.data?.byMonth)
  const bounds = range ? (by === 'due' ? { dueFrom: range.from, dueTo: range.to } : { issuedFrom: range.from, issuedTo: range.to }) : {}
  const pickedMonth = range && search.month ? (months?.months.find((m) => m.key === search.month)?.month ?? null) : null
  const pickedName = pickedMonth ? `${monthName(pickedMonth, monthCalendar, lang)} ${pickedMonth.year}` : null
  const filters: InvoiceFilterDto = search.agreementChainId
    ? { agreementChainId: search.agreementChainId, ...bounds }
    : { academicYear: year?.name, ...(status && { status }), ...(search.grade && { gradeLevel: search.grade }), ...(searching && { search: query }), ...bounds }
  const invoicesQuery = useInvoicesInfinite(schoolId, filters, { limit: PAGE, enabled: listEnabled })
  // The chips count the picked month: its own totals, read when a month is picked.
  const monthTotalsQuery = useInvoiceTotals(schoolId, { ...totalsParams, ...bounds }, { enabled: listEnabled && !!range })
  const counted = range ? wholeTotals(monthTotalsQuery.data) : totals
  // Never paint amounts in the fallback currency while settings resolve: a placeholder is never short.
  const ready = settingsReady
  const money = (amount: number) => (ready ? formatWhole(amount) : '—')
  const short = (amount: number) => (ready ? formatCompact(amount) : '—')
  // A search finds nothing this year: look in every year.
  const lookElsewhere = !search.agreementChainId && searching && !!year?.name && !invoicesQuery.isLoading && !invoicesQuery.isSettling && !invoicesQuery.error && !invoicesQuery.hasMore && invoicesQuery.items.length === 0
  const serverQuery = useInvoicesInfinite(schoolId, { search: query }, { limit: PAGE, enabled: lookElsewhere })
  const termsQuery = useGradingPeriods(schoolId, year?.yearId)
  const structuresRead = useFeeStructures(schoolId)
  const structures = structuresRead.data
  const onceFees = useMemo(() => onceFeeIds(structures, schoolToday), [structures, schoolToday])
  const { options: gradeChoices } = useSchoolGradeOptions(schoolId || null)
  const exportCsv = useExportInvoicesCsv()

  const allInvoices: Invoice[] = invoicesQuery.items as Invoice[]
  // The server filters by the month; the loaded rows are not narrowed by it again.
  // The server can't sort invoices, so a sort is offered only once every row is here (a partial sort hides larger ones).
  const sortable = !invoicesQuery.hasMore
  const effective: InvoicesSearch = useMemo(() => ({ ...search, month: 'all', sort: sortable ? search.sort : undefined }), [search, sortable])
  const signals = useMemo(() => invoiceSignals(allInvoices, onceFees), [allInvoices, onceFees])
  // While a new search loads the rows are the last answer's, so the new words don't narrow them yet.
  const settling = !!invoicesQuery.isSettling
  const view = useMemo(
    () => buildInvoicesView({ invoices: allInvoices, months: [], search: settling ? { ...effective, q: undefined } : effective, view: 'due', calendar, schoolToday, signals }),
    [allInvoices, effective, settling, calendar, schoolToday, signals],
  )
  const more = invoicesQuery.hasMore
  // Narrowed past what the server filters (a term, a To do flag): only the loaded rows are looked at.
  const narrowedHere = !!search.term || search.flag === 'same_fee' || search.flag === 'test'
  // The chip counts from the totals (cancelled is never listed); none without whole totals.
  const statusCount = (s: InvoiceStatus) => counted?.byStatus.find((r) => r.status === s)?.count ?? 0
  const chipCount: Record<StatusChip | 'all', number> | null = counted
    ? {
        all: counted.count - statusCount('cancelled'),
        draft: statusCount('draft'),
        open: counted.open.count,
        paid: statusCount('paid'),
        written_off: statusCount('written_off'),
      }
    : null
  const lateCount = counted ? counted.late.count : null
  const elsewhere: Invoice[] = useMemo(
    () => (lookElsewhere ? (serverQuery.items as Invoice[]).filter((i) => isListed(i) && i.academicYear !== year?.name) : []),
    [lookElsewhere, serverQuery.items, year?.name],
  )
  const rows = view.rows.length > 0 ? view.rows : elsewhere

  const gradeName = new Map(gradeChoices.filter((g) => g.value).map((g) => [g.value, g.label]))
  const gradeLabel = (code: string | undefined) => (code ? (gradeName.get(code) ?? code) : '')
  const gradeOptions = gradeChoices.map((g) => ({ value: g.value, label: g.value ? g.label : k('toolbar.all') }))
  const termOptions = [{ value: '', label: k('toolbar.all') }, ...termsOf(termsQuery.data ?? [], looksLikeTest).map((term) => ({ value: term.name, label: term.name }))]

  const showing = view.searching
    ? k('showing.search', { year: yearLabel })
    : search.flag
      ? k(`showing.flag.${search.flag}`)
      : range
        ? k(by === 'due' ? 'showing.due' : 'showing.issued', { month: pickedName ?? search.month })
        : k('showing.year', { year: yearLabel })
  const filtered = !!(search.q || search.grade || search.term || search.chip || search.late || search.flag || search.status)
  // With pages still to read, nothing is known to be missing yet.
  const emptyText = invoicesQuery.hasMore ? k('empty.soFar') : filtered ? k('empty.filters') : k('empty.month', { month: (range && pickedName) || yearLabel })
  const loadMore = (
    <Button variant="secondary" size="sm" disabled={invoicesQuery.isFetchingNextPage} onClick={() => invoicesQuery.loadMore()}>
      {k('phone.loadMore', { count: PAGE })}
    </Button>
  )
  const footer =
    allInvoices.length === 0 || settling ? null : more ? (
      <span className="flex flex-wrap items-center justify-between gap-3">
        <span>{narrowedHere ? k('phone.filteredLoaded', { loaded: allInvoices.length }) : k('footer.loaded', { count: allInvoices.length })}</span>
        {loadMore}
      </span>
    ) : (
      <span>{k('footer.all', { count: allInvoices.length })}</span>
    )

  const showsDrafts = !search.agreementChainId && (search.flag === 'drafts' || search.chip === 'draft' || search.status === 'draft')

  const openPage = (inv: Invoice) => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: inv.id } })
  const openQuickLook = (inv: Invoice) => set({ sel: inv.id })
  const quick = search.sel ? (allInvoices.find((i) => i.id === search.sel) ?? elsewhere.find((i) => i.id === search.sel)) : undefined
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)
  // One declaration of the list (S8-04): the table's columns here, the card slots on a phone.
  const spec = invoicesListSpec({ t, money, calendar, lang, schoolToday, gradeLabel, signals, onOpen: openQuickLook, phoneLine: () => null, phoneBalance: () => null, empty: emptyText })
  const actions = useInvoiceActions(schoolId, money)
  const accountLink = (inv: Pick<Invoice, 'studentId' | 'studentName'>) =>
    void navigate({ to: '/accounts/$studentId', params: { studentId: inv.studentId }, state: carryName(inv.studentName) })

  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const pickedRows = [...allInvoices, ...elsewhere].filter((i) => picked.has(i.id))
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
  const pickedOwed = pickedRows.reduce((n, i) => n + (i.status === 'draft' ? 0 : i.amountDue), 0)
  const oneStudent = pickedRows.length > 0 && new Set(pickedRows.map((i) => i.studentId)).size === 1 ? pickedRows[0] : undefined
  const exportRows = (rows: Invoice[]) => {
    const head = ['Invoice', 'Student', 'Period', 'Status', 'Billed', 'Paid', 'Still owed', 'Due']
    const cells = rows.map((i) => [i.invoiceNumber, i.studentName, i.billingPeriod ?? '', i.status, i.grandTotal, i.amountPaid, i.amountDue, i.dueDate])
    const csv = [head, ...cells].map((r) => r.map(csvCell).join(',')).join('\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `invoices-${schoolToday}.csv`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 100)
  }
  const selectionActions: SelectionAction[] = [
    ...(oneStudent ? [{ id: 'account', label: k('selection.viewAccount', { name: oneStudent.studentName.split(' ')[0] }), applicableIds: [...picked], onAction: () => accountLink(oneStudent) }] : []),
    {
      id: 'issue',
      label: t('invoices.issue'),
      applicableIds: pickedRows.filter((i) => i.status === 'draft').map((i) => i.id),
      disabledReason: k('selection.noDrafts'),
      onAction: (ids: string[]) => actions.issueMany(ids, clearPicked),
    },
    { id: 'pdf', label: t('pdf.many', { count: pickedRows.length }), applicableIds: [...picked], onAction: () => actions.exportPdfs(pickedRows, clearPicked) },
    { id: 'export', label: k('selection.exportRows'), applicableIds: [...picked], onAction: () => exportRows(pickedRows) },
  ]

  /* Offline, a first read waits with no data and no error: that is not an empty school. */
  if (yearsQuery.isError || (yearsQuery.fetchStatus === 'paused' && !yearsQuery.data)) {
    return (
      <div className="p-6">
        <PageHero variant="page" title={t('invoices.title')} />
        <YearUnavailable error={yearsQuery.error} onRetry={() => void yearsQuery.refetch()} />
      </div>
    )
  }

  if (!yearsQuery.isLoading && years.length === 0) {
    return (
      <div className="p-6">
        <PageHero variant="page" title={t('invoices.title')} />
        <InlineAlert variant="info">{k('noYear')}</InlineAlert>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <PageHero
        variant="page"
        title={t('invoices.title')}
        description={k('period.today', { date: dayLabel(schoolToday, calendar, lang) })}
        menu={
          <InvoicesActions
            onExport={() =>
              exportCsv.mutate(schoolId, {
                onError: () => toast.error(k('error.exportFailed')),
              })
            }
            exporting={exportCsv.isPending}
            onTakePayment={can('take-payment') ? () => void navigate({ to: '/payments/record' }) : undefined}
            onBill={can('bill-students') ? () => void navigate({ to: '/invoices/generate' }) : undefined}
            more={[
              { label: k('actions.creditNotes'), icon: <ReceiptText className="h-4 w-4" aria-hidden="true" />, onClick: () => void navigate({ to: '/credit-notes' }) },
              { label: k('actions.billedTwice'), icon: <Copy className="h-4 w-4" aria-hidden="true" />, onClick: () => void navigate({ to: '/invoices/repeats', search: { year: year?.yearId } }) },
            ]}
          />
        }
      />
      {actions.dialogs}

      {search.agreementChainId && (
        <InlineAlert variant="info">
          <span className="flex flex-wrap items-center gap-3">
            {k('agreement.only', { title: search.agreementTitle ?? search.agreementChainId })}
            <button type="button" className="font-semibold underline" onClick={() => set({ agreementChainId: undefined, agreementTitle: undefined })}>
              {k('agreement.clear')}
            </button>
          </span>
        </InlineAlert>
      )}

      {invoicesQuery.error && (!search.agreementChainId || invoicesQuery.items.length === 0) ? (
        <div role="alert" className="rounded-2xl border border-[rgb(var(--state-danger-border))] bg-[rgb(var(--state-danger-bg)/0.14)] px-5 py-4 text-sm">
          <p className="font-semibold text-[rgb(var(--text-primary))]">{k('error.title')}</p>
          <p className="mt-1 text-[rgb(var(--text-secondary))]">{k('error.body')}</p>
          <button type="button" className="mt-3 font-semibold text-[rgb(var(--tint-ink))] hover:underline" onClick={() => void invoicesQuery.refetch()}>
            {k('error.retry')}
          </button>
        </div>
      ) : (
        <>
          <InvoicesBand
            owed={owed}
            drafts={yearSummary.data?.draftTotals?.count ?? null}
            months={months}
            years={yearOptions(years)}
            yearId={year?.yearId ?? ''}
            yearName={yearLabel}
            onYear={(yearId) => set({ year: yearId, month: undefined, sel: undefined })}
            by={by}
            onBy={(next) => set({ by: next === 'due' ? undefined : next, month: undefined })}
            currentMonthKey={currentMonthKey}
            onMonth={(key) => set({ month: key ?? undefined })}
            short={short}
            search={search}
            onLate={() => set({ late: true, month: undefined, chip: undefined, status: undefined, flag: undefined, sel: undefined })}
            onFlag={(flag) => set({ flag, month: undefined, late: undefined, chip: undefined, status: undefined, sel: undefined })}
            money={money}
            loading={!ready || yearSummary.isLoading}
            onMonthReport={() => backendPending(k('pending.monthReport'), ['GET /finance/schools/:s/reports/monthly · month report'], { everyClick: true })}
          />
          {invoicesQuery.isLoading && !search.agreementChainId ? (
            <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">
              {k('loading')}
            </p>
          ) : (
            <>
              {/* The toolbar, the chips and the key read as one block, 12 px apart, as before. */}
              <div className="flex flex-col gap-3">
                <ListToolbar
                  layout="desktop"
                  listName={t('invoices.title')}
                  placeholder={k('toolbar.search')}
                  search={effective.q ?? ''}
                  onSearch={(q) => set({ q: q || undefined, sel: undefined, chip: undefined, status: undefined })}
                  minChars={1}
                  chips={[]}
                  onRemoveChip={() => undefined}
                  controls={
                    <>
                      <PillSelect label={k('toolbar.grade')} value={effective.grade ?? ''} options={gradeOptions} active={!!effective.grade} onChange={(v) => set({ grade: v || undefined })} />
                      {termOptions.length > 1 && <PillSelect label={k('toolbar.term')} value={effective.term ?? ''} options={termOptions} active={!!effective.term} onChange={(v) => set({ term: v || undefined })} />}
                    </>
                  }
                  end={
                    <>
                      {sortable && (
                        <PillSelect
                          label={k('toolbar.sort')}
                          value={effective.sort ?? 'late'}
                          options={[
                            { value: 'late', label: k('toolbar.sortLate') },
                            { value: 'due', label: k('toolbar.sortDue') },
                            { value: 'owed', label: k('toolbar.sortOwed') },
                            { value: 'number', label: k('toolbar.sortNumber') },
                          ]}
                          onChange={(v) => set({ sort: v === 'late' ? undefined : (v as InvoicesSearch['sort']) })}
                        />
                      )}
                      <Tabs
                        variant="segmented"
                        aria-label={k('toolbar.group')}
                        value={effective.group ?? 'invoices'}
                        onChange={(v) => set({ group: v === 'student' ? 'student' : undefined })}
                        tabs={[
                          { id: 'invoices', label: k('toolbar.invoices') },
                          { id: 'student', label: k('toolbar.byStudent') },
                        ]}
                      />
                    </>
                  }
                />
                {/* The status chips and the Late toggle, counted by the server's totals; the showing line at the end. */}
                <div className="flex flex-wrap items-center gap-2">
                  <div role="group" aria-label={k('chips.label')} className="flex flex-wrap items-center gap-2">
                    {STATUS_CHIPS.map((id) => {
                      const on = (effective.chip ?? 'all') === id && !effective.status
                      return (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={on}
                          className={cn(CHIP, on ? CHIP_SELECTED : CHIP_OFF)}
                          onClick={() => set({ chip: id === 'all' ? undefined : id, status: undefined, sel: undefined })}
                        >
                          {k(`chips.${id}`)}
                          {chipCount && <b className="font-semibold tabular-nums">{chipCount[id]}</b>}
                        </button>
                      )
                    })}
                  </div>
                  <span aria-hidden="true" className="mx-1 h-5 w-px bg-[rgb(var(--border-secondary))]" />
                  <button
                    type="button"
                    aria-pressed={!!effective.late}
                    className={cn(
                      CHIP,
                      effective.late
                        ? 'border-transparent bg-[rgb(var(--state-warning-bg))] font-semibold text-[rgb(var(--state-warning-fg))]'
                        : 'border-[rgb(var(--state-warning-mark)/0.6)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--state-warning-fg))]',
                    )}
                    onClick={() => set({ late: effective.late ? undefined : true, sel: undefined })}
                  >
                    <i aria-hidden="true" className="block h-2 w-2 rounded-full bg-[rgb(var(--state-warning-mark))]" />
                    {k('chips.late')}
                    {lateCount !== null && <b className="font-semibold tabular-nums">{lateCount}</b>}
                  </button>
                  <span className="flex-1" />
                  <span className="text-xs text-[rgb(var(--text-tertiary))]">{showing}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-tertiary))]">
                  <span className="inline-flex items-center gap-2">
                    <b className="font-semibold">{k('key.paid')}</b>
                    <span aria-hidden="true" className="flex h-1.5 w-24 overflow-hidden rounded-full bg-[rgb(var(--state-warning-bg))]">
                      <span className="block h-full w-3/5 bg-[rgb(var(--tint))]" />
                    </span>
                    {k('key.paidText')}
                  </span>
                  <span className="inline-flex items-center gap-2">
                    <b className="font-semibold">{k('key.late')}</b>
                    <b className={cn('font-semibold', lateText(12))}>{k('table.daysLate', { count: 12 })}</b>
                    {k('key.lateText')}
                  </span>
                  {calendar === 'bs' && <span className="ml-auto">{k('key.datesBs')}</span>}
                </div>
              </div>
              {showsDrafts && year && (
                <DraftsTray schoolId={schoolId} yearName={year.name} yearLabel={yearLabel} invoices={status === 'draft' && !more && !search.grade && !searching && !range ? allInvoices : null} schoolToday={schoolToday} timeZone={settings.timezone} money={money} />
              )}
              {!search.agreementChainId && search.flag === 'same_fee' && <RepeatsTray count={signals.extraCopies.size} yearId={year?.yearId} />}
              <ReadFailed reads={[structuresRead]} title={t('loadFailed.repeats')} />
              {lookElsewhere && serverQuery.error && serverQuery.items.length === 0 && (
                <ErrorState size="inline" title={t('loadFailed.otherYears')} onRetry={() => void serverQuery.refetch()} />
              )}
              {lookElsewhere && (
                <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">
                  {serverQuery.isLoading
                    ? k('elsewhere.looking', { year: yearLabel })
                    : elsewhere.length > 0
                      ? k('elsewhere.found', { year: yearLabel, count: elsewhere.length })
                      : null}
                </p>
              )}
              <div ref={listTop} className={cn('scroll-mt-4', quick && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_400px]')}>
              <InvoicesList
                rows={rows}
                fields={invoiceColumns(spec, !!quick)}
                sorted={sortable ? INVOICE_SORT_COLUMN[search.sort ?? 'late'] : undefined}
                loaded={more ? allInvoices.length : undefined}
                footer={footer}
                grouped={effective.group === 'student'}
                gradeLabel={gradeLabel}
                money={money}
                selected={picked}
                onToggle={toggle}
                onToggleAll={toggleAll}
                selectedId={search.sel}
                emptyText={emptyText}
                onClear={filtered ? () => set({ q: undefined, grade: undefined, term: undefined, chip: undefined, late: undefined, flag: undefined, status: undefined }) : undefined}
              />
              {rows.length === 0 && more && <div className="flex justify-center">{loadMore}</div>}
              {quick && (
                <div className="xl:sticky xl:top-4">
                  <InvoiceQuickLook
                    key={quick.id}
                    invoice={quick}
                    schoolId={schoolId}
                    calendar={calendar}
                    lang={lang}
                    schoolToday={schoolToday}
                    money={money}
                    gradeLabel={gradeLabel}
                    grade={gradeOf(quick)}
                    sameFeeCount={signals.repeats.get(quick.id)?.length ?? 0}
                    onClose={() => set({ sel: undefined })}
                    returnFocus={() => focusRow(quick.id)}
                    onTakePayment={!can('take-payment') ? undefined : () =>
                      void navigate({ to: '/payments/record', search: { studentId: quick.studentId, invoiceId: quick.id }, state: carryName(quick.studentName) })
                    }
                    onViewAccount={() => accountLink(quick)}
                    onOpen={() => openPage(quick)}
                    onIssue={() => actions.issue(quick)}
                    issuing={actions.issuing}
                    onCancel={() => actions.cancel(quick)}
                  />
                </div>
              )}
              </div>
              {picked.size > 0 && (
                <div className="sticky bottom-4 z-10 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-elevated))] p-1 shadow-lg">
                  <SelectionContextBar
                    selectedCount={picked.size}
                    totalCount={rows.length}
                    onClear={clearPicked}
                    onSelectAll={() => toggleAll(rows.map((r) => r.id), true)}
                    actions={selectionActions}
                    aria-label={k('selection.region')}
                    labels={{
                      selected: (count) => k('selection.summary', { count, owed: money(pickedOwed) }),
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
    </div>
  )
}
