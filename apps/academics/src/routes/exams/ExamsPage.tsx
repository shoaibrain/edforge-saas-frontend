/**
 * Exams (/academics/exams) — wave-4 list (plan §5.1, Main.dc.html), behind
 * `acadExamsList`. Route trace: shell `academicsRoute` (/academics/$) →
 * academics `examsRoute` (/exams) → `ExamsModule` switch in
 * routes/exams/index.tsx → this page.
 *
 * One band, a toolbar, the table and a quick look; every figure comes from
 * `buildExamsView` over the year's exams. Subject counts and the Marks column
 * wait for the year summary (B22); only drafts get a paper read and only
 * closed, generated exams a capped draft-card read.
 */
import { useCallback, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Lock, Plus } from 'lucide-react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import { useAcadFlag } from '@edforge/abac'
import { ConfirmSheet, EmptyState, InlineAlert, SelectionContextBar, type SelectionAction } from '@edforge/ui'
import { csvCell } from '@edforge/ui/csv'
import { formatSchoolDate } from '@edforge/date-utils'
import { NoCurrentAcademicYearEmptyState } from '../../components/common'
import { ExamsBand } from '../../components/exams/list/ExamsBand'
import { ExamsToolbar } from '../../components/exams/list/ExamsToolbar'
import { ExamsList } from '../../components/exams/list/ExamsList'
import { ExamQuickLook } from '../../components/exams/list/ExamQuickLook'
import { ExamDrawer } from '../../components/exams/ExamDrawer'
import { useExamsContext } from '../../hooks/useExamsContext'
import { useDeleteExam, useYearExams, examKeys } from '../../hooks/useExams'
import { useExamCoursesFor } from '../../hooks/useExamCourses'
import { useDraftCardCounts } from '../../hooks/useResultCards'
import { useStaffNames } from '../../hooks/useStaff'
import { buildExamsView, termOf } from '../../lib/exams/list-view'
import { validateExamsSearch, type ExamFlag, type ExamsSearch, type DetailTab } from '../../lib/exams/search'
import { examAbilities } from '../../lib/exams/abilities'
import { nextStatus } from '../../lib/exams/status'
import { downloadCsv } from '../../lib/school/classrooms'
import { transitionExamStatus, parseApiError } from '../../services/academics.service'
import { useAcademicsI18n } from '../../lib/i18n'
import { useQueryClient } from '@tanstack/react-query'

