/**
 * Accounts by bill (design 2.0, finance-billing-invoices), at
 * /finance/accounts?view=bills. The server pages the year's invoices; a preset,
 * grade and month go to the server, and the counts are its invoice totals,
 * left out when they are missing or partial. A row opens its quick look
 * (`?sel=`). Drafts carry their tray; `?agreement=` lists what one agreement
 * priced. A term and a To do check the server cannot filter narrow the loaded
 * bills and say so.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Download, Receipt } from 'lucide-react'
import { carryName } from '@edforge/config/carried-name'
import { useDockPlace } from '@edforge/config/dock-place'
import { useTranslation } from '@edforge/i18n'
import { Button, DataTable, ErrorState, InlineAlert, MobilePageFrame, PageActions, PageHero, TableBeside, buttonVariants, useIsPhone, useListSelection, useTableUrlState, useTableView, type ListSearch, type ListStateKind } from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { usePersonas } from '@edforge/abac'
import { useAcademicYears, useExportInvoicesCsv, useFeeStructures, useGradingPeriods, useInvoiceTotals, useInvoicesInfinite, type InvoiceTotalsParams } from '@edforge/finance-services'
import type { Invoice, InvoiceFilterDto, InvoiceStatus } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { addIsoDays } from '@edforge/date-utils'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../../hooks/useSchoolGradeOptions'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { calendarKind, looksLikeTest, monthName, termsOf, yearMonths, type BillsSearch } from '../../../lib/finance'
import { isFinancePersona } from '../../../lib/money/rights'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { bandMonths, gradeOf, invoiceSignals, monthRange, onceFeeIds, wholeTotals } from '../../../components/billing/invoices-month/invoice-view'
import { InvoiceQuickLook } from '../../../components/billing/invoices-month/InvoiceQuickLook'
import { YearUnavailable } from '../../../components/shared/YearUnavailable'
import { DraftsTray } from '../../../components/billing/invoices-month/DraftsTray'
import { RepeatsTray } from '../../../components/billing/invoices-month/RepeatsTray'
import { toast } from 'sonner'
import { useInvoiceActions } from '../../../components/billing/invoices-month/useInvoiceActions'
import { billsSheet } from '../../../components/billing/bills-list/bills-sheet'
import { ReadFailed } from '../../../components/shared/ReadFailed'

const PAGE = 50
const UNPAID: InvoiceStatus[] = ['issued', 'partially_paid']

export default function BillsView() {
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const { t } = useTranslation('payments')
  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-secondary))]">{t('studentAccount.selectSchool')}</div>
  return <Bills key={schoolId} schoolId={schoolId} />
}

function Bills({ schoolId }: { schoolId: string }) {
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`billsList.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const phone = useIsPhone()
  const navigate = useNavigate()
  const raw = useSearch({ strict: false }) as BillsSearch
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const money = (n: number) => (settingsReady ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')

  const personas = usePersonas(undefined, schoolId).filter(isFinancePersona)
  const accountant = personas.includes('accountant')
  const may = useCanMoney(schoolId)
  // An agreement's bills are all of them until a preset is picked.
  const agreement = raw.agreement
  const opensOn = agreement ? 'all' : accountant ? 'late' : 'old'
  const preset = raw.preset ?? opensOn

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === raw.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label: yearName } = useYearLabel()
  const query = raw.q?.trim() ?? ''
  const searching = query.length >= 2
  const enabled = !!agreement || !!year?.name
  const by = raw.by ?? 'due'

  const totalsParams: InvoiceTotalsParams = agreement
    ? { agreementChainId: agreement, monthBy: by }
    : { academicYear: year?.name, ...(raw.grade && { gradeLevel: raw.grade }), ...(searching && { search: query }), monthBy: by }
  const totalsQuery = useInvoiceTotals(schoolId, totalsParams, { enabled })
  const totals = wholeTotals(totalsQuery.data)
  const months = useMemo(() => bandMonths(totals, (kind) => (year?.startDate ? yearMonths(year.startDate, kind) : [])), [totals, year?.startDate])
  const monthCalendar = months?.calendar ?? calendar
  // A search looks across the year, whatever month is picked.
  const range = searching ? null : monthRange(raw.month, monthCalendar, totalsQuery.data?.byMonth)
  const monthBounds = !range ? {} : by === 'due' ? { dueFrom: range.from, dueTo: range.to } : { issuedFrom: range.from, issuedTo: range.to }
  const monthTotals = useInvoiceTotals(schoolId, { ...totalsParams, ...monthBounds }, { enabled: enabled && !!range })
  const counted = range ? wholeTotals(monthTotals.data) : totals

  const status: InvoiceStatus | InvoiceStatus[] | undefined =
    preset === 'late' || preset === 'old' ? 'overdue' : preset === 'due' ? UNPAID : preset === 'part' ? 'partially_paid' : preset === 'paid' ? 'paid' : preset === 'draft' ? 'draft' : preset === 'written' ? 'written_off' : preset === 'void' ? 'cancelled' : undefined
  // Sixty days late or more is a due date on or before this one; a picked month narrows it further.
  const sixty = addIsoDays(today, -60)
  const dueTo = by === 'due' && range && range.to < sixty ? range.to : sixty
  const bounds = preset === 'old' ? { ...monthBounds, dueTo } : monthBounds
  // The list API takes an agreement alone (with dates), so its presets narrow the loaded bills.
  const filters: InvoiceFilterDto = agreement
    ? { agreementChainId: agreement, ...monthBounds }
    : { academicYear: year?.name, ...(status && { status }), ...(raw.grade && { gradeLevel: raw.grade }), ...(searching && { search: query }), ...bounds }
  const list = useInvoicesInfinite(schoolId, filters, { limit: PAGE, enabled })
  const loaded = list.items as Invoice[]
  // A search that finds nothing this year looks in every year.
  const lookElsewhere = !agreement && searching && preset === 'all' && !raw.grade && !!year?.name && !list.isLoading && !list.isSettling && !list.error && !list.hasMore && loaded.length === 0
  const everyYear = useInvoicesInfinite(schoolId, { search: query }, { limit: PAGE, enabled: lookElsewhere })
  const found = lookElsewhere ? (everyYear.items as Invoice[]) : loaded
  // Cancelled bills are on the Voided list only.
  const listed = useMemo(() => (preset === 'void' ? found : found.filter((i) => i.status !== 'cancelled')), [found, preset])

  // Read only where something shows it: the same fee check and a quick look.
  const structuresRead = useFeeStructures(raw.flag === 'same_fee' || raw.sel ? schoolId : '')
  const structures = structuresRead.data
  const signals = useMemo(() => invoiceSignals(listed, onceFeeIds(structures, today)), [listed, structures, today])
  // The phone offers no term filter; an old link that names one still needs the list.
  const termsQuery = useGradingPeriods(schoolId, !phone || raw.term ? year?.yearId : undefined)
  const terms = termsOf(termsQuery.data ?? [], looksLikeTest).map((p) => ({ value: p.name, label: p.name }))
  const narrowedHere = !!raw.term || !!raw.flag
  const rows = useMemo(() => {
    const wanted = status === undefined ? null : ([] as InvoiceStatus[]).concat(status)
    return listed.filter((i) => {
      if (agreement && wanted && !wanted.includes(i.status)) return false
      if (agreement && preset === 'old' && i.dueDate > sixty) return false
      if (raw.term && !(i.billingPeriod ?? '').toLowerCase().includes(raw.term.toLowerCase())) return false
      if (raw.flag === 'same_fee' && !signals.extraCopies.has(i.id)) return false
      if (raw.flag === 'test' && !signals.test.has(i.id)) return false
      return true
    })
  }, [listed, agreement, status, preset, sixty, raw.term, raw.flag, signals])
  const { options: gradeChoices } = useSchoolGradeOptions(schoolId)
  const gradeName = new Map(gradeChoices.filter((g) => g.value).map((g) => [g.value, g.label]))
  const gradeLabel = (code: string | undefined) => (code ? (gradeName.get(code) ?? code) : '')

  const count = (s: InvoiceStatus) => counted?.byStatus.find((r) => r.status === s)?.count ?? 0
  // The totals don't know a term or a check, so no count is shown beside one.
  const counts: Record<string, number> = counted && !narrowedHere
    ? { '': counted.count - count('cancelled'), late: counted.late.count, due: counted.open.count - counted.late.count, part: count('partially_paid'), paid: count('paid'), draft: count('draft'), written: count('written_off'), void: count('cancelled') }
    : {}
  const exportCsv = useExportInvoicesCsv()
  const exportAll = () => exportCsv.mutate(schoolId, { onError: () => toast.error(t('invoicesMonth.error.exportFailed')) })

  const actions = useInvoiceActions(schoolId, money)
  const exportRows = (out: Invoice[]) => {
    const head = ['Invoice', 'Student', 'Period', 'Status', 'Billed', 'Paid', 'Still owed', 'Due']
    const cells = out.map((i) => [i.invoiceNumber, i.studentName, i.billingPeriod ?? '', i.status, i.grandTotal, i.amountPaid, i.amountDue, i.dueDate])
    const csv = [head, ...cells].map((r) => r.map(csvCell).join(',')).join('\n')
    const href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = href
    a.download = `invoices-${today}.csv`
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(href), 100)
  }
  const take = (i: Invoice) => void navigate({ to: '/payments/record', search: { studentId: i.studentId, invoiceId: i.id }, state: carryName(i.studentName) })

  const [picked, setPickedDone] = useState(0)
  const selection = useListSelection({ pageIds: rows.map((r) => r.id), allIds: rows.map((r) => r.id), enabled: true, resetKey: JSON.stringify([filters, raw.term, raw.flag, picked]) })
  const done = () => {
    selection.clear()
    setPickedDone((n) => n + 1)
  }

  const canBill = may('bill-students')
  const sheet = billsSheet({
    t,
    money,
    today,
    gradeLabel,
    gradeOf,
    accountant,
    grades: gradeChoices.filter((g) => g.value),
    months: (months?.months ?? []).map((m) => ({ value: m.key, label: `${monthName(m.month, monthCalendar, lang)} ${m.month.year}` })),
    terms,
    onTake: may('take-payment') ? take : undefined,
    onIssue: canBill ? (ids) => actions.issueMany(ids, done) : undefined,
    onPdf: (out) => actions.exportPdfs(out, done),
    onExport: exportRows,
  })

  const go = (next: ListSearch) =>
    void navigate({
      to: '/accounts',
      search: (prev: Record<string, unknown>) => {
        const out: Record<string, unknown> = { ...prev, ...next, view: 'bills' }
        // The opening preset is the address with no preset; All is said.
        if ('preset' in next) out.preset = next.preset === opensOn ? undefined : (next.preset ?? 'all')
        return out
      },
      replace: true,
    })
  const url = useTableUrlState({ q: raw.q, sel: raw.sel, preset: preset === 'all' ? undefined : preset, grade: raw.grade, month: raw.month, term: raw.term, flag: raw.flag }, go, sheet)
  const [tableView, keepView] = useTableView('finance.bills', undefined)

  const open = raw.sel ? rows.find((r) => r.id === raw.sel) : undefined
  const close = () => url.select(undefined)
  const openPage = (i: Invoice) => void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: i.id } })
  const billStudents = () => void navigate({ to: '/invoices/generate' })
  useDockPlace({
    shape: 'list',
    kind: k('title'),
    searchLabel: k('search'),
    find: { placeholder: k('search'), value: raw.q ?? '', onChange: (value) => url.set({ q: value || undefined }), matches: list.isLoading ? undefined : rows.length },
    jobs: canBill ? { [k('bill')]: { onPress: billStudents, icon: Receipt } } : {},
  })

  // No answer at all (failed, or waiting offline) is not the same as a school with no year.
  const yearsFailed = yearsQuery.data === undefined && !yearsQuery.isLoading
  const noYear = !yearsQuery.isLoading && !yearsFailed && !enabled
  const everyYearFailed = lookElsewhere && !!everyYear.error && found.length === 0
  const failed = yearsFailed || (!!list.error && loaded.length === 0) || everyYearFailed
  const state: ListStateKind | null = failed ? 'error' : noYear ? 'empty' : !settingsReady || !enabled || (list.isLoading && loaded.length === 0) || (lookElsewhere && everyYear.isLoading) ? 'loading' : rows.length === 0 ? (totals?.count !== 0 && (url.narrowed || preset !== 'all') ? 'filtered' : 'empty') : null
  const subtitle = year ? (totals ? k('subtitle', { year: yearName(year), count: totals.count - (totals.byStatus.find((r) => r.status === 'cancelled')?.count ?? 0) }) : yearName(year)) : undefined
  const more = [
    { label: k(by === 'due' ? 'byIssued' : 'byDue'), onSelect: () => go({ by: by === 'due' ? 'issued' : undefined, month: undefined, sel: undefined }) },
    { label: t('invoicesMonth.actions.creditNotes'), onSelect: () => void navigate({ to: '/credit-notes' }) },
    { label: t('invoicesMonth.actions.billedTwice'), onSelect: () => void navigate({ to: '/invoices/repeats', search: { year: year?.yearId } }) },
  ]

  /** The year's (or month's) figures in one sentence; left out unless the totals are whole. */
  const band = counted && (
    <p className="text-sm text-[rgb(var(--text-secondary))]">
      <b data-clarity-mask="true" className="text-[rgb(var(--text-primary))] tabular-nums">{money(counted.billed)}</b> {range ? k('band.billedMonth') : k('band.billed')}
      {' · '}
      <span data-clarity-mask="true" className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{money(counted.owed)}</span> {k('band.left')}
      {' · '}
      <button type="button" className="font-semibold text-[rgb(var(--text-primary))] underline-offset-2 hover:underline" onClick={() => go({ preset: 'late' })}>
        {k('band.late', { count: counted.late.count })}
      </button>
      {count('draft') > 0 && (
        <>
          {' · '}
          <button type="button" className="font-semibold text-[rgb(var(--text-primary))] underline-offset-2 hover:underline" onClick={() => go({ preset: 'draft' })}>
            {k('band.drafts', { count: count('draft') })}
          </button>
        </>
      )}
    </p>
  )

  const table = (
    <TableBeside
      kind="quick"
      className="scroll-mt-14"
      side={
        open && !phone ? (
          <InvoiceQuickLook
            key={open.id}
            invoice={open}
            schoolId={schoolId}
            calendar={calendar}
            lang={lang}
            schoolToday={today}
            money={money}
            gradeLabel={gradeLabel}
            grade={gradeOf(open)}
            sameFeeCount={signals.repeats.get(open.id)?.length ?? 0}
            onClose={close}
            returnFocus={() => undefined}
            onTakePayment={may('take-payment') ? () => take(open) : undefined}
            onViewAccount={() => void navigate({ to: '/accounts/$studentId', params: { studentId: open.studentId }, state: carryName(open.studentName) })}
            onOpen={() => openPage(open)}
            onIssue={canBill ? () => actions.issue(open) : undefined}
            issuing={actions.issuing}
            onCancel={canBill ? () => actions.cancel(open) : undefined}
          />
        ) : undefined
      }
    >
      <DataTable
        sheet={sheet}
        rows={rows}
        url={url}
        counts={counts}
        selection={selection}
        openId={open?.id}
        onOpen={(r) => (!r ? close() : phone ? openPage(r) : url.toggle(r.id))}
        view={tableView}
        onView={keepView}
        state={state}
        stateView={
          yearsFailed ? (
            <YearUnavailable error={yearsQuery.error} onRetry={() => void yearsQuery.refetch()} />
          ) : noYear ? (
            <InlineAlert variant="info">{t('invoicesMonth.noYear')}</InlineAlert>
          ) : state === 'error' ? (
            <ErrorState title={t(everyYearFailed ? 'loadFailed.otherYears' : 'invoicesMonth.error.title')} onRetry={() => void (everyYearFailed ? everyYear : list).refetch()} />
          ) : undefined
        }
        more={phone ? undefined : more}
        onEndReached={!lookElsewhere && list.hasMore ? () => list.loadMore() : undefined}
      />
    </TableBeside>
  )

  const partial = !!list.error && loaded.length > 0
  const body = (
    <>
      {actions.dialogs}
      {partial && <InlineAlert variant="warning">{t('invoicesMonth.error.body')}</InlineAlert>}
      {termsQuery.error && (
        <InlineAlert variant="warning">
          <span className="flex flex-wrap items-center gap-3">
            {t('invoicesMonth.termsFailed')}
            <button type="button" className="font-semibold underline" onClick={() => void termsQuery.refetch()}>{t('invoicesMonth.retryTerms')}</button>
          </span>
        </InlineAlert>
      )}
      {agreement && (
        <InlineAlert variant="info">
          <span className="flex flex-wrap items-center gap-3">
            {t('invoicesMonth.agreement.only', { title: raw.agreementTitle ?? agreement })}
            <button type="button" className="font-semibold underline" onClick={() => go({ agreement: undefined, agreementTitle: undefined })}>
              {t('invoicesMonth.agreement.clear')}
            </button>
          </span>
        </InlineAlert>
      )}
      {lookElsewhere && rows.length > 0 && year && <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{t('invoicesMonth.elsewhere.found', { year: yearName(year), count: rows.length })}</p>}
      {preset === 'draft' && !agreement && year && (
        <DraftsTray schoolId={schoolId} yearName={year.name} yearLabel={yearName(year)} invoices={!list.hasMore && !raw.grade && !searching && !range && !narrowedHere ? rows : null} schoolToday={today} timeZone={settings.timezone} money={money} />
      )}
      {raw.flag === 'same_fee' && <RepeatsTray count={signals.extraCopies.size} yearId={year?.yearId} />}
      {(narrowedHere || !!agreement) && list.hasMore && (
        <span className="flex flex-wrap items-center gap-3 px-1 text-sm text-[rgb(var(--text-secondary))]">
          {k('loadedOnly')}
          <Button variant="secondary" size="sm" disabled={list.isFetchingNextPage} onClick={() => void list.loadMore()}>
            {k('loadMore')}
          </Button>
        </span>
      )}
      {table}
    </>
  )

  if (phone) {
    return (
      <MobilePageFrame title={k('title')} chrome="root">
        {subtitle && <p className="-mt-3 -mb-1 text-phone-subhead leading-5.5 text-[rgb(var(--text-secondary))]">{subtitle}</p>}
        {body}
      </MobilePageFrame>
    )
  }

  return (
    <div className="flex flex-col gap-4 p-6 pb-24 lg:px-8">
      <PageHero
        variant="page"
        title={k('title')}
        description={subtitle}
        descriptionBelow
        menu={
          <PageActions
            secondary={[
              {
                label: t('accountsList.export'),
                icon: <Download className="h-4 w-4" aria-hidden="true" />,
                onSelect: exportAll,
                disabled: exportCsv.isPending,
                node: (
                  <button type="button" onClick={exportAll} disabled={exportCsv.isPending} className={buttonVariants({ variant: 'outline' })}>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    {t('accountsList.export')}
                  </button>
                ),
              },
            ]}
            primary={canBill && !open ? <Button onClick={billStudents}>{k('bill')}</Button> : undefined}
          />
        }
      />
      {band}
      <ReadFailed reads={[structuresRead]} title={t('loadFailed.repeats')} />
      {body}
    </div>
  )
}
