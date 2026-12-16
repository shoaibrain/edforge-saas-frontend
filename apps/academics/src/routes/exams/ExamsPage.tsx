/**
 * Exams (/academics/exams) — wave-4 list (plan §5.1, Main.dc.html) on
 * larger screens; phones get E1 (components/exams/phone). Route trace: shell `academicsRoute` (/academics/$) →
 * academics `examsRoute` (/exams) → `ExamsModule` switch in
 * routes/exams/index.tsx → this page.
 *
 * One band, the kit's ListToolbar, the table and a quick look; every figure comes from
 * `buildExamsView` over the year's exams. The list is the kit's (S8-07): the
 * columns come from `examsListSpec`, the rows sit in their stage (Ready to
 * publish, Entering marks, Coming up, Published) or by grade, 25 a page
 * (25 / 50 / 100), the quick look is `?sel=` beside the table from 1280, the
 * checkbox selects into the floating selection bar, and loading, empty,
 * error and filtered are ListState. Subject counts and the Marks column
 * wait for the year summary (B22). Reads: the year's exams only (drafts with
 * no papers from `papersTotal`, draft cards from `resultCardsDraftCount`;
 * S4-05, #976 QA P1-1).
 */
import { useCallback, useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Download, Lock, RefreshCw } from 'lucide-react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import {
  AlertChip,
  ChipsShowing,
  ConfirmSheet,
  EmptyState,
  InlineAlert,
  ListState,
  ListToolbar,
  PageHero,
  PillSelect,
  QuickLookFrame,
  SegmentedControl,
  SelectionContextBar,
  listStateOf,
  useListSelection,
  useQuickLook,
  visibleFields,
  type SelectionAction,
} from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { formatSchoolDate } from '@edforge/date-utils'
import { NoCurrentAcademicYearEmptyState } from '../../components/common'
import { ExamsBand, ExamsHead } from '../../components/exams/list/ExamsBand'
import { ExamsList, examsInOrder } from '../../components/exams/list/ExamsList'
import { examsListSpec, tableFields } from '../../components/exams/list/examsListSpec'
import { ExamQuickLook } from '../../components/exams/list/ExamQuickLook'
import { useExamsContext } from '../../hooks/useExamsContext'
import { useDeleteExam, useYearExams, examKeys } from '../../hooks/useExams'
import { useExamBuckets } from '../../hooks/useExamBuckets'
import { useStaffNames } from '../../hooks/useStaff'
import { buildExamsView, termOf } from '../../lib/exams/list-view'
import { whenNote } from '../../lib/exams/dates'
import { validateExamsSearch, type ExamFlag, type ExamsSearch, type DetailTab } from '../../lib/exams/search'
import { examAbilities } from '../../lib/exams/abilities'
import { nextStatus } from '../../lib/exams/status'
import { downloadCsv } from '../../lib/school/classrooms'
import { transitionExamStatus, parseApiError } from '../../services/academics.service'
import { useAcademicsI18n } from '../../lib/i18n'
import { useQueryClient } from '@tanstack/react-query'

/** The status chips that add up, in the board's order. */
const STATUS_CHIPS = ['all', 'draft', 'scheduled', 'in_progress', 'closed', 'published'] as const

