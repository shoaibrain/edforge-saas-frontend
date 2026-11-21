/**
 * Fee structures (Wave 3, H4).
 *
 * Route: /finance/configuration/fee-structures. The year's price list: what a
 * year at school costs in each grade, what the fees billed, tidy-up flags;
 * then the fees grouped by type with a quick look (who pays, this year,
 * agreements instead, price history; edit, retire, delete, bring back).
 * Every fee structure is loaded (all pages) and this year's invoices are read
 * for what each fee billed, so every count is whole. The URL holds the state
 * (validateFeesSearch).
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { toast } from 'sonner'
import { Plus } from 'lucide-react'
import type { FeeStructure } from '@edforge/types'
import { useTranslation } from '@edforge/i18n'
import { InlineAlert, PillSelect, SearchPill, Tabs, YearChip, buttonVariants, cn } from '@edforge/ui'
import { useCurrency } from '@edforge/types/use-currency'
import { useAcademicYears, useCreateFeeStructure, useFeeStructures, useSchoolAgreements, useUpdateFeeStructure, useYearInvoices } from '@edforge/finance-services'
import { useAppStore } from '../../stores/app.store'
import { useFinanceSettings, useFinanceSettingsReady } from '../../layouts/FinanceLayout'
import { useSchoolToday } from '../../hooks/useSchoolToday'
import { useSchoolGradeOptions } from '../../hooks/useSchoolGradeOptions'
import { FEE_CHIPS, FEE_GROUPS, calendarKind, catalogEntries, dayLabel, perBill, usageByFamily, type CatalogEntry, type FeesSearch, type SheetPer } from '../../lib/finance'
import { gradeLabelOf } from '../../components/billing/generate-invoice/labels'
import { FeesBand } from '../../components/configuration/fees-page/FeesBand'
import { FeesList } from '../../components/configuration/fees-page/FeesList'
import { FeeQuickLook, type FeeAction } from '../../components/configuration/fees-page/FeeQuickLook'
import { FeeActionDialog } from '../../components/configuration/fees-page/FeeActionDialog'
import { FeesSheet } from '../../components/configuration/fees-page/FeesSheet'
import { printFeeSchedule, sheetModel } from '../../components/configuration/fees-page/fee-sheet'
import { buildFeesView, type FeeChip, type FeeFlag } from '../../components/configuration/fees-page/fees-view'
import { FeeStructureForm, type FeeStructureFormData } from '../../components/configuration/FeeStructureForm'

const CHIP = 'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]'
const CHIP_OFF = 'border-[rgb(var(--border-primary)/0.45)] bg-[rgb(var(--background-secondary))] text-[rgb(var(--text-secondary))] hover:border-[rgb(var(--border-primary)/0.75)]'
const CHIP_ON = 'border-transparent bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))] font-semibold'

function apiMessage(error: unknown): string | null {
  const data = (error as { response?: { data?: { message?: string } } } | null)?.response?.data
  return data?.message ?? null
}

export default function FeeStructuresPage() {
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
  const feesQuery = useFeeStructures(schoolId)
  const invoicesQuery = useYearInvoices(schoolId, year?.name)
  const agreements = useSchoolAgreements(schoolId).data?.items
  const { gradeCodes } = useSchoolGradeOptions(schoolId)
  const createMutation = useCreateFeeStructure(schoolId)
  const updateMutation = useUpdateFeeStructure(schoolId)

  const [form, setForm] = useState<{ fee?: FeeStructure } | null>(null)
  const [action, setAction] = useState<{ row: CatalogEntry; action: Exclude<FeeAction, 'edit'> } | null>(null)

  const ready = settingsReady && feesQuery.isSuccess && (invoicesQuery.isSuccess || !year)
  const money = (n: number) => (ready ? format(n, { decimals: Math.round(n * 100) % 100 === 0 ? 0 : 2 }) : '—')
  const short = (n: number) => (ready ? formatCompact(n) : '—')

  const yearFees = useMemo(() => {
    const all = Array.isArray(feesQuery.data) ? feesQuery.data : []
    return year ? all.filter((f) => f.academicYearId === year.yearId || (!f.academicYearId && f.academicYear === year.name)) : all
  }, [feesQuery.data, year])
  const entries = useMemo(() => catalogEntries(yearFees, usageByFamily(invoicesQuery.data ?? [], yearFees)), [yearFees, invoicesQuery.data])
  const view = useMemo(() => buildFeesView({ entries, grades: gradeCodes, search }), [entries, gradeCodes, search])
  const selected = search.sel ? view.all.find((e) => e.fee.id === search.sel) : undefined

  const inForce = useMemo(() => (agreements ?? []).filter((a) => a.status === 'active' && a.effectiveFrom <= today && a.effectiveTo >= today), [agreements, today])
  const agreementsFor = (row: CatalogEntry) => {
    const list = inForce.filter((a) => a.coveredFeeTypes.includes(row.fee.feeType))
    return { count: list.length, children: new Set(list.flatMap((a) => a.studentIds)).size }
  }

  const chip: FeeChip = search.chip ?? 'in_use'
  const searching = !!search.q?.trim()
  const filtered = searching || !!search.flag || !!search.grade || !!search.type || chip !== 'in_use'
  const showing = searching ? k('showing.search') : search.flag ? k('showing.flag', { what: k(`flags.short.${search.flag}`) }) : k('showing.chip', { what: k(`chips.${chip}`).toLowerCase() })
  const per: SheetPer = search.per ?? 'year'
  const printSheet = () => {
    const opened = printFeeSchedule({
      title: k('sheet.printTitle', { year: year?.name ?? '' }),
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

  const formYears = years.map((y) => ({ id: y.yearId, name: y.name, status: y.status, isCurrent: y.isCurrent }))
  const save = async (data: FeeStructureFormData) => {
    const editing = form?.fee
    try {
      if (editing) {
        await updateMutation.mutateAsync({
          id: editing.id,
          data: {
            name: data.name,
            description: data.description,
            amount: data.amount,
            taxRate: data.taxRate || 0,
            taxType: data.taxType || 'none',
            frequency: data.frequency,
            gradeLevels: data.gradeLevels ?? [],
            autoApplyOnEnrollment: data.autoApplyOnEnrollment,
            proRateOnMidTermEntry: data.proRateOnMidTermEntry,
            effectiveFrom: data.effectiveFrom,
            effectiveTo: data.effectiveTo || undefined,
          },
        })
        toast.success(t('feeStructure.updated'))
      } else {
        await createMutation.mutateAsync({
          name: data.name,
          description: data.description,
          feeType: data.feeType,
          amount: data.amount,
          currency: settings.currency,
          taxRate: data.taxRate || 0,
          taxType: data.taxType || 'none',
          frequency: data.frequency,
          gradeLevels: data.gradeLevels ?? [],
          autoApplyOnEnrollment: data.autoApplyOnEnrollment,
          proRateOnMidTermEntry: data.proRateOnMidTermEntry,
          effectiveFrom: data.effectiveFrom,
          effectiveTo: data.effectiveTo || undefined,
          academicYear: years.find((y) => y.yearId === data.academicYearId)?.name ?? '',
          academicYearId: data.academicYearId,
        })
        toast.success(t('feeStructure.created'))
      }
      setForm(null)
    } catch (error) {
      toast.error(apiMessage(error) || t(editing ? 'feeStructure.updateFailed' : 'feeStructure.createFailed'))
    }
  }

  if (!schoolId) return <div className="p-6 text-center text-sm text-[rgb(var(--text-tertiary))]">{t('studentAccount.selectSchool')}</div>
  if (feesQuery.isError || invoicesQuery.isError) {
    return (
      <div className="p-6">
        <h1 className="sr-only">{k('title')}</h1>
        <InlineAlert variant="danger">
          <span className="flex flex-wrap items-center gap-3">
            {k('empty.error')}
            <button type="button" className="font-semibold underline" onClick={() => { void feesQuery.refetch(); void invoicesQuery.refetch() }}>{k('empty.retry')}</button>
          </span>
        </InlineAlert>
      </div>
    )
  }

  const head = (
    <>
      {years.length > 0 && (
        <YearChip
          years={years.map((y) => ({ yearId: y.yearId, name: y.name, isCurrent: y.isCurrent }))}
          value={year?.yearId ?? ''}
          onChange={(yearId) => set({ year: yearId, sel: undefined, grade: undefined })}
          hue="gold"
          labels={{ label: k('year.label'), current: k('year.current'), closed: k('year.closed'), change: (y, state) => k('year.change', { year: y, state }) }}
        />
      )}
      <span><b className="font-semibold text-[rgb(var(--text-primary))]">{k('title')}</b>{year ? ` · ${k('year.for', { year: year.name })}` : ''}</span>
      <span className="flex-1" />
      <button type="button" className={buttonVariants()} onClick={() => setForm({})}>
        <Plus className="h-4 w-4" aria-hidden="true" />
        {k('newFee')}
      </button>
    </>
  )

  return (
    <div className="flex flex-col gap-5 p-6">
      <h1 className="sr-only">{k('title')}</h1>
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
        <SearchPill className="w-72" value={search.q ?? ''} onChange={(q) => set({ q: q || undefined, sel: undefined, flag: undefined })} placeholder={k('toolbar.search')} />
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
        <Tabs
          variant="segmented"
          aria-label={k('toolbar.view')}
          value={search.view ?? 'list'}
          onChange={(v) => set({ view: v === 'sheet' ? 'sheet' : undefined, sel: undefined })}
          tabs={[{ id: 'list', label: k('toolbar.byFee') }, { id: 'sheet', label: k('toolbar.sheet') }]}
        />
      </div>

      {search.view === 'sheet' ? (
        ready ? (
          <FeesSheet view={view} grades={gradeCodes} per={per} onPer={(p) => set({ per: p === 'year' ? undefined : p })} gradeLabel={gradeLabel} money={money} selectedGrade={search.grade} onPrint={printSheet} />
        ) : (
          <p role="status" className="px-1 text-sm text-[rgb(var(--text-secondary))]">{k('empty.loading')}</p>
        )
      ) : (
      <>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label={k('chips.label')} className="flex flex-wrap gap-2">
          {FEE_CHIPS.map((c) => {
            const on = !searching && !search.flag && chip === c
            return (
              <button key={c} type="button" aria-pressed={on} className={cn(CHIP, on ? CHIP_ON : CHIP_OFF)} onClick={() => set({ chip: c === 'in_use' ? undefined : c, flag: undefined, q: undefined, sel: undefined })}>
                {k(`chips.${c}`)} <b className="font-semibold tabular-nums opacity-80">{ready ? view.chips[c] : '—'}</b>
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
            short={short}
            gradeLabel={gradeLabel}
            selectedId={search.sel}
            compact={!!selected}
            onOpen={(row) => set({ sel: row.fee.id })}
            emptyText={view.all.length === 0 ? k('empty.none', { year: year?.name ?? '' }) : k('empty.filtered')}
            onClear={filtered ? () => set({ q: undefined, flag: undefined, grade: undefined, type: undefined, chip: 'all' }) : undefined}
          />
          {selected && (
            <div className="xl:sticky xl:top-4">
              <FeeQuickLook
                key={selected.fee.id}
                row={selected}
                schoolId={schoolId}
                grades={gradeCodes}
                agreements={agreementsFor(selected)}
                calendar={calendar}
                lang={lang}
                money={money}
                gradeLabel={gradeLabel}
                onClose={() => set({ sel: undefined })}
                returnFocus={() => focusRow(selected.fee.id)}
                onAction={(a) => (a === 'edit' ? setForm({ fee: selected.fee }) : setAction({ row: selected, action: a }))}
              />
            </div>
          )}
        </div>
      )}
      </>
      )}

      {form && (
        <FeeStructureForm
          feeStructure={form.fee}
          academicYears={formYears}
          gradeOptions={form.fee?.gradeLevels?.length ? [...new Set([...gradeCodes, ...form.fee.gradeLevels])] : gradeCodes}
          onSubmit={save}
          onClose={() => setForm(null)}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
          currency={settings.currency}
          calendarSystem={settings.calendarSystem}
          enableDualDateDisplay={settings.enableDualDateDisplay}
        />
      )}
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
    </div>
  )
}
