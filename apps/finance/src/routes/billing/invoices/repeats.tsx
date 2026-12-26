/**
 * Review repeats: every student and fee billed more than once in the year,
 * the copy kept, and the unpaid copies that can be cancelled, one request
 * each. Found in the browser from the year's invoices with the rule Needs
 * you, the student account and Bill students use, until the server counts
 * repeats itself (edforge B12). Route: /finance/invoices/repeats; a student
 * account links here with `studentId` to show that child only.
 */
import { useCarriedName } from '@edforge/config/carried-name'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearch } from '@tanstack/react-router'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, SelectionContextBar } from '@edforge/ui'
import { YearUnavailable } from '../../../components/shared/YearUnavailable'
import { useIsConcessionApprover, usePermission } from '@edforge/abac'
import { useAcademicYears, useFeeStructures, useYearInvoices } from '@edforge/finance-services'
import { useCurrency } from '@edforge/types/use-currency'
import { useAppStore } from '../../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../../layouts/FinanceLayout'
import { useSchoolToday } from '../../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../../hooks/useSchoolGradeOptions'
import { useYearLabel } from '../../../hooks/useYearLabel'
import type { RepeatsSearch } from '../../../lib/finance'
import { RepeatsBand } from '../../../components/billing/repeats/RepeatsBand'
import { RepeatsList } from '../../../components/billing/repeats/RepeatsList'
import { CancelCopiesDialog, type CopyToCancel } from '../../../components/billing/repeats/CancelCopiesDialog'
import { cancellableOf, reviewRepeats, type RepeatPair } from '../../../components/billing/repeats/repeats-view'
import { useLocalNumbers } from '../../../hooks/useLocalNumbers'
import { onceFeeIds } from '../../../components/billing/invoices-month/invoice-view'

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

  const [picked, setPicked] = useState<Set<string>>(() => new Set())
  const [toCancel, setToCancel] = useState<CopyToCancel[] | null>(null)

  const ready = settingsReady && invoicesQuery.isSuccess && feesQuery.isSuccess
  const failed = invoicesQuery.isError || feesQuery.isError
  const money = (n: number) => (settingsReady ? formatWhole(n) : '—')
  const gradeName = new Map(gradeChoices.filter((g) => g.value).map((g) => [g.value, g.label]))
  const gradeLabel = (code: string | undefined) => (code ? (gradeName.get(code) ?? code) : '')
  const copiesOf = (list: readonly { id: string }[]) => {
    const byId = new Map(review.cancellable.map((i) => [i.id, i]))
    return list.flatMap((i) => (byId.has(i.id) ? [{ invoice: byId.get(i.id)!, fees: review.copyFees.get(i.id) ?? [] }] : []))
  }
  const pickedCopies = review.cancellable.filter((i) => picked.has(i.id))

  const setYear = (yearId: string) => {
    setPicked(new Set())
    void navigate({ to: '/invoices/repeats', search: { ...search, year: yearId }, replace: true })
  }
  const showEveryone = () => {
    setPicked(new Set())
    void navigate({ to: '/invoices/repeats', search: { year: search.year }, replace: true })
  }
  const studentName = carried ?? invoices[0]?.studentName ?? k('student.unnamed')
  const pick = canCancel
    ? (pair: RepeatPair, on: boolean) =>
        setPicked((prev) => {
          const next = new Set(prev)
          for (const inv of cancellableOf(pair)) {
            if (on) next.add(inv.id)
            else next.delete(inv.id)
          }
          return next
        })
    : undefined
  const openCancel = (list: readonly { id: string }[]) => setToCancel(copiesOf(list))
  const closeCancel = () => {
    setToCancel(null)
    setPicked(new Set())
  }

  /* Offline, a first read waits with no data and no error: that is not an empty school. */
  if (yearsQuery.isError || (yearsQuery.fetchStatus === 'paused' && !yearsQuery.data)) {
    return (
      <div className="p-6">
        <h1 className="sr-only">{k('title')}</h1>
        <YearUnavailable error={yearsQuery.error} onRetry={() => void yearsQuery.refetch()} />
      </div>
    )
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
      <h1 className="sr-only">{k('title')}</h1>
      <RepeatsBand
        review={review}
        years={yearOptions(years)}
        yearId={year?.yearId ?? ''}
        yearName={yearLabel}
        onYear={setYear}
        money={money}
        loading={!ready}
        onCancelAll={canCancel ? () => openCancel(review.cancellable) : undefined}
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

      {failed ? (
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {k('error')}
            <button type="button" className="font-semibold underline" onClick={() => { void invoicesQuery.refetch(); void feesQuery.refetch() }}>
              {k('retry')}
            </button>
          </span>
        </InlineAlert>
      ) : !ready ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>
      ) : review.pairs.length === 0 ? (
        <div className="rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))] px-6 py-12 text-center text-sm text-[rgb(var(--text-secondary))]">
          <p>{search.studentId ? k('student.empty', { name: studentName, year: yearLabel }) : k('empty', { year: yearLabel })}</p>
          <Link to="/invoices" search={{ year: year?.yearId }} className="mt-3 inline-block font-semibold text-[rgb(var(--tint-ink))] hover:underline">
            {k('backToInvoices')}
          </Link>
        </div>
      ) : (
        <RepeatsList pairs={review.pairs} picked={picked} onPick={pick} gradeLabel={gradeLabel} money={money} />
      )}

      {pickedCopies.length > 0 && (
        <div className="sticky bottom-4 z-10 rounded-2xl border border-[rgb(var(--border-primary)/0.4)] bg-[rgb(var(--background-elevated))] p-1 shadow-lg">
          <SelectionContextBar
            selectedCount={pickedCopies.length}
            totalCount={review.cancellable.length}
            onClear={() => setPicked(new Set())}
            onSelectAll={() => setPicked(new Set(review.cancellable.map((i) => i.id)))}
            actions={[{ id: 'cancel', label: k('selection.cancel'), applicableIds: pickedCopies.map((i) => i.id), onAction: () => openCancel(pickedCopies) }]}
            aria-label={k('selection.region')}
            labels={{
              selected: (count) => k('selection.summary', { count }),
              selectAll: (total) => k('selection.selectAll', { count: total }),
              clear: k('selection.clear'),
            }}
          />
        </div>
      )}

      {toCancel && <CancelCopiesDialog schoolId={schoolId} copies={toCancel} money={money} onClose={closeCancel} />}
    </div>
  )
}