export function ExamsPage() {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.${key}`, o)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const search = validateExamsSearch(useSearch({ strict: false }) as Record<string, unknown>)
  const ctx = useExamsContext()
  const abilities = examAbilities({ can: ctx.perms })

  const set = useCallback(
    (patch: Partial<ExamsSearch>) => {
      const resetsPage = Object.keys(patch).some((key) => key !== 'page' && key !== 'sel' && key !== 'size')
      navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...(resetsPage ? { page: undefined } : {}), ...patch })) as never, replace: true })
    },
    [navigate],
  )

  const year = useYearExams(ctx.schoolId, ctx.academicYearId, ctx.perms.view && !!ctx.academicYearId, { progress: true })
  const exams = useMemo(() => year.data?.items ?? [], [year.data])
  const refused = !ctx.perms.view || readApiError(year.error).status === 403

  // The band, the table notes and the quick look show draft card counts.
  const { draftsWithoutPapers, draftCards } = useExamBuckets(exams, ctx.perms)

  const typeLabel = useCallback((type: string) => t(`examModule.types.${type}`), [t])
  const view = useMemo(
    () => buildExamsView({ exams, terms: ctx.terms, draftsWithoutPapers, draftCards, search, today: ctx.today, typeLabel }),
    [exams, ctx.terms, draftsWithoutPapers, draftCards, search, ctx.today, typeLabel],
  )

  const selectedExam = search.sel ? exams.find((e) => e.examId === search.sel) : undefined
  const staffName = useStaffNames(ctx.schoolId, k('quick.someone'), ctx.perms.view, [selectedExam?.createdBy, selectedExam?.updatedBy])
  const grouped = search.group === 'grade' ? 'grade' : 'stage'
  const ordered = useMemo(() => examsInOrder(view.rows, grouped, ctx.gradeOrder), [view.rows, grouped, ctx.gradeOrder])
  // A red "Ends today" or "Ended" under a date means late; say so once, only while one is on screen (verifier, 16 Dec).
  const anyLate = useMemo(() => view.rows.some((e) => { const w = whenNote(e, ctx.today); return w?.kind === 'endsToday' || w?.kind === 'ended' }), [view.rows, ctx.today])
  const size = search.size ?? 25
  const pages = Math.max(1, Math.ceil(ordered.length / size))
  const page = Math.min(search.page ?? 1, pages)
  const pageRows = useMemo(() => ordered.slice((page - 1) * size, page * size), [ordered, page, size])
  const selection = useListSelection({
    pageIds: useMemo(() => pageRows.map((e) => e.examId), [pageRows]),
    allIds: useMemo(() => ordered.map((e) => e.examId), [ordered]),
    enabled: !abilities.readOnly,
    resetKey: JSON.stringify([search.term, search.grade, search.type, search.chip, search.flag, search.q]),
  })
  const ql = useQuickLook({
    sel: search.sel,
    onSelect: (id) => set({ sel: id }),
    recordHref: (id) => `/exams/${encodeURIComponent(id)}`,
    onPush: (href) => void navigate({ to: href as never }),
  })
  const [bulk, setBulk] = useState<{ open: boolean; busy: boolean; results: Record<string, 'ok' | string> }>({ open: false, busy: false, results: {} })
  const [deleting, setDeleting] = useState<ExamResponseDto | null>(null)
  const deleteExam = useDeleteExam()

  const openExam = (exam: ExamResponseDto, tab?: DetailTab) =>
    navigate({ to: '/exams/$examId', params: { examId: exam.examId }, search: (tab ? { tab } : {}) as never })
  const create = () => navigate({ to: '/exams/new', search: {} })

  const exportRows = () => {
    const header = [k('csv.name'), k('csv.type'), k('csv.term'), k('csv.grades'), k('csv.startBs'), k('csv.endBs'), k('csv.startAd'), k('csv.endAd'), k('csv.status')]
    const day = (d: string, calendar: string) => formatSchoolDate(d, 'numeric', { calendar, language: 'en' })
    const lines = [header, ...view.rows.map((e) => [e.examName, typeLabel(e.examType), termOf(e, ctx.terms)?.name ?? '', (e.gradeLevels ?? []).join(' | '), ctx.bs ? day(e.startDate, 'bikram_sambat') : '', ctx.bs ? day(e.endDate, 'bikram_sambat') : '', e.startDate, e.endDate, t(`examModule.status.${e.status}`)])]
    downloadCsv(lines.map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n', `exams-${ctx.today}.csv`)
  }

  const selectedRows = view.rows.filter((e) => selection.isSelected(e.examId))
  const sameStatus = selectedRows.length > 0 && selectedRows.every((e) => e.status === selectedRows[0]?.status)
  const target = sameStatus && selectedRows[0] ? nextStatus(selectedRows[0].status) : null
  const bulkAllowed = abilities.transition && !!target && target !== 'published'

  const applyBulk = async () => {
    if (!target) return
    setBulk((b) => ({ ...b, busy: true }))
    const results: Record<string, 'ok' | string> = {}
    for (const e of selectedRows) {
      try {
        await transitionExamStatus(e.examId, ctx.schoolId, target)
        results[e.examId] = 'ok'
      } catch (error) {
        results[e.examId] = parseApiError(error).message
      }
      setBulk((b) => ({ ...b, results: { ...results } }))
    }
    await queryClient.invalidateQueries({ queryKey: examKeys.all })
    const failed = Object.values(results).filter((r) => r !== 'ok').length
    setBulk({ open: failed > 0, busy: false, results })
    if (failed === 0) selection.clear()
  }

  const selectionActions: SelectionAction[] = [
    {
      id: 'status',
      label: k('selection.changeStatus'),
      applicableIds: bulkAllowed ? selectedRows.map((e) => e.examId) : [],
      disabledReason: !abilities.transition ? k('selection.noRights') : !sameStatus ? k('selection.mixed') : k('selection.noNext'),
      icon: <RefreshCw className="h-4 w-4" aria-hidden="true" />,
      onAction: () => setBulk({ open: true, busy: false, results: {} }),
    },
    { id: 'export', label: k('selection.export'), icon: <Download className="h-4 w-4" aria-hidden="true" />, applicableIds: selectedRows.map((e) => e.examId), onAction: exportRows },
  ]

  const spec = useMemo(
    () =>
      examsListSpec({
        t,
        formatNumber,
        ctx,
        flagsOf: view.flagsOf,
        draftsWithoutPapers,
        readyCards: draftCards,
        rowHref: (e) => `/exams/${encodeURIComponent(e.examId)}`,
        addHref: abilities.create ? '/exams/new' : undefined,
        planHref: abilities.create && exams.length === 0 ? '/exams/plan' : undefined,
      }),
    [t, formatNumber, ctx, view.flagsOf, draftsWithoutPapers, draftCards, abilities.create, exams.length],
  )
  const columns = visibleFields(tableFields(spec), { layout: 'desktop', quickLook: !!selectedExam })
  const subField = spec.fields.find((f) => f.id === 'sub')!

  if (!ctx.yearLoading && !ctx.year) return <div className="p-6"><NoCurrentAcademicYearEmptyState /></div>
  if (refused && !year.isLoading) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <PageHero variant="page" title={k('title')} />
        <EmptyState icon={<Lock className="h-6 w-6" aria-hidden="true" />} title={k('refused.title')} description={k('refused.body')} />
      </div>
    )
  }

  const showing = search.flag ? k(`showing.${search.flag}`) : view.term ? k('showing.term', { term: view.term.name }) : k('showing.year')
  const filtered = !!(search.q || search.grade || search.type || search.chip || search.flag)
  const termOptions = [{ value: 'all', label: k('toolbar.allTerms') }, ...ctx.terms.map((tm) => ({ value: tm.id, label: tm.name }))]
  const termValue = search.term ?? view.term?.id ?? 'all'
  const gradeOptions = [{ value: '', label: k('toolbar.all') }, ...ctx.gradeChoices.map((g) => ({ value: g.value, label: g.label }))]
  const typeOptions = [{ value: '', label: k('toolbar.all') }, ...ctx.pattern.map((p) => ({ value: p, label: typeLabel(p) }))]
  // The filtered state names what narrows the list, in the words the toolbar uses.
  const cause = [
    search.flag ? k(`showing.${search.flag}`) : '',
    search.chip ? t(`examModule.status.${search.chip}`) : '',
    search.grade ? ctx.gradeLabel(search.grade) : '',
    search.type ? typeLabel(search.type) : '',
  ]
    .filter(Boolean)
    .join(' · ')
  const listState = listStateOf({ loading: year.isLoading || ctx.yearLoading, error: year.isError && !refused ? year.error ?? true : undefined, count: exams.length === 0 ? 0 : view.rows.length, filtered: exams.length > 0 && filtered })

  return (
    <div className="flex min-h-full min-w-0 flex-col gap-5 p-6 max-lg:p-4">
      <ExamsHead ctx={ctx} canCreate={abilities.create} onCreate={create} createHref="/academics/exams/new" onExport={exportRows} />
      <ExamsBand
        ctx={ctx}
        view={view}
        exams={exams}
        flag={search.flag}
        loading={year.isLoading}
        onTerm={(term) => set({ term, flag: undefined, sel: undefined })}
        onFlag={(flag: ExamFlag) => set({ flag: search.flag === flag ? undefined : flag, chip: undefined, sel: undefined })}
        onOpenMarks={(e) => openExam(e, 'marks')}
      />
      {year.data && !year.data.complete && <InlineAlert variant="warning">{k('incomplete')}</InlineAlert>}
      {exams.length > 0 && (
        // The toolbar, the chips and the key read as one block, 12 px apart, as before.
        <div className="flex flex-col gap-3">
          <ListToolbar
            layout="desktop"
            listName={t('phoneLists.exams.list')}
            placeholder={k('toolbar.search')}
            searchLabel={k('toolbar.searchLabel')}
            search={search.q ?? ''}
            onSearch={(q) => set({ q: q || undefined })}
            debounceMs={0}
            minChars={1}
            chips={[]}
            onRemoveChip={() => undefined}
            controls={
              <>
                <PillSelect label={k('toolbar.term')} value={termValue} options={termOptions} active={termValue !== 'all'} onChange={(v) => set({ term: v, flag: undefined })} />
                <PillSelect label={k('toolbar.grade')} value={search.grade ?? ''} options={gradeOptions} active={!!search.grade} onChange={(v) => set({ grade: v || undefined })} />
                <PillSelect label={k('toolbar.type')} value={search.type ?? ''} options={typeOptions} active={!!search.type} onChange={(v) => set({ type: v || undefined })} />
                <PillSelect
                  label={k('chips.label')}
                  value={search.flag ? 'all' : search.chip ?? 'all'}
                  active={!search.flag && !!search.chip}
                  options={STATUS_CHIPS.map((id) => ({ value: id, label: id === 'all' ? k('chips.all') : t(`examModule.status.${id}`), count: formatNumber(view.chips[id]) }))}
                  onChange={(id) => set({ chip: id === 'all' ? undefined : (id as ExamsSearch['chip']), flag: undefined })}
                />
              </>
            }
            end={
              <>
                <PillSelect
                  label={k('toolbar.sort')}
                  value={search.sort ?? 'soonest'}
                  options={[
                    { value: 'soonest', label: k('toolbar.sortSoonest') },
                    { value: 'latest', label: k('toolbar.sortLatest') },
                    { value: 'name', label: k('toolbar.sortName') },
                  ]}
                  onChange={(v) => set({ sort: v === 'soonest' ? undefined : (v as ExamsSearch['sort']) })}
                />
                <SegmentedControl
                  aria-label={k('toolbar.group')}
                  value={search.group ?? 'stage'}
                  onChange={(v) => set({ group: v === 'grade' ? 'grade' : undefined })}
                  tabs={[
                    { id: 'stage', label: k('toolbar.byStage') },
                    { id: 'grade', label: k('toolbar.byGrade') },
                  ]}
                />
              </>
            }
          />
          {/* Needs action, and the showing line at the end; the status filter is in the toolbar. */}
          <div className="flex flex-wrap items-center gap-2">
            <AlertChip label={k('chips.action')} count={view.actionIds.size} pressed={search.flag === 'action'} onClick={() => set({ flag: search.flag === 'action' ? undefined : 'action', chip: undefined })} />
            <ChipsShowing>
              {showing}
              {anyLate && (
                <span className="ml-2 text-[rgb(var(--text-secondary))]">
                  <b className="font-semibold text-[rgb(var(--state-danger-fg))]">{k('key.redDate')}</b> {k('key.redDateText')}
                </span>
              )}
              {ctx.bs && <span className="ml-2 text-[rgb(var(--text-tertiary))]">{k('key.datesBs')}</span>}
            </ChipsShowing>
          </div>
        </div>
      )}
      {listState ? (
        <ListState
          state={listState}
          list={t('phoneLists.exams.list')}
          empty={exams.length === 0 ? spec.empty : { title: k('empty.term') }}
          search={search.q}
          cause={cause || undefined}
          onClearSearch={() => set({ q: undefined })}
          onShowAll={() => set({ q: undefined, grade: undefined, type: undefined, chip: undefined, flag: undefined })}
          onRetry={() => void year.refetch()}
        />
      ) : (
        <QuickLookFrame
          width={400}
          panel={
            selectedExam && (
              <ExamQuickLook
                ctx={ctx}
                exam={selectedExam}
                draftCards={draftCards.get(selectedExam.examId)}
                readOnly={abilities.readOnly}
                canDelete={abilities.delete && selectedExam.status === 'draft'}
                staffName={staffName}
                onClose={() => set({ sel: undefined })}
                returnFocus={() => document.querySelector<HTMLElement>(`[data-row-id="${CSS.escape(selectedExam.examId)}"]`)?.focus()}
                onOpen={(tab) => openExam(selectedExam, tab)}
                onDelete={() => setDeleting(selectedExam)}
              />
            )
          }
        >
          <ExamsList
            columns={columns}
            sub={subField}
            rows={ordered}
            grouped={grouped}
            gradeOrder={ctx.gradeOrder}
            gradeLabel={ctx.gradeLabel}
            openId={search.sel}
            href={ql.href}
            onOpen={ql.onOpen}
            selection={abilities.readOnly ? null : selection}
            page={page}
            size={size}
            onPage={(next) => set({ page: next === 1 ? undefined : next })}
            onSize={(next) => set({ size: next === 25 ? undefined : next, page: undefined })}
          />
        </QuickLookFrame>
      )}

      {!abilities.readOnly && (
        <SelectionContextBar
          variant="float"
          selectedCount={selection.count}
          totalCount={ordered.length}
          onClear={selection.clear}
          onSelectAll={selection.selectAll}
          actions={selectionActions}
          aria-label={k('selection.label')}
          labels={{
            selected: (count) => k('selection.selected', { count, value: formatNumber(count), note: sameStatus && selectedRows[0] ? k('selection.allStatus', { status: t(`examModule.status.${selectedRows[0].status}`) }) : k('selection.mixed') }),
            selectAll: (total) => k('selection.selectAllN', { count: total }),
            clear: k('selection.clear'),
          }}
        />
      )}

      <ConfirmSheet
        open={bulk.open}
        title={k('bulk.title', { count: selectedRows.length, status: target ? t(`examModule.status.${target}`) : '' })}
        body={
          <ul className="flex flex-col gap-1 text-left">
            {selectedRows.map((e) => (
              <li key={e.examId} className="flex justify-between gap-3">
                <span className="font-medium text-[rgb(var(--text-primary))]">{e.examName}</span>
                <span className={bulk.results[e.examId] && bulk.results[e.examId] !== 'ok' ? 'text-[rgb(var(--state-danger-fg))]' : ''}>
                  {bulk.results[e.examId] === 'ok' ? k('bulk.done') : bulk.results[e.examId] ?? (target ? `→ ${t(`examModule.status.${target}`)}` : '')}
                </span>
              </li>
            ))}
          </ul>
        }
        confirmLabel={k('bulk.cta', { count: selectedRows.length })}
        cancelLabel={t('examModule.confirm.cancel')}
        busy={bulk.busy}
        onConfirm={applyBulk}
        onCancel={() => setBulk({ open: false, busy: false, results: {} })}
      />
      <ConfirmSheet
        open={!!deleting}
        tone="danger"
        title={t('examModule.confirm.delete.title')}
        body={t('examModule.confirm.delete.body')}
        confirmLabel={t('examModule.confirm.delete.cta')}
        cancelLabel={t('examModule.confirm.cancel')}
        busy={deleteExam.isPending}
        onConfirm={() =>
          deleting &&
          deleteExam.mutate(
            { examId: deleting.examId, schoolId: ctx.schoolId },
            { onSuccess: () => { setDeleting(null); set({ sel: undefined }) } },
          )
        }
        onCancel={() => setDeleting(null)}
      />
    </div>
  )
}

export default ExamsPage