export function ExamsPage() {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.list.${key}`, o)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const search = validateExamsSearch(useSearch({ strict: false }) as Record<string, unknown>)
  const ctx = useExamsContext()
  const formOn = useAcadFlag('acadExamForm')
  const detailOn = useAcadFlag('acadExamDetail')
  const abilities = examAbilities({ can: ctx.perms })

  const set = useCallback(
    (patch: Partial<ExamsSearch>) => {
      const resetsPage = Object.keys(patch).some((key) => key !== 'page' && key !== 'sel' && key !== 'size')
      navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...(resetsPage ? { page: undefined } : {}), ...patch })) as never, replace: true })
    },
    [navigate],
  )

  const year = useYearExams(ctx.schoolId, ctx.academicYearId, ctx.perms.view && !!ctx.academicYearId)
  const exams = useMemo(() => year.data?.items ?? [], [year.data])
  const refused = !ctx.perms.view || readApiError(year.error).status === 403

  const draftIds = useMemo(() => exams.filter((e) => e.status === 'draft').map((e) => e.examId), [exams])
  const draftPapers = useExamCoursesFor(draftIds, ctx.perms.view)
  const draftsWithoutPapers = useMemo(() => new Set(draftIds.filter((id) => draftPapers.byExam.get(id)?.length === 0)), [draftIds, draftPapers.byExam])
  const readyIds = useMemo(() => exams.filter((e) => e.status === 'closed' && e.resultGenerationStatus === 'generated').map((e) => e.examId), [exams])
  const draftCards = useDraftCardCounts(readyIds, ctx.schoolId, ctx.perms.viewCards)

  const typeLabel = useCallback((type: string) => t(`examModule.types.${type}`), [t])
  const view = useMemo(
    () => buildExamsView({ exams, terms: ctx.terms, draftsWithoutPapers, draftCards, search, today: ctx.today, typeLabel }),
    [exams, ctx.terms, draftsWithoutPapers, draftCards, search, ctx.today, typeLabel],
  )

  const staffName = useStaffNames(ctx.schoolId, k('quick.someone'), ctx.perms.view)
  const selectedExam = search.sel ? exams.find((e) => e.examId === search.sel) : undefined
  const rowsRef = useRef<HTMLDivElement>(null)

  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulk, setBulk] = useState<{ open: boolean; busy: boolean; results: Record<string, 'ok' | string> }>({ open: false, busy: false, results: {} })
  const [deleting, setDeleting] = useState<ExamResponseDto | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const deleteExam = useDeleteExam()

  const openExam = (exam: ExamResponseDto, tab?: DetailTab) =>
    navigate({ to: '/exams/$examId', params: { examId: exam.examId }, search: (detailOn && tab ? { tab } : {}) as never })
  const create = () => (formOn ? navigate({ to: '/exams/new', search: {} }) : setDrawerOpen(true))

  const exportRows = () => {
    const header = [k('csv.name'), k('csv.type'), k('csv.term'), k('csv.grades'), k('csv.startBs'), k('csv.endBs'), k('csv.startAd'), k('csv.endAd'), k('csv.status')]
    const day = (d: string, calendar: string) => formatSchoolDate(d, 'numeric', { calendar, language: 'en' })
    const lines = [header, ...view.rows.map((e) => [e.examName, typeLabel(e.examType), termOf(e, ctx.terms)?.name ?? '', (e.gradeLevels ?? []).join(' | '), ctx.bs ? day(e.startDate, 'bikram_sambat') : '', ctx.bs ? day(e.endDate, 'bikram_sambat') : '', e.startDate, e.endDate, t(`examModule.status.${e.status}`)])]
    downloadCsv(lines.map((l) => l.map(csvCell).join(',')).join('\r\n') + '\r\n', `exams-${ctx.today}.csv`)
  }

  const selectedRows = view.rows.filter((e) => selected.has(e.examId))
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
    if (failed === 0) setSelected(new Set())
  }

  const selectionActions: SelectionAction[] = [
    {
      id: 'status',
      label: k('selection.changeStatus'),
      applicableIds: bulkAllowed ? selectedRows.map((e) => e.examId) : [],
      disabledReason: !abilities.transition ? k('selection.noRights') : !sameStatus ? k('selection.mixed') : k('selection.noNext'),
      onAction: () => setBulk({ open: true, busy: false, results: {} }),
    },
    { id: 'export', label: k('selection.export'), applicableIds: selectedRows.map((e) => e.examId), onAction: exportRows },
  ]

  if (!ctx.yearLoading && !ctx.year) return <div className="p-6"><NoCurrentAcademicYearEmptyState /></div>
  if (refused && !year.isLoading) {
    return (
      <div className="flex flex-col gap-5 p-6">
        <h1 className="sr-only">{k('title')}</h1>
        <EmptyState icon={<Lock className="h-6 w-6" aria-hidden="true" />} title={k('refused.title')} description={k('refused.body')} />
      </div>
    )
  }

  const showing = search.flag ? k(`showing.${search.flag}`) : view.term ? k('showing.term', { term: view.term.name }) : k('showing.year')
  const filtered = !!(search.q || search.grade || search.type || search.chip || search.flag)
  const termOptions = [{ value: 'all', label: k('toolbar.allTerms') }, ...ctx.terms.map((tm) => ({ value: tm.id, label: tm.name }))]
  const gradeOptions = [{ value: '', label: k('toolbar.all') }, ...ctx.gradeChoices.map((g) => ({ value: g.value, label: g.label }))]
  const typeOptions = [{ value: '', label: k('toolbar.all') }, ...ctx.pattern.map((p) => ({ value: p, label: typeLabel(p) }))]

  return (
    <div className="flex min-h-full flex-col gap-5 p-6">
      <h1 className="sr-only">{k('title')}</h1>
      <ExamsBand
        ctx={ctx}
        view={view}
        exams={exams}
        flag={search.flag}
        loading={year.isLoading}
        canCreate={abilities.create}
        onTerm={(term) => set({ term, flag: undefined, sel: undefined })}
        onFlag={(flag: ExamFlag) => set({ flag: search.flag === flag ? undefined : flag, chip: undefined, sel: undefined })}
        onCreate={create}
        createHref={formOn ? '/academics/exams/new' : undefined}
        onExport={exportRows}
        onOpenMarks={(e) => openExam(e, 'marks')}
      />
      {year.isError && !refused && (
        <InlineAlert variant="danger" title={k('error.title')}>
          <button type="button" className="font-semibold underline" onClick={() => year.refetch()}>
            {k('error.retry')}
          </button>
        </InlineAlert>
      )}
      {year.data && !year.data.complete && <InlineAlert variant="warning">{k('incomplete')}</InlineAlert>}
      {!year.isLoading && exams.length === 0 && !year.isError ? (
        <EmptyState
          title={k('empty.title')}
          description={k('empty.body')}
          action={
            abilities.create ? (
              <button type="button" onClick={create} className="inline-flex h-10 items-center gap-2 rounded-xl bg-[rgb(var(--action-primary-bg))] px-4 text-sm font-semibold text-[rgb(var(--action-primary-fg))]">
                <Plus className="h-4 w-4" aria-hidden="true" />
                {k('create')}
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ExamsToolbar search={search} set={set} view={view} termOptions={termOptions} gradeOptions={gradeOptions} typeOptions={typeOptions} showing={showing} bs={ctx.bs} />
          {year.isLoading && <p role="status" className="text-sm text-[rgb(var(--text-secondary))]">{k('loading')}</p>}
          <div ref={rowsRef} className={selectedExam ? 'grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_25rem]' : 'flex flex-col gap-4'}>
            <div className="flex min-w-0 flex-col gap-3">
              {!abilities.readOnly && selected.size > 0 && (
                <div className="sticky top-0 z-10">
                  <SelectionContextBar
                    selectedCount={selected.size}
                    totalCount={view.rows.length}
                    onClear={() => setSelected(new Set())}
                    onSelectAll={() => setSelected(new Set(view.rows.map((e) => e.examId)))}
                    actions={selectionActions}
                    aria-label={k('selection.label')}
                    labels={{
                      selected: (count) => k('selection.selected', { count, value: formatNumber(count), note: sameStatus && selectedRows[0] ? k('selection.allStatus', { status: t(`examModule.status.${selectedRows[0].status}`) }) : k('selection.mixed') }),
                      selectAll: (total) => k('selection.selectAllN', { count: total }),
                      clear: k('selection.clear'),
                    }}
                  />
                </div>
              )}
              <ExamsList
                ctx={ctx}
                rows={view.rows}
                grouped={search.group === 'grade'}
                flagsOf={view.flagsOf}
                draftsWithoutPapers={draftsWithoutPapers}
                readyCards={draftCards}
                selectedId={search.sel}
                onOpen={(e) => set({ sel: search.sel === e.examId ? undefined : e.examId })}
                selectable={!abilities.readOnly}
                selected={selected}
                onToggle={(id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })}
                onToggleAll={(ids, on) => setSelected((s) => { const n = new Set(s); for (const id of ids) { if (on) n.add(id); else n.delete(id) } return n })}
                page={search.page ?? 1}
                size={search.size ?? 25}
                onPage={(page) => set({ page: page === 1 ? undefined : page })}
                onSize={(size) => set({ size: size === 25 ? undefined : size, page: undefined })}
                emptyText={filtered ? k('empty.filtered') : k('empty.term')}
                onClear={filtered ? () => set({ q: undefined, grade: undefined, type: undefined, chip: undefined, flag: undefined }) : undefined}
              />
            </div>
            {selectedExam && (
              <ExamQuickLook
                ctx={ctx}
                exam={selectedExam}
                draftCards={draftCards.get(selectedExam.examId)}
                readOnly={abilities.readOnly}
                canDelete={abilities.delete && selectedExam.status === 'draft'}
                staffName={staffName}
                onClose={() => set({ sel: undefined })}
                returnFocus={() => rowsRef.current?.querySelector<HTMLElement>('tr[aria-selected="true"]')?.focus()}
                onOpen={(tab) => openExam(selectedExam, tab)}
                onDelete={() => setDeleting(selectedExam)}
              />
            )}
          </div>
        </>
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
      {!formOn && abilities.create && ctx.terms.length > 0 && ctx.pattern.length > 0 && (
        <ExamDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          schoolId={ctx.schoolId}
          academicYearId={ctx.academicYearId}
          terms={ctx.terms.map((tm) => ({ periodId: tm.id, name: tm.name }))}
          examPattern={ctx.pattern}
        />
      )}
    </div>
  )
}

export default ExamsPage
