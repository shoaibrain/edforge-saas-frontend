/**
 * Accounts by bill (design 2.0, finance-billing-invoices), at
 * /finance/accounts?view=bills. The server pages the year's invoices; a preset,
 * grade and month go to the server, and the counts are its invoice totals,
 * left out when they are missing or partial. A row opens its quick look
 * (`?sel=`). /finance/invoices stays as it is until every job there is here.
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
import { useAcademicYears, useFeeStructures, useInvoiceTotals, useInvoicesInfinite, type InvoiceTotalsParams } from '@edforge/finance-services'
import type { Invoice, InvoiceFilterDto, InvoiceStatus } from '@edforge/types'
import { useCurrency } from '@edforge/types/use-currency'
import { addIsoDays } from '@edforge/date-utils'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../../hooks/useSchoolGradeOptions'
import { useYearLabel } from '../../../hooks/useYearLabel'
import { calendarKind, monthName, yearMonths, type BillsSearch } from '../../../lib/finance'
import { isFinancePersona } from '../../../lib/money/rights'
import { useCanMoney } from '../../../lib/money/useCanMoney'
import { bandMonths, gradeOf, invoiceSignals, monthRange, onceFeeIds, wholeTotals } from '../../../components/billing/invoices-month/invoice-view'
import { InvoiceQuickLook } from '../../../components/billing/invoices-month/InvoiceQuickLook'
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
  const opensOn = accountant ? 'late' : 'old'
  const preset = raw.preset ?? opensOn

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === raw.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label: yearName } = useYearLabel()
  const query = raw.q?.trim() ?? ''
  const searching = query.length >= 2
  const enabled = !!year?.name

  const totalsParams: InvoiceTotalsParams = { academicYear: year?.name, ...(raw.grade && { gradeLevel: raw.grade }), ...(searching && { search: query }), monthBy: 'due' }
  const totalsQuery = useInvoiceTotals(schoolId, totalsParams, { enabled })
  const totals = wholeTotals(totalsQuery.data)
  const months = useMemo(() => bandMonths(totals, (kind) => (year?.startDate ? yearMonths(year.startDate, kind) : [])), [totals, year?.startDate])
  const monthCalendar = months?.calendar ?? calendar
  // A search looks across the year, whatever month is picked.
  const range = searching ? null : monthRange(raw.month, monthCalendar, totalsQuery.data?.byMonth)
  const monthBounds = range ? { dueFrom: range.from, dueTo: range.to } : {}
  const monthTotals = useInvoiceTotals(schoolId, { ...totalsParams, ...monthBounds }, { enabled: enabled && !!range })
  const counted = range ? wholeTotals(monthTotals.data) : totals

  const status: InvoiceStatus | InvoiceStatus[] | undefined =
    preset === 'late' || preset === 'old' ? 'overdue' : preset === 'due' ? UNPAID : preset === 'part' ? 'partially_paid' : preset === 'void' ? 'cancelled' : undefined
  // Sixty days late or more is a due date on or before this one; a picked month narrows it further.
  const sixty = addIsoDays(today, -60)
  const bounds = preset === 'old' ? { ...monthBounds, dueTo: range && range.to < sixty ? range.to : sixty } : monthBounds
  const filters: InvoiceFilterDto = { academicYear: year?.name, ...(status && { status }), ...(raw.grade && { gradeLevel: raw.grade }), ...(searching && { search: query }), ...bounds }
  const list = useInvoicesInfinite(schoolId, filters, { limit: PAGE, enabled })
  const loaded = list.items as Invoice[]
  // Cancelled bills are on the Voided list only.
  const rows = useMemo(() => (preset === 'void' ? loaded : loaded.filter((i) => i.status !== 'cancelled')), [loaded, preset])

  const structuresRead = useFeeStructures(schoolId)
  const structures = structuresRead.data
  const signals = useMemo(() => invoiceSignals(rows, onceFeeIds(structures, today)), [rows, structures, today])
  const { options: gradeChoices } = useSchoolGradeOptions(schoolId)
  const gradeName = new Map(gradeChoices.filter((g) => g.value).map((g) => [g.value, g.label]))
  const gradeLabel = (code: string | undefined) => (code ? (gradeName.get(code) ?? code) : '')

  const count = (s: InvoiceStatus) => counted?.byStatus.find((r) => r.status === s)?.count ?? 0
  const counts: Record<string, number> = counted
    ? { '': counted.count - count('cancelled'), late: counted.late.count, due: counted.open.count - counted.late.count, part: count('partially_paid'), void: count('cancelled') }
    : {}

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
  const selection = useListSelection({ pageIds: rows.map((r) => r.id), allIds: rows.map((r) => r.id), enabled: true, resetKey: JSON.stringify([filters, picked]) })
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
  const url = useTableUrlState({ q: raw.q, sel: raw.sel, preset: preset === 'all' ? undefined : preset, grade: raw.grade, month: raw.month }, go, sheet)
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
  const failed = yearsFailed || (!!list.error && loaded.length === 0)
  const state: ListStateKind | null = failed ? 'error' : noYear ? 'empty' : !settingsReady || !enabled || (list.isLoading && loaded.length === 0) ? 'loading' : rows.length === 0 ? (totals?.count !== 0 && (url.narrowed || preset !== 'all') ? 'filtered' : 'empty') : null
  const subtitle = year ? (totals ? k('subtitle', { year: yearName(year), count: totals.count - (totals.byStatus.find((r) => r.status === 'cancelled')?.count ?? 0) }) : yearName(year)) : undefined
  const more = [
    { label: t('invoices.title'), onSelect: () => void navigate({ to: '/invoices' }) },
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
        stateView={state === 'error' ? <ErrorState title={t('invoicesMonth.error.title')} onRetry={() => void (yearsFailed ? yearsQuery : list).refetch()} /> : undefined}
        more={phone ? undefined : more}
        onEndReached={list.hasMore ? () => list.loadMore() : undefined}
      />
    </TableBeside>
  )

  const partial = !!list.error && loaded.length > 0
  const body = (
    <>
      {actions.dialogs}
      {partial && <InlineAlert variant="warning">{t('invoicesMonth.error.body')}</InlineAlert>}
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
                onSelect: () => exportRows(rows),
                disabled: !!state || list.hasMore,
                node: (
                  <button type="button" onClick={() => exportRows(rows)} disabled={!!state || list.hasMore} className={buttonVariants({ variant: 'outline' })}>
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
