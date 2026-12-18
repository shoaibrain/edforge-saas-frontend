/**
 * Invoices (F-4a): which of this term's bills still need something from the
 * school, seen by the person who acts on them, on the shared table (R-48)
 * with a sheet per viewer (DT-6, invoices-sheet.tsx). The accountant opens on
 * Late, a principal, vice principal or admin on 60+ days late.
 *
 * The figures are one sentence whose parts pick presets. The list is the
 * server's, 50 bills at a time, filtered by the list API (year, preset as a
 * status and a due-date bound, class, month by due date, search); the preset
 * counts are the server's invoice totals for the same filters. A row opens
 * the bill's quick look; Take opens the counter with that bill ticked.
 * Before the term's first bill the page shows the term ready to bill.
 * Route: /finance/invoices.
 */
import { carryName } from '@edforge/config/carried-name'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Copy, Download, Printer, ReceiptText, Send } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { usePermission, useIsSchoolAccountant } from '@edforge/abac'
import {
  Button,
  DataTable,
  InlineAlert,
  MobilePageFrame,
  OfflineBanner,
  PageHeader,
  PageShell,
  SERVER_SEARCH_DEBOUNCE_MS,
  TableBeside,
  listQueryKey,
  useIsPhone,
  useListSelection,
  useTableUrlState,
  type ListSearch,
  type SheetBulkAction,
} from '@edforge/ui'
import {
  useAcademicYears,
  useExportInvoicesCsv,
  useGradingPeriods,
  useInvoiceTotals,
  useInvoicesInfinite,
  useStudentAccountsInfinite,
  type InvoiceTotalsParams,
} from '@edforge/finance-services'
import type { StudentAccount, Invoice, InvoiceFilterDto } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../../hooks/useSchoolGradeOptions'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { YearUnavailable } from '../../../components/shared/YearUnavailable'
import { calendarKind, dayLabel, looksLikeTest, monthKey, monthName, termsOf, yearMonths, type InvoicesSearch } from '../../../lib/finance'
import { monthRange, gradeOf, wholeTotals } from '../../../components/billing/invoices-month/invoice-view'
import { useInvoiceActions } from '../../../components/billing/invoices-month/useInvoiceActions'
import { DraftsTray } from '../../../components/billing/invoices-month/DraftsTray'
import { LATE_60, OPENING_PRESET, invoicesSheet, presetCounts, presetFilter, remindTargets, sixtyDaysBefore, type InvoicesPersona, type RemindTarget } from '../../../components/billing/invoices-sheet/invoices-sheet'
import { InvoiceLook } from '../../../components/billing/invoices-sheet/InvoiceLook'
import { ReadyToBill } from '../../../components/billing/invoices-sheet/ReadyToBill'
import { RemindQueue } from '../../../components/billing/invoices-sheet/RemindQueue'

const PAGE = 50

/** `text` with `{{amount}}` drawn bold: the facts line's figures. */
function bold(text: string, mark: string, value: ReactNode): ReactNode {
  const [before, after] = text.split(mark)
  return after === undefined ? (
    text
  ) : (
    <>
      {before}
      <b className="font-semibold text-text-primary">{value}</b>
      {after}
    </>
  )
}

