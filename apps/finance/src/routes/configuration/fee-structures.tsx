/**
 * Fee setup.
 *
 * Route: /finance/configuration/fee-structures. What each grade pays: pick a
 * grade, open a fee to change, stop or delete it; bring a stopped one back;
 * read an earlier year; print the prices for families. New fee, Edit and
 * Change price are their own pages. It reads the fee structures and the
 * year's usage summary (`fee-structures/usage`, one read: what each fee
 * billed, its drafts, and whether it never billed), never the year's
 * invoices. When the summary is missing or partial a fee offers Stop, not
 * Delete. The URL holds the state (validateFeesSearch).
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { ChevronDown, Printer } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, buttonVariants, cn, focusRing, useIsPhone } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicYears, useFeeStructureUsage, useFeeStructures } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { useSchoolToday } from '../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../hooks/useSchoolGradeOptions'
import { useYearLabel } from '../../hooks/useYearLabel'
import { catalogEntries, usageById, type CatalogEntry, type FeesSearch } from '../../lib/finance'
import { gradeLabelOf } from '../../components/billing/generate-invoice/labels'
import { EndFeeSheet, StoppedFeesSheet, YearSheet, type SchoolYearChoice } from '../../components/configuration/fees-page/FeeSheets'
import { FeeAssignmentsDrawer } from '../../components/configuration/fee-assignments/FeeAssignmentsDrawer'
import { GradeFees, type FeeAction } from '../../components/configuration/fees-page/GradeFees'
import { PricesSheet } from '../../components/configuration/fees-page/PricesSheet'
import { stoppedFees } from '../../components/configuration/fees-page/grade-fees'
import { SetupFrame } from '../../components/configuration/SetupFrame'

export default function FeeStructuresPage() {
  const { t, i18n } = useTranslation('payments')
  const phone = useIsPhone()
  const k = (key: string, o?: Record<string, unknown>) => t(`feesPage.${key}`, o)
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as FeesSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const { format } = useCurrency(settings, { platformLanguage: i18n.language })
  const gradeLabel = (g: string) => gradeLabelOf(g, t)

  const set = (patch: Partial<FeesSearch>) =>
    void navigate({ to: '/configuration/fee-structures', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const stateOf = (y: (typeof years)[number]): SchoolYearChoice['state'] => (y.isCurrent ? 'current' : y.endDate && y.endDate < today ? 'ended' : 'coming')
  const ended = !!year && stateOf(year) === 'ended'
  const { label: labelOf } = useYearLabel()
  const yearLabel = labelOf(year)
  const feesQuery = useFeeStructures(schoolId)
  const usageQuery = useFeeStructureUsage(schoolId, year?.name)
  // A partial or failed summary says nothing: no "never billed", no Delete, no counts.
  const usage = usageQuery.data && !usageQuery.data.truncated ? usageById(usageQuery.data.items) : null
  const { gradeCodes, schoolName } = useSchoolGradeOptions(schoolId)

  const [ending, setEnding] = useState<{ row: CatalogEntry; action: 'stop' | 'delete' } | null>(null)
  const [sheet, setSheet] = useState<'year' | 'stopped' | 'prices' | null>(null)

  // Until the school year is known, a list would mix every year's fees together.
  const ready = settingsReady && feesQuery.isSuccess && yearsQuery.isSuccess && (!year || !usageQuery.isLoading)
  const money = (n: number) => (ready ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')
  const figure = (n: number) => (ready ? new Intl.NumberFormat(settings.locale || 'en-US', { maximumFractionDigits: 2 }).format(n) : '—')

  const allFees = useMemo(() => (Array.isArray(feesQuery.data) ? feesQuery.data : []), [feesQuery.data])
  const billedIn = (f: (typeof allFees)[number], y: (typeof years)[number]) => f.academicYearId === y.yearId || (!f.academicYearId && f.academicYear === y.name)
  const yearFees = year ? allFees.filter((f) => billedIn(f, year)) : allFees
  const entries = useMemo(() => catalogEntries(yearFees, usage), [feesQuery.data, year?.yearId, usageQuery.data]) // eslint-disable-line react-hooks/exhaustive-deps -- both follow these reads
  const stopped = stoppedFees(entries)
  const assigning = search.assign ? entries.find((e) => e.fee.id === search.assign && e.fee.assignmentMode === 'opt_in')?.fee : undefined
  const choices: SchoolYearChoice[] = years
    .filter((y) => y.isCurrent || y.yearId === year?.yearId || allFees.some((f) => billedIn(f, y)))
    .map((y) => ({ id: y.yearId, label: labelOf(y), state: stateOf(y) }))

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('studentAccount.selectSchool')}</div>
  if (feesQuery.isError || yearsQuery.isError) {
    return (
      <SetupFrame title={k('title')}>
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {k('empty.error')}
            <button type="button" className="font-semibold underline" onClick={() => void Promise.all([feesQuery.refetch(), yearsQuery.refetch()])}>{k('empty.retry')}</button>
          </span>
        </InlineAlert>
      </SetupFrame>
    )
  }

  const onAction = (row: CatalogEntry, action: FeeAction) => {
    if (action === 'assign') return set({ assign: row.fee.id })
    if (action === 'stop' || action === 'delete') return setEnding({ row, action })
    void navigate({ to: action === 'edit' ? '/configuration/fee-structures/$feeId/edit' : '/configuration/fee-structures/$feeId/price', params: { feeId: row.fee.id } })
  }

  return (
    <SetupFrame
      title={k('title')}
      parts={!ended}
      head={{
        line: !year ? undefined : choices.length > 1 ? (
          <button type="button" aria-haspopup="dialog" aria-label={k('year.change', { year: yearLabel })} onClick={() => setSheet('year')} className={cn('inline-flex items-center gap-0.5 font-semibold text-[rgb(var(--tint))]', focusRing)}>
            {yearLabel}
            <ChevronDown aria-hidden="true" className="h-4 w-4" />
          </button>
        ) : yearLabel,
        actions: !phone && !ended && ready && entries.length > 0 ? (
          // Printing is a desk job.
          <span className="touch:hidden">
            <button type="button" className={buttonVariants({ variant: 'ghost' })} onClick={() => setSheet('prices')}>
              <Printer aria-hidden="true" className="h-4 w-4" />
              {k('prices.title')}
            </button>
          </span>
        ) : undefined,
      }}
    >
      {usageQuery.isError ? (
        // Without it there are no counts and no Delete; say why.
        <InlineAlert variant="warning">
          <span className="flex flex-wrap items-center gap-3">
            {k('empty.usageError')}
            <button type="button" className="font-semibold underline" onClick={() => void usageQuery.refetch()}>{k('empty.retry')}</button>
          </span>
        </InlineAlert>
      ) : null}
      {!ready ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.loading')}</p>
      ) : entries.length === 0 || gradeCodes.length === 0 ? (
        <div>
          <p className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.none', { year: yearLabel })}</p>
          {!ended && <button type="button" className={buttonVariants()} onClick={() => void navigate({ to: '/configuration/fee-structures/new' })}>{k('byGrade.add')}</button>}
        </div>
      ) : (
        <GradeFees
          entries={entries}
          grades={gradeCodes}
          grade={search.grade && gradeCodes.includes(search.grade) ? search.grade : gradeCodes[0]!}
          selectedId={search.sel}
          gradeLabel={gradeLabel}
          money={money}
          figure={figure}
          k={k}
          readOnly={ended}
          onGrade={(grade) => set({ grade, sel: undefined })}
          onOpen={(row) => set({ sel: search.sel === row.fee.id ? undefined : row.fee.id })}
          onAction={onAction}
          onStopped={stopped.length > 0 ? () => setSheet('stopped') : undefined}
          onAdd={() => void navigate({ to: '/configuration/fee-structures/new' })}
        />
      )}

      {assigning && <FeeAssignmentsDrawer fee={assigning} schoolId={schoolId} onClose={() => set({ assign: undefined })} />}

      {ending && (
        <EndFeeSheet
          row={ending.row}
          action={ending.action}
          schoolId={schoolId}
          onClose={() => setEnding(null)}
          onDone={() => {
            setEnding(null)
            set({ sel: undefined })
          }}
        />
      )}
      {sheet === 'stopped' && <StoppedFeesSheet rows={stopped} schoolId={schoolId} money={money} onClose={() => setSheet(null)} />}
      {sheet === 'year' && (
        <YearSheet
          years={choices}
          value={year?.yearId ?? ''}
          onClose={() => setSheet(null)}
          onPick={(id) => {
            setSheet(null)
            set({ year: id, sel: undefined, grade: undefined })
          }}
        />
      )}
      {sheet === 'prices' && <PricesSheet entries={entries} grades={gradeCodes} gradeLabel={gradeLabel} money={money} schoolId={schoolId} schoolName={schoolName} yearLabel={yearLabel} onClose={() => setSheet(null)} />}
    </SetupFrame>
  )
}
