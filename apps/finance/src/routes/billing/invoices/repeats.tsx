/**
 * Review repeats: every student and fee billed more than once in the year,
 * the copy kept, and the unpaid copies that can be cancelled, one request
 * each. Found in the browser from the year's invoices with the rule Needs
 * you, the student account and Bill students use, until the server counts
 * repeats itself (edforge B12). Route: /finance/invoices/repeats; a student
 * account links here with `studentId` to show that child only. The pairs
 * sit on the shared table: ticking one picks its unpaid copies, and its
 * quick look lists every copy.
 */
import { useCarriedName } from '@edforge/config/carried-name'
import { useCallback, useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { Button, DataTable, EmptyState, InlineAlert, PageHero, TableBeside, YearChip, listQueryKey, useListSelection, useTableUrlState, type ListSearch, type SheetBulkAction } from '@edforge/ui'
import { useIsConcessionApprover, usePermission } from '@edforge/abac'
import { useAcademicYears, useFeeStructures, useYearInvoices } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../../hooks/useSchoolGradeOptions'
import { useYearLabel } from '../../../hooks/useYearLabel'
import type { RepeatsSearch } from '../../../lib/finance'
import { SummaryLine } from '../../../components/shared/SummaryLine'
import { RepeatQuickLook } from '../../../components/billing/repeats/RepeatQuickLook'
import { repeatShow, repeatsSheet } from '../../../components/billing/repeats/repeats-sheet'
import { CancelCopiesDialog, type CopyToCancel } from '../../../components/billing/repeats/CancelCopiesDialog'
import { cancellableOf, reviewRepeats, type RepeatPair } from '../../../components/billing/repeats/repeats-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'
import { onceFeeIds } from '../../../components/billing/invoices-month/invoice-view'
import { compareGrades } from '../../../components/billing/generate-invoice/selection'

export default function RepeatsPage() {
  const { t, i18n } = useTranslation('payments')
  const { vals } = useLocalNumbers()
  const k = (key: string, o?: Record<string, unknown>) => t(`repeatsPage.${key}`, vals(o))
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as RepeatsSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const { formatWhole } = useCurrency(settings, { platformLanguage: i18n.language })
  const approver = useIsConcessionApprover(schoolId)
  const canCancel = usePermission('edit', 'billing', schoolId)
  const { options: gradeChoices } = useSchoolGradeOptions(schoolId || null)

  const carried = useCarriedName()
  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label: labelOf, options: yearOptions } = useYearLabel()
  const yearLabel = labelOf(year)
  const invoicesQuery = useYearInvoices(schoolId, year?.name)
  const feesQuery = useFeeStructures(schoolId)
  const structures = feesQuery.data

  const onceFees = useMemo(() => onceFeeIds(structures, today), [structures, today])
  const invoices = useMemo(
    () => (search.studentId ? (invoicesQuery.data ?? []).filter((i) => i.studentId === search.studentId) : (invoicesQuery.data ?? [])),
    [invoicesQuery.data, search.studentId],
  )
  const review = useMemo(() => reviewRepeats(invoices, onceFees, approver), [invoices, onceFees, approver])

  const [toCancel, setToCancel] = useState<CopyToCancel[] | null>(null)
  const [selecting, setSelecting] = useState(false)

  const ready = settingsReady && invoicesQuery.isSuccess && feesQuery.isSuccess
  const failed = invoicesQuery.isError || feesQuery.isError
  const money = (n: number) => (settingsReady ? formatWhole(n) : '—')
  const gradeName = new Map(gradeChoices.filter((g) => g.value).map((g) => [g.value, g.label]))
  const gradeLabel = (code: string | undefined) => (code ? (gradeName.get(code) ?? code) : '')
  const copiesOf = (list: readonly { id: string }[]) => {
    const byId = new Map(review.cancellable.map((i) => [i.id, i]))
    return list.flatMap((i) => (byId.has(i.id) ? [{ invoice: byId.get(i.id)!, fees: review.copyFees.get(i.id) ?? [] }] : []))
  }

  const go = useCallback(
    (next: ListSearch) => void navigate({ to: '/invoices/repeats', search: ((prev: Record<string, unknown>) => ({ ...prev, ...next })) as never, replace: true }),
    [navigate],
  )
  const setYear = (yearId: string) => void navigate({ to: '/invoices/repeats', search: { ...search, year: yearId, sel: undefined }, replace: true })
  const showEveryone = () => void navigate({ to: '/invoices/repeats', search: { year: search.year }, replace: true })
  const studentName = carried ?? invoices[0]?.studentName ?? k('student.unnamed')
  const openCancel = (list: readonly { id: string }[]) => setToCancel(copiesOf(list))

  const bulk: SheetBulkAction<RepeatPair>[] = canCancel
    ? [
        {
          id: 'cancel',
          label: () => k('selection.cancel'),
          primary: true,
          disabledReason: (rows) => (rows.some((p) => cancellableOf(p).length > 0) ? undefined : k('selection.nothing')),
          run: (rows) => openCancel(rows.flatMap(cancellableOf)),
        },
      ]
    : []
  const grades = useMemo(() => [...new Set(review.pairs.flatMap((p) => (p.grade ? [p.grade] : [])))].sort(compareGrades), [review.pairs])
  const sheet = repeatsSheet({ k, money, gradeLabel, grades, bulk })
  const url = useTableUrlState(search as Record<string, unknown>, go, sheet)
  const q = url.query.q?.trim().toLowerCase() ?? ''
  const show = url.preset
  const grade = url.filter('grade')
  const rows = review.pairs.filter(
    (p) => (!q || `${p.studentName} ${p.feeName}`.toLowerCase().includes(q)) && (!show || repeatShow(p) === show) && (!grade || p.grade === grade),
  )
  const counts: Record<string, number> | undefined = q || grade ? undefined : { '': review.pairs.length, cancel: review.pairs.filter((p) => repeatShow(p) === 'cancel').length, hold: review.pairs.filter((p) => repeatShow(p) === 'hold').length }
  const selection = useListSelection({ pageIds: rows.map(sheet.rowId), phone: selecting, enabled: canCancel, resetKey: JSON.stringify([listQueryKey(url.query), year?.yearId, search.studentId]) })

  const openPair = search.sel ? review.pairs.find((p) => p.key === search.sel) : undefined
  const focusRow = (id: string) => requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(id)}"]`)?.focus())
  const onOpen = (p: RepeatPair | undefined) => {
    const was = search.sel
    go({ sel: p && p.key !== was ? p.key : undefined })
    if (!p && was) focusRow(was)
  }
  const retry = () => {
    void invoicesQuery.refetch()
    void feesQuery.refetch()
  }
  const state = failed ? 'error' : !ready ? 'loading' : rows.length > 0 ? null : q || show || grade ? 'filtered' : 'empty'
  const stateView =
    state === 'error' ? (
      <InlineAlert variant="danger">
        <span className="flex flex-wrap items-center justify-between gap-3">
          {k('error')}
          <Button variant="outline" size="sm" onClick={retry}>{k('retry')}</Button>
        </span>
      </InlineAlert>
    ) : state === 'empty' ? (
      <EmptyState
        className="rounded-2xl bg-background-secondary"
        title={search.studentId ? k('student.empty', { name: studentName, year: yearLabel }) : k('empty', { year: yearLabel })}
        action={<Link to="/invoices" search={{ year: year?.yearId }} className="font-semibold text-tint-ink hover:underline">{k('backToInvoices')}</Link>}
      />
    ) : state === 'filtered' ? (
      <EmptyState className="rounded-2xl bg-background-secondary" title={k('filtered')} action={<Button variant="outline" size="sm" onClick={url.clear}>{k('clear')}</Button>} />
    ) : undefined
  const yearChip = (
    <YearChip
      years={yearOptions(years)}
      value={year?.yearId ?? ''}
      onChange={setYear}
      labels={{ label: k('band.year.label'), current: k('band.year.current'), closed: k('band.year.closed'), change: (y, state) => k('band.year.change', { year: y, state }) }}
    />
  )
  const held = review.held.paid + review.held.otherFees + review.held.approver
  const summary = [
    k('line.students', { count: review.students, year: yearLabel }),
    review.cancellable.length > 0
      ? k('line.cancel', { count: review.cancellable.length, amount: money(review.cancellable.reduce((n, i) => n + i.grandTotal, 0)) })
      : k('line.noneToCancel'),
    held > 0 ? k('line.held', { count: held }) : '',
  ]
  const quickLook = openPair ? (
    <RepeatQuickLook
      key={openPair.key}
      pair={openPair}
      gradeLabel={gradeLabel}
      money={money}
      onClose={() => onOpen(undefined)}
      returnFocus={() => focusRow(openPair.key)}
      onCancel={canCancel ? () => openCancel(cancellableOf(openPair)) : undefined}
    />
  ) : undefined
  const closeCancel = () => {
    setToCancel(null)
    selection.clear()
  }

  if (!yearsQuery.isLoading && years.length === 0) {
    return (
      <div className="p-6">
        <h1 className="sr-only">{k('title')}</h1>
        <InlineAlert variant="info">{k('noYear')}</InlineAlert>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 p-6">
      <PageHero
        variant="page"
        className="pb-0 md:pb-0"
        title={k('title')}
        description={ready ? <SummaryLine parts={summary} /> : undefined}
        descriptionBelow
        summary={
          <div className="flex flex-col items-start gap-2">
            {years.length > 0 && yearChip}
            {ready && <p className="m-0 text-sm text-[rgb(var(--text-secondary))]"><SummaryLine parts={summary} /></p>}
          </div>
        }
        primary={canCancel && ready && review.cancellable.length > 0 ? { label: k('band.cancelAll', { count: review.cancellable.length }), onClick: () => openCancel(review.cancellable) } : undefined}
        menu={years.length > 0 ? <div className="hidden md:block">{yearChip}</div> : undefined}
      />
      {search.studentId && (
        <InlineAlert variant="info">
          <span className="flex flex-wrap items-center gap-3">
            {k('student.only', { name: studentName })}
            <button type="button" className="font-semibold underline" onClick={showEveryone}>
              {k('student.clear')}
            </button>
          </span>
        </InlineAlert>
      )}
      <InlineAlert variant="info">{k('about')}</InlineAlert>
      {ready && !canCancel && review.cancellable.length > 0 && <InlineAlert variant="warning">{k('noPermission')}</InlineAlert>}

      <TableBeside kind="quick" side={quickLook} pushed={quickLook}>
        <DataTable
          sheet={sheet}
          rows={rows}
          url={url}
          counts={counts}
          total={counts ? counts[show ?? ''] : undefined}
          selection={selection}
          openId={openPair?.key}
          onOpen={onOpen}
          view={search.view === 'cards' ? 'cards' : 'list'}
          onView={(v) => go({ view: v === 'cards' ? 'cards' : undefined } as ListSearch)}
          selecting={selecting}
          onSelecting={canCancel ? setSelecting : undefined}
          state={state}
          onRetry={retry}
          stateView={stateView}
          bulkNote={(picked) => <span className="whitespace-nowrap text-sm text-text-secondary">{k('selection.summary', { count: picked.flatMap(cancellableOf).length })}</span>}
        />
      </TableBeside>

      {toCancel && <CancelCopiesDialog schoolId={schoolId} copies={toCancel} money={money} onClose={closeCancel} />}
    </div>
  )
}
