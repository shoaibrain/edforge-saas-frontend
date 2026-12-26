/**
 * Fee structures (Wave 3, H4).
 *
 * Route: /finance/configuration/fee-structures. The year's price list: what a
 * year at school costs in each grade, what the fees billed, tidy-up flags;
 * then the fees grouped by type with a quick look (who pays, this year,
 * agreements instead, price history; edit, retire, delete, bring back).
 * New fee and Edit open their own pages (H6). It reads the fee structures and
 * the year's usage summary (`fee-structures/usage`, one read: what each fee
 * billed, its drafts and agreements, and whether it never billed), never the
 * year's invoices. When the summary is missing or partial, no billed figure
 * is shown and a fee offers Retire, not Delete. The URL holds the state
 * (validateFeesSearch).
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, PillSelect, SearchPill, Tabs, YearChip, buttonVariants, cn, useIsPhone } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicYears, useFeeStructureUsage, useFeeStructures } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { useSchoolToday } from '../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../hooks/useSchoolGradeOptions'
import { useYearLabel } from '../../hooks/useYearLabel'
import { FEE_CHIPS, FEE_GROUPS, calendarKind, catalogEntries, dayLabel, monthName, monthOf, perBill, usageById, type CatalogEntry, type FeesSearch, type SheetPer } from '../../lib/finance'
import { gradeLabelOf } from '../../components/billing/generate-invoice/labels'
import { FeesBand } from '../../components/configuration/fees-page/FeesBand'
import { FeesList } from '../../components/configuration/fees-page/FeesList'
import { FeeQuickLook, type FeeAction } from '../../components/configuration/fees-page/FeeQuickLook'
import { FeeActionDialog } from '../../components/configuration/fees-page/FeeActionDialog'
import { FeeAssignmentsDrawer } from '../../components/configuration/fee-assignments/FeeAssignmentsDrawer'
import { GradeFees } from '../../components/configuration/fees-page/GradeFees'
import { FeesSheet } from '../../components/configuration/fees-page/FeesSheet'
import { printFeeSchedule, sheetModel } from '../../components/configuration/fees-page/fee-sheet'
import { buildFeesView, type FeeChip, type FeeFlag } from '../../components/configuration/fees-page/fees-view'
import { CHIP, CHIP_OFF, CHIP_SELECTED } from '../../components/shared/chip-styles'
import { SetupFrame } from '../../components/configuration/SetupFrame'
import { ReadFailed, readFailed } from '../../components/shared/ReadFailed'



export default function FeeStructuresPage() {
  // A phone's pushed frame names the screen, so its head row says only the
  // year; wider, the head row's label is the h1.
  const phone = useIsPhone()
  const { t, i18n } = useTranslation('payments')
  const k = (key: string, o?: Record<string, unknown>) => t(`feesPage.${key}`, o)
  const lang = i18n.language?.startsWith('ne') ? 'ne' : 'en'
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as FeesSearch
  const schoolId = useAppStore((s) => s.activeSchoolId) ?? ''
  const settings = useFinanceSettings()
  const settingsReady = useFinanceSettingsReady()
  const today = useSchoolToday()
  const calendar = calendarKind(settings.calendarSystem)
  const { format, formatCompact } = useCurrency(settings, { platformLanguage: i18n.language })
  const gradeLabel = (g: string) => gradeLabelOf(g, t)

  const set = (patch: Partial<FeesSearch>) =>
    void navigate({ to: '/configuration/fee-structures', search: (prev: Record<string, unknown>) => ({ ...prev, ...patch }), replace: true })

  const yearsQuery = useAcademicYears(schoolId)
  const years = yearsQuery.data ?? []
  const year = years.find((y) => y.yearId === search.year) ?? years.find((y) => y.isCurrent) ?? years[0]
  const { label: labelOf, options: yearOptions } = useYearLabel()
  const yearLabel = labelOf(year)
  const feesQuery = useFeeStructures(schoolId)
  const usageQuery = useFeeStructureUsage(schoolId, year?.name)
  // A partial or failed summary says nothing: no billed figure, no "never billed", no Delete.
  const usage = usageQuery.data && !usageQuery.data.truncated ? usageById(usageQuery.data.items) : null
  const { gradeCodes, schoolName } = useSchoolGradeOptions(schoolId)

  const [action, setAction] = useState<{ row: CatalogEntry; action: Exclude<FeeAction, 'edit' | 'price' | 'assign'> } | null>(null)

  // Until the school year is known, a sum would add every year's fees together.
  const ready = settingsReady && feesQuery.isSuccess && yearsQuery.isSuccess && (!year || !usageQuery.isLoading)
  const money = (n: number) => (ready ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')
  const short = (n: number) => (ready ? formatCompact(n) : '—')
  const figure = (n: number) => (ready ? new Intl.NumberFormat(settings.locale || 'en-US', { maximumFractionDigits: 2 }).format(n) : '—')
  const monthOfYear = (iso: string) => monthName(monthOf(iso, calendar), calendar, lang)
  const months = year?.startDate && year.endDate ? { first: monthOfYear(year.startDate), last: monthOfYear(year.endDate) } : undefined

  const yearFees = useMemo(() => {
    const all = Array.isArray(feesQuery.data) ? feesQuery.data : []
    return year ? all.filter((f) => f.academicYearId === year.yearId || (!f.academicYearId && f.academicYear === year.name)) : all
  }, [feesQuery.data, year])
  const entries = useMemo(() => catalogEntries(yearFees, usage), [yearFees, usageQuery.data]) // eslint-disable-line react-hooks/exhaustive-deps -- usage follows usageQuery.data
  const view = useMemo(() => buildFeesView({ entries, grades: gradeCodes, search }), [entries, gradeCodes, search])
  const selected = search.sel ? view.all.find((e) => e.fee.id === search.sel) : undefined
  const assigning = search.assign ? view.all.find((e) => e.fee.id === search.assign && e.fee.assignmentMode === 'opt_in')?.fee : undefined


  const chip: FeeChip = search.chip ?? 'in_use'
  const searching = !!search.q?.trim()
  const filtered = searching || !!search.flag || !!search.grade || !!search.type || chip !== 'in_use'
  const showing = searching ? k('showing.search') : search.flag ? k('showing.flag', { what: k(`flags.short.${search.flag}`) }) : k('showing.chip', { what: k(`chips.${chip}`).toLowerCase() })
  const per: SheetPer = search.per ?? 'year'
  const printSheet = () => {
    const opened = printFeeSchedule({
      title: k('sheet.printTitle', { year: yearLabel }),
      schoolName,
      subtitle: k('sheet.printSub', { date: dayLabel(today, calendar, lang), per: k(`sheet.${per}`).toLowerCase() }),
      model: sheetModel(view, gradeCodes, per, (e) => `${money(perBill(e.fee))} ${k(`per.${e.fee.frequency}`)}`),
      grades: gradeCodes,
      gradeLabel,
      money,
      labels: { fee: k('table.fee'), perYear: (a) => k('sheet.perYear', { amount: a }), none: k('sheet.none'), total: k(`sheet.total.${per}`), optIn: k('sheet.optIn'), group: (g) => k(`groups.${g}`), note: k('sheet.note') },
    })
    if (!opened) toast.error(k('sheet.popup'))
  }
  const focusRow = (id: string) => window.setTimeout(() => document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)?.focus(), 0)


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

  const viewTabs = (
    <Tabs
      variant="segmented"
      aria-label={k('toolbar.view')}
      value={search.view ?? 'grade'}
      onChange={(v) => set({ view: v === 'grade' ? undefined : (v as 'list' | 'sheet'), sel: undefined, grade: undefined })}
      tabs={[{ id: 'grade', label: k('toolbar.byGrade') }, { id: 'list', label: k('toolbar.byFee') }, { id: 'sheet', label: k('toolbar.sheet') }]}
    />
  )
  const quickLook = (row: CatalogEntry) => (
    <FeeQuickLook
                key={row.fee.id}
                row={row}
                schoolId={schoolId}
                grades={gradeCodes}
                calendar={calendar}
                lang={lang}
                money={money}
                gradeLabel={gradeLabel}
                onClose={() => set({ sel: undefined })}
                returnFocus={() => focusRow(row.fee.id)}
                onAction={(a) =>
                  a === 'assign'
                    ? set({ assign: row.fee.id })
                    : a === 'edit' || a === 'price'
                      ? void navigate({ to: a === 'edit' ? '/configuration/fee-structures/$feeId/edit' : '/configuration/fee-structures/$feeId/price', params: { feeId: row.fee.id } })
                      : setAction({ row, action: a })
                }
              />
  )

  const head = (
    <>
      {years.length > 0 && (
        <YearChip
          years={yearOptions(years)}
          value={year?.yearId ?? ''}
          onChange={(yearId) => set({ year: yearId, sel: undefined, grade: undefined })}
          labels={{ label: k('year.label'), current: k('year.current'), closed: k('year.closed'), change: (y, state) => k('year.change', { year: y, state }) }}
        />
      )}
      {/* Wider than a phone, the page's visible title (page-title.spec.ts), drawn as the head row's bold label. */}
      {phone ? (
        year && <span className="inline-block first-letter:uppercase">{k('year.for', { year: yearLabel })}</span>
      ) : (
        <span><h1 className="inline font-semibold text-[rgb(var(--text-primary))]">{k('title')}</h1>{year ? ` · ${k('year.for', { year: yearLabel })}` : ''}</span>
      )}
      <span className="flex-1" />
      {/* By grade has its own quiet Add a fee. */}
      {search.view ? (
        <button type="button" className={buttonVariants()} onClick={() => void navigate({ to: '/configuration/fee-structures/new' })}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {k('newFee')}
      </button>
      ) : null}
    </>
  )

  return (
    <SetupFrame title={k('title')} ownTitle>
      {!search.view ? (
        <div className="flex flex-wrap items-center gap-2">
          {head}
          <span className="flex-1" />
          {viewTabs}
        </div>
      ) : (
      <>
      <FeesBand
        view={view}
        search={search}
        head={head}
        money={money}
        short={short}
        gradeLabel={gradeLabel}
        loading={!ready}
        onGrade={(grade) => set({ grade: search.grade === grade ? undefined : grade, sel: undefined })}
        onFlag={(flag: FeeFlag) => set({ flag: search.flag === flag ? undefined : flag, q: undefined, sel: undefined, type: undefined, grade: undefined })}
      />

      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-full sm:w-72" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined, sel: undefined, flag: undefined })} placeholder={k('toolbar.search')} />
        <PillSelect
          label={k('toolbar.type')}
          value={search.type ?? ''}
          active={!!search.type}
          options={[{ value: '', label: k('toolbar.anyType') }, ...FEE_GROUPS.map((g) => ({ value: g, label: k(`groups.${g}`) }))]}
          onChange={(v) => set({ type: (v || undefined) as FeesSearch['type'], sel: undefined })}
        />
        <PillSelect
          label={k('toolbar.grade')}
          value={search.grade ?? ''}
          active={!!search.grade}
          options={[{ value: '', label: k('toolbar.anyGrade') }, ...gradeCodes.map((g) => ({ value: g, label: gradeLabel(g) }))]}
          onChange={(v) => set({ grade: v || undefined, sel: undefined })}
        />
        <span className="flex-1" />
        {viewTabs}
      </div>
      </>
      )}

      {!search.view ? (
        !ready ? (
          <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.loading')}</p>
        ) : view.all.length === 0 || gradeCodes.length === 0 ? (
          <p className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.none', { year: yearLabel })}</p>
        ) : (
          <div className={cn(selected && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]')}>
            <GradeFees
              entries={view.all}
              grades={gradeCodes}
              grade={search.grade && gradeCodes.includes(search.grade) ? search.grade : gradeCodes[0]!}
              selectedId={search.sel}
              gradeLabel={gradeLabel}
              money={money}
              figure={figure}
              months={months}
              k={k}
              onGrade={(grade) => set({ grade, sel: undefined })}
              onOpen={(row) => set({ sel: row.fee.id })}
              onAdd={() => void navigate({ to: '/configuration/fee-structures/new' })}
            />
            {selected && <div className="xl:sticky xl:top-4">{quickLook(selected)}</div>}
          </div>
        )
      ) : search.view === 'sheet' ? (
        ready ? (
          <FeesSheet view={view} grades={gradeCodes} per={per} onPer={(p) => set({ per: p === 'year' ? undefined : p })} gradeLabel={gradeLabel} money={money} selectedGrade={search.grade} onPrint={printSheet} />
        ) : (
          <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.loading')}</p>
        )
      ) : (
      <>

      <ReadFailed reads={[usageQuery]} title={t('loadFailed.billedFigures')} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={k('chips.label')} className="flex flex-wrap gap-2">
          {FEE_CHIPS.map((c) => {
            const on = !searching && !search.flag && chip === c
            return (
              <button key={c} type="button" aria-pressed={on} className={cn(CHIP, on ? CHIP_SELECTED : CHIP_OFF)} onClick={() => set({ chip: c === 'in_use' ? undefined : c, flag: undefined, q: undefined, sel: undefined })}>
                {k(`chips.${c}`)} <b className="font-semibold tabular-nums">{ready && !(c === 'never_billed' && readFailed(usageQuery)) ? view.chips[c] : '—'}</b>
              </button>
            )
          })}
        </div>
        <span className="text-xs text-[rgb(var(--text-tertiary))]">{showing}</span>
      </div>

      {!ready ? (
        <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.loading')}</p>
      ) : (
        <div className={cn(selected && 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_380px]')}>
          <FeesList
            groups={view.groups}
            grades={gradeCodes}
            calendar={calendar}
            lang={lang}
            money={money}
            short={readFailed(usageQuery) ? () => '—' : short}
            gradeLabel={gradeLabel}
            selectedId={search.sel}
            compact={!!selected}
            onOpen={(row) => set({ sel: row.fee.id })}
            emptyText={view.all.length === 0 ? k('empty.none', { year: yearLabel }) : k('empty.filtered')}
            onClear={filtered ? () => set({ q: undefined, flag: undefined, grade: undefined, type: undefined, chip: 'all' }) : undefined}
          />
          {selected && (
            <div className="xl:sticky xl:top-4">{quickLook(selected)}</div>
          )}
        </div>
      )}
      </>
      )}

      {assigning && <FeeAssignmentsDrawer fee={assigning} schoolId={schoolId} onClose={() => set({ assign: undefined })} />}

      {action && (
        <FeeActionDialog
          row={action.row}
          action={action.action}
          schoolId={schoolId}
          money={money}
          onClose={() => setAction(null)}
          onDone={() => {
            setAction(null)
            if (action.action === 'delete') set({ sel: undefined })
          }}
        />
      )}
    </SetupFrame>
  )
}