export default function InvoicesPage() {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`invoicesSheet.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const phone = useIsPhone()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as InvoicesSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => (settingsReady ? formatWhole(n) : '—')
  const numbers = useMemo(() => new Intl.NumberFormat(lang === 'ne' ? 'ne-NP' : 'en-IN'), [lang])
  const num = (n: number) => numbers.format(n)
  const day = (iso: string) => dayLabel(iso.slice(0, 10), calendar, lang)

  const persona: InvoicesPersona = useIsSchoolAccountant(schoolId) ? 'accountant' : 'leader'
  const canCreate = usePermission('create', 'billing', schoolId)
  const canReverse = usePermission('delete', 'billing', schoolId)

  const go = (next: ListSearch | Partial<InvoicesSearch>) =>
    void navigate({ to: '/invoices', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true })

  // The persona's opening preset, once, when the address names none (All is chosen by clearing it later).
  const seeded = useRef(false)
  useEffect(() => {
    if (seeded.current) return
    seeded.current = true
    if (!search.status && !search.filters) go({ status: OPENING_PRESET[persona] })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label: labelOf } = useYearLabel()
  const yearLabel = labelOf(year)
  const terms = termsOf(useGradingPeriods(schoolId, year?.yearId).data ?? [], looksLikeTest)
  const term = terms.find((p) => p.startDate <= today && today <= p.endDate)
  const scope = term?.name ?? yearLabel

  const { options: gradeOptions } = useSchoolGradeOptions(schoolId || null)
  const gradeName = new Map(gradeOptions.filter((g) => g.value).map((g) => [g.value, g.label]))
  const gradeLabel = (code: string | undefined) => (code ? (gradeName.get(code) ?? code) : '')
  const months = useMemo(() => (year?.startDate ? yearMonths(year.startDate, calendar) : []), [year?.startDate, calendar])

  const accountsQuery = useStudentAccountsInfinite(schoolId, { sort: 'daysLate', include: 'payerContact' })
  const accounts = useMemo(() => new Map((accountsQuery.items as StudentAccount[]).map((a) => [a.studentId, a])), [accountsQuery.items])

  const [reminding, setReminding] = useState<RemindTarget[] | null>(null)
  const actions = useInvoiceActions(schoolId, money)
  const take = (inv: Invoice) => void navigate({ to: '/payments/record', search: { studentId: inv.studentId, invoiceId: inv.id }, state: carryName(inv.studentName) })

  const bulk: SheetBulkAction<Invoice>[] = [
    {
      id: 'print',
      label: () => k('bulk.print'),
      icon: <Printer className="h-4 w-4" aria-hidden="true" />,
      run: (rows) => actions.exportPdfs([...rows], () => selection.clear()),
    },
    {
      id: 'remind',
      label: (count) => k('bulk.remind', { count, n: num(count) }),
      icon: <Send className="h-4 w-4" aria-hidden="true" />,
      primary: true,
      disabledReason: (rows) => (remindTargets(rows, accounts).length > 0 ? undefined : k('bulk.noneToRemind')),
      run: (rows) => setReminding(remindTargets(rows, accounts)),
    },
  ]

  const sheet = invoicesSheet({
    t,
    persona,
    canCreate,
    today,
    money,
    num,
    gradeLabel,
    gradeChoices: gradeOptions.filter((g) => g.value).map((g) => ({ value: g.value, label: g.label })),
    monthChoices: months.map((m) => ({ value: monthKey(m), label: monthName(m, calendar, lang) })),
    accounts,
    day,
    bulk,
    onTake: take,
  })
  const url = useTableUrlState(search as Record<string, unknown>, go, sheet, { defaultSort: { key: 'late', dir: 'desc' } })
  const preset = url.preset
  const grade = url.filter('grade')
  const month = url.filter('month')
  const query = url.query.q?.trim() ?? ''
  const searching = query.length >= 2

  const base: InvoiceTotalsParams = search.agreementChainId
    ? { agreementChainId: search.agreementChainId }
    : { academicYear: year?.name, ...(grade && { gradeLevel: grade }), ...(searching && { search: query }) }
  const range = monthRange(month, calendar)
  const dueBounds = range ? { dueFrom: range.from, dueTo: range.to } : {}
  const listEnabled = !!search.agreementChainId || !!year?.name
  const totals = wholeTotals(useInvoiceTotals(schoolId, { ...base, ...dueBounds }, { enabled: listEnabled }).data)
  const sixty = sixtyDaysBefore(today)
  const late60Totals = useInvoiceTotals(
    schoolId,
    { ...base, ...dueBounds, status: ['overdue'], dueTo: range && range.to < sixty ? range.to : sixty },
    { enabled: listEnabled && persona === 'leader' },
  ).data
  const termTotals = wholeTotals(
    useInvoiceTotals(schoolId, { academicYear: year?.name, ...(term && { issuedFrom: term.startDate, issuedTo: term.endDate }) }, { enabled: !!year?.name && !search.agreementChainId }).data,
  )
  const counts = presetCounts(totals, persona === 'leader' && late60Totals && late60Totals.truncated === false ? late60Totals.count : null)

  const fromPreset = presetFilter(preset, today)
  const filters: InvoiceFilterDto = {
    ...base,
    ...dueBounds,
    ...fromPreset,
    ...(fromPreset.dueTo && { dueTo: dueBounds.dueTo && dueBounds.dueTo < fromPreset.dueTo ? dueBounds.dueTo : fromPreset.dueTo }),
  }
  const list = useInvoicesInfinite(schoolId, filters, { limit: PAGE, enabled: listEnabled })
  const rows = list.items as Invoice[]
  const selection = useListSelection({ pageIds: rows.map((r) => r.id), total: rows.length, resetKey: JSON.stringify(listQueryKey(url.query)) })

  const open = url.query.sel ? rows.find((r) => r.id === url.query.sel) : undefined
  const focusRow = (id: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)?.focus())
  const close = () => {
    const id = url.query.sel
    url.select(undefined)
    if (id) focusRow(id)
  }

  const exportCsv = useExportInvoicesCsv()
  const doExport = () => exportCsv.mutate(schoolId, { onError: () => toast.error(t('invoicesMonth.error.exportFailed')) })

  // Before the term's first bill: the whole year has none and nothing narrows the list.
  const unbilled = !search.agreementChainId && !!termTotals && termTotals.count === 0 && !!totals && totals.count === 0 && !url.query.q && !grade && !month
  const termCount = termTotals ? termTotals.count - (termTotals.byStatus.find((r) => r.status === 'cancelled')?.count ?? 0) : null
  const sub = unbilled ? k('subNone', { scope }) : termCount === null ? scope : k('sub', { scope, count: termCount, n: num(termCount) })
  const quickOpen = !!open && !phone
  const busy = quickOpen || selection.count > 0
  const billAction = canCreate && !unbilled && !busy

  const lateFigure = persona === 'leader' ? counts?.[LATE_60] : counts?.overdue
  const facts =
    !phone && !unbilled && termTotals && totals ? (
      <p className="m-0 text-sm leading-5 text-text-secondary" data-clarity-mask="true">
        {bold(k(term ? 'facts.billedTerm' : 'facts.billedIn', { amount: '\u0000', scope }), '\u0000', money(termTotals.billed))}
        <span aria-hidden="true" className="mx-2 text-text-tertiary">·</span>
        <button type="button" className="font-medium text-tint-ink hover:underline" onClick={() => url.setPreset(sheet.presets!.choices[1]!.value)}>
          {k('facts.left', { amount: money(totals.open.owed) })}
        </button>
        {lateFigure !== undefined && (
          <>
            <span aria-hidden="true" className="mx-2 text-text-tertiary">·</span>
            <button type="button" className="font-medium text-tint-ink hover:underline" onClick={() => url.setPreset(sheet.presets!.choices[0]!.value)}>
              {k(persona === 'leader' ? 'facts.late60' : 'facts.late', { count: lateFigure, n: num(lateFigure) })}
            </button>
          </>
        )}
      </p>
    ) : null

  const shownTotal = counts ? counts[preset ?? ''] : undefined
  const state = list.isLoading || !settingsReady || yearsQuery.isLoading ? 'loading' : rows.length > 0 ? null : list.error ? 'error' : url.narrowed && preset !== OPENING_PRESET[persona] ? 'filtered' : 'empty'
  const foot =
    rows.length === 0
      ? undefined
      : list.hasMore
        ? k('foot.more', { shown: num(rows.length), total: shownTotal !== undefined ? num(shownTotal) : '…' })
        : k('foot.all', { count: rows.length, n: num(rows.length) })

  const bill = () => void navigate({ to: '/invoices/generate', search: { mode: 'batch' } })
  const header = (
    <>
      {!phone && (
        <Button variant="ghost" onClick={doExport} disabled={exportCsv.isPending || unbilled}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {k('export')}
        </Button>
      )}
      {billAction && (
        <Button onClick={bill}>
          <ReceiptText className="h-4 w-4" aria-hidden="true" />
          {k('bill')}
        </Button>
      )}
    </>
  )

  let body: ReactNode
  if (yearsQuery.isError) body = <YearUnavailable error={yearsQuery.error} onRetry={() => void yearsQuery.refetch()} />
  else if (!yearsQuery.isLoading && years.length === 0) body = <InlineAlert variant="info">{t('invoicesMonth.noYear')}</InlineAlert>
  else if (unbilled)
    body = (
      <ReadyToBill
        schoolId={schoolId}
        scope={scope}
        yearName={year?.name}
        grades={gradeOptions.filter((g) => g.value).map((g) => g.value)}
        gradeLabel={gradeLabel}
        canCreate={canCreate}
        money={money}
        num={num}
        onBill={bill}
      />
    )
  else
    body = (
      <>
        {search.agreementChainId && (
          <InlineAlert variant="info">
            <span className="flex flex-wrap items-center gap-3">
              {t('invoicesMonth.agreement.only', { title: search.agreementTitle ?? search.agreementChainId })}
              <button type="button" className="font-semibold underline" onClick={() => go({ agreementChainId: undefined, agreementTitle: undefined })}>
                {t('invoicesMonth.agreement.clear')}
              </button>
            </span>
          </InlineAlert>
        )}
        {facts}
        {preset === 'draft' && year && <DraftsTray schoolId={schoolId} yearName={year.name} yearLabel={yearLabel} invoices={null} schoolToday={today} timeZone={settings.timezone} money={money} />}
        <TableBeside
          kind="quick"
          side={
            open && !phone ? (
              <InvoiceLook
                key={open.id}
                invoice={open}
                schoolId={schoolId}
                persona={persona}
                canCreate={canCreate}
                canReverse={canReverse}
                today={today}
                money={money}
                day={day}
                className={gradeLabel(gradeOf(open))}
                account={accounts.get(open.studentId)}
                onClose={close}
                onTake={() => take(open)}
                onRemind={(account) => setReminding(remindTargets([open], account ? new Map([[open.studentId, account]]) : accounts))}
                onVoid={() => actions.cancel(open)}
                onOpen={() => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: open.id } })}
              />
            ) : undefined
          }
        >
          <DataTable
            sheet={sheet}
            rows={rows}
            url={url}
            counts={counts}
            total={shownTotal}
            matching={shownTotal}
            selection={selection}
            openId={url.query.sel}
            onOpen={(row) => {
              if (!row) return close()
              if (phone) return void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: row.id } })
              url.toggle(row.id)
            }}
            beside={quickOpen}
            more={[
              ...(phone ? [{ label: k('export'), icon: <Download className="h-4 w-4" aria-hidden="true" />, onSelect: doExport }] : []),
              { label: k('creditNotes'), icon: <ReceiptText className="h-4 w-4" aria-hidden="true" />, onSelect: () => void navigate({ to: '/credit-notes' }) },
              { label: k('billedTwice'), icon: <Copy className="h-4 w-4" aria-hidden="true" />, onSelect: () => void navigate({ to: '/invoices/repeats', search: { year: year?.yearId } }) },
            ]}
            state={state}
            onRetry={() => void list.refetch()}
            bulkNote={(picked) => (
              <span className="whitespace-nowrap text-sm text-text-secondary">{k('bulk.left', { amount: money(picked.reduce((n, r) => n + (r.status === 'draft' ? 0 : r.amountDue), 0)) })}</span>
            )}
            foot={foot}
            onEndReached={list.hasMore && !list.error ? () => list.loadMore() : undefined}
            loadingMoreLabel={list.isFetchingNextPage ? k('foot.loading') : undefined}
            searchDebounceMs={SERVER_SEARCH_DEBOUNCE_MS}
          />
        </TableBeside>
        {list.error && rows.length > 0 && (
          <div role="alert" className="rounded-2xl bg-state-danger-bg px-5 py-4 text-sm">
            <p className="m-0 font-semibold text-text-primary">{k('error.moreTitle', { count: rows.length, n: num(rows.length) })}</p>
            <p className="m-0 mt-1 text-text-secondary">{k('error.moreBody')}</p>
            <Button variant="ghost" size="sm" className="mt-2 text-tint-ink hover:text-tint-ink" onClick={() => list.loadMore()}>
              {k('error.retry')}
            </Button>
          </div>
        )}
      </>
    )

  const overlays = (
    <>
      {actions.dialogs}
      {reminding && <RemindQueue schoolId={schoolId} targets={reminding} money={money} day={day} onDone={() => setReminding(null)} />}
    </>
  )

  if (phone)
    return (
      <>
        <OfflineBanner message={k('offline')} />
        <MobilePageFrame
          chrome="root"
          title={t('invoices.title')}
          barActions={billAction ? [{ label: k('bill'), kind: 'filled', icon: ReceiptText, onPress: bill }] : undefined}
        >
          <p className="m-0 text-phone-footnote leading-4.5 text-text-secondary">{sub}</p>
          {body}
        </MobilePageFrame>
        {overlays}
      </>
    )

  return (
    <PageShell as="div" variant="dataTable" className="flex flex-col gap-4">
      <PageHeader title={t('invoices.title')} description={sub} actions={header} />
      <OfflineBanner message={k('offline')} className="rounded-xl" />
      {body}
      {overlays}
    </PageShell>
  )
}
