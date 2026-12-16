/**
 * E1 Exams on a phone (/academics/exams, #717 plan §4 B4). A row opens the
 * exam; there is no quick look, table or bulk selection on a phone.
 *
 * Upright (#756 §6.2, board A3): the whole year by stage, one status per row
 * (E-2): "Ready to publish" (closed; "Publish" once its results are built),
 * "Entering marks", "Coming up" (draft and scheduled), "Published". Each row
 * is the exam and its grades over one line of what it needs or its dates
 * ("Published 12 Kartik" once the server records when; an exam entering
 * marks with its number of subjects).
 * It is the one data view (#756 §6.5): search by name, Stage and Grade
 * filters on the loaded exams, chips, and the honest empty state.
 *
 * On its side: the term in view (a picker), what needs the operator, then
 * Coming up and Done, each row with its dates, grades and status word.
 *
 * Reads: the year's exams only (S4-05). Drafts with no papers come from
 * `papersTotal` and draft cards from `resultCardsDraftCount`; no result
 * cards are read. "Ready" is closed with results built and draft cards left.
 */
import { useMemo, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Lock, Plus } from 'lucide-react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { readApiError } from '@edforge/api-client/errors'
import {
  Button,
  EmptyState,
  FilterSheet,
  GroupedList,
  ListFilterEmpty,
  ListRow,
  ListToolbar,
  MobilePageFrame,
  PickerSheet,
  decodeFilters,
  encodeFilters,
  useIsPhonePortrait,
  useListFilters,
} from '@edforge/ui'
import { useSchoolDate } from '@edforge/date-utils'
import { useExamsContext } from '../../../hooks/useExamsContext'
import { useYearExams } from '../../../hooks/useExams'
import { useExamBuckets } from '../../../hooks/useExamBuckets'
import { resultsBuilt } from '../../../lib/exams/buckets'
import { buildExamsView, type FlagKind } from '../../../lib/exams/list-view'
import { examAbilities } from '../../../lib/exams/abilities'
import { gradeListLabel } from '../../../lib/exams/grades'
import { validateExamsSearch, type ExamsSearch } from '../../../lib/exams/search'
import { useAcademicsI18n, usePhoneNumber } from '../../../lib/i18n'
import { examGroups } from '../../../lib/phone-list-filters'
import { EXAM_STAGES } from '../../../lib/exams/stages'
import { ExamStatusChip } from '../ExamStatusChip'

const DONE = new Set(['closed', 'published'])

export function PhoneExams() {
  const { t, formatNumber } = useAcademicsI18n()
  const navigate = useNavigate()
  const search = validateExamsSearch(useSearch({ strict: false }) as Record<string, unknown>)
  const set = (patch: Partial<ExamsSearch>) => void navigate({ search: ((prev: Record<string, unknown>) => ({ ...prev, ...patch })) as never, replace: true })
  const ctx = useExamsContext()
  const portrait = useIsPhonePortrait()
  const { format, formatRange } = useSchoolDate()
  const n = usePhoneNumber()
  const abilities = examAbilities({ can: ctx.perms })
  const [picking, setPicking] = useState(false)
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.phone.list.${key}`, o)

  const year = useYearExams(ctx.schoolId, ctx.academicYearId, ctx.perms.view && !!ctx.academicYearId, { progress: true })
  const exams = useMemo(() => year.data?.items ?? [], [year.data])
  // Draft-card counts come on the list items: no result cards are read (#976 QA P1-1).
  const { draftsWithoutPapers, draftCards } = useExamBuckets(exams, ctx.perms)
  // Upright the stages hold the whole year: no term picker.
  const view = useMemo(
    () =>
      buildExamsView({
        exams,
        terms: ctx.terms,
        draftsWithoutPapers,
        draftCards,
        search: { ...search, term: portrait ? 'all' : search.term, flag: undefined, chip: undefined, q: undefined, grade: undefined, type: undefined },
        today: ctx.today,
      }),
    [exams, ctx.terms, draftsWithoutPapers, draftCards, search, ctx.today, portrait],
  )

  // The desktop's grade and type narrow nothing here: every filter on a phone has a chip.
  const groups = useMemo(() => examGroups(t, exams, ctx.gradeOrder, ctx.gradeLabel), [t, exams, ctx.gradeOrder, ctx.gradeLabel])
  const value = useMemo(() => decodeFilters(search.filters), [search.filters])
  const filters = useListFilters(groups, value, (next) => set({ filters: encodeFilters(next) }))
  const q = (search.q ?? '').trim().toLowerCase()
  const searched = useMemo(() => view.rows.filter((e) => !q || e.examName.toLowerCase().includes(q)), [view.rows, q])
  const rows = filters.filter(searched)

  const needs = rows.filter((e) => view.actionIds.has(e.examId))
  const coming = rows.filter((e) => !view.actionIds.has(e.examId) && !DONE.has(e.status)).sort((a, b) => a.startDate.localeCompare(b.startDate))
  const done = rows.filter((e) => !view.actionIds.has(e.examId) && DONE.has(e.status)).sort((a, b) => b.endDate.localeCompare(a.endDate))
  const refused = !ctx.perms.view || readApiError(year.error).status === 403
  const state = ctx.yearLoading || year.isLoading ? 'loading' : year.isError && !refused ? 'error' : 'ready'

  const line = (e: ExamResponseDto) =>
    [formatRange(e.startDate, e.endDate, 'monthDay'), gradeListLabel(e.gradeLevels ?? [], ctx.gradeOrder, ctx.gradeLabel)].filter(Boolean).join(' · ')
  const open = (e: ExamResponseDto) => ({
    href: `/academics/exams/${encodeURIComponent(e.examId)}`,
    onPress: () => void navigate({ to: '/exams/$examId', params: { examId: e.examId }, search: {} as never }),
  })
  // "Marks close today" on the end date; after it, when it ended (marks are still open, #779 QA).
  const needText = (e: ExamResponseDto, flags: FlagKind[]) =>
    flags.map((f) => (f === 'live' && e.endDate < ctx.today ? k('need.liveOverdue', { date: format(e.endDate, 'monthDay') }) : k(`need.${f}`))).join(' · ')
  const row = (e: ExamResponseDto, flags?: FlagKind[]) => (
    <ListRow
      key={e.examId}
      title={e.examName}
      subtitle={flags?.length ? <span className="text-[rgb(var(--state-warning-fg))]">{needText(e, flags)}</span> : line(e)}
      // One tone per exam stage on every width (S13-01): the desktop's chip, not a grey badge.
      badge={<ExamStatusChip status={e.status} />}
      {...open(e)}
    />
  )

  // "Grade 8", "Grades 8–10", or "all grades" when it sits every grade the school teaches (or names none).
  const grades = (e: ExamResponseDto) => {
    const codes = [...new Set(e.gradeLevels ?? [])]
    if (codes.length === 0 || (ctx.gradeOrder.length > 1 && ctx.gradeOrder.every((g) => codes.includes(g)))) return t('phoneLists.exams.allGrades')
    if (codes.length === 1) return ctx.gradeLabel(codes[0]!)
    return t('phoneLists.exams.grades', { grades: gradeListLabel(codes, ctx.gradeOrder, ctx.gradeLabel) })
  }
  // One status per row: the stage is the section; a row says what it needs, else its dates.
  // A published exam says when it was published, once the server records it (#1612 B7); its dates before.
  // An exam entering marks or published adds how many subjects it has, when the list counts its papers (B7).
  const subjects = (e: ExamResponseDto) => (e.papersTotal ? t('phoneLists.exams.subjects', { count: e.papersTotal, value: n(e.papersTotal) }) : '')
  const stageRow = (e: ExamResponseDto) => {
    const flags = view.flagsOf.get(e.examId) ?? []
    const built = resultsBuilt(e)
    const failed = e.status === 'closed' && e.resultGenerationStatus === 'failed'
    const warn = (text: string) => <span className="text-[rgb(var(--state-warning-fg))]">{text}</span>
    const subtitle = built
      ? t('phoneLists.exams.resultsReady')
      : failed
        ? warn(k('need.failed'))
        : e.status === 'closed'
          ? t('phoneLists.exams.resultsPending')
          : flags.length > 0 && e.status !== 'published'
            ? <>{warn(needText(e, flags))}{e.status === 'in_progress' && subjects(e) ? ` · ${subjects(e)}` : null}</>
            : e.status === 'published'
              ? [e.publishedAt ? t('phoneLists.exams.publishedOn', { date: format(e.publishedAt, 'monthDay') }) : formatRange(e.startDate, e.endDate, 'monthDay'), subjects(e)].filter(Boolean).join(' · ')
              : e.status === 'in_progress'
                ? [formatRange(e.startDate, e.endDate, 'monthDay'), subjects(e)].filter(Boolean).join(' · ')
                : (e.status === 'draft' || e.status === 'scheduled') && e.endDate < ctx.today
                  ? warn(t('phoneLists.exams.passedOn', { range: formatRange(e.startDate, e.endDate, 'monthDay') }))
                  : formatRange(e.startDate, e.endDate, 'monthDay')
    return (
      <ListRow
        key={e.examId}
        title={t('phoneLists.exams.title', { name: e.examName, grades: grades(e) })}
        subtitle={subtitle}
        status={built ? { tone: 'info', label: t('phoneLists.exams.publish') } : undefined}
        accessory="none"
        {...open(e)}
      />
    )
  }
  // A draft or scheduled exam whose last day has passed is not coming up (#1244): it heads the list so it gets new dates or is deleted.
  const passed = (e: ExamResponseDto) => (e.status === 'draft' || e.status === 'scheduled') && e.endDate < ctx.today
  const stale = rows.filter(passed).sort((a, b) => b.endDate.localeCompare(a.endDate))
  // The same stages as the desktop list (S8-07).
  const byStage = [
    ...(stale.length > 0 ? [{ key: 'passed', label: 'phoneLists.exams.datesPassed', statuses: [] as readonly string[], rows: stale }] : []),
    ...EXAM_STAGES.map((stage) => ({
      ...stage,
      rows: rows
        .filter((e) => (stage.statuses as readonly string[]).includes(e.status) && !passed(e))
        .sort((a, b) => (stage.key === 'published' ? b.endDate.localeCompare(a.endDate) : a.startDate.localeCompare(b.startDate))),
    })),
  ].filter((stage) => stage.rows.length > 0)

  const term = view.term
  const listName = t('phoneLists.exams.list')
  const termLine = term ? `${term.name} · ${formatRange(term.startDate, term.endDate, 'monthDay')}` : k('allYear')

  return (
    <MobilePageFrame
      title={k('title')}
      chrome="root"
      state={state}
      onRetry={() => void year.refetch()}
      errorTitle={t('examModule.list.error.title')}
      trailing={
        abilities.create ? (
          <Button variant="ghost" size="icon" aria-label={t('examModule.list.create')} onClick={() => void navigate({ to: '/exams/new', search: {} as never })}>
            <Plus className="h-5 w-5" aria-hidden="true" />
          </Button>
        ) : undefined
      }
      accessory={
        <ListToolbar
          listName={listName}
          search={search.q ?? ''}
          onSearch={(next) => set({ q: next || undefined })}
          debounceMs={0}
          minChars={1}
          chips={filters.chips}
          onRemoveChip={filters.remove}
          onOpenFilters={filters.openSheet}
        />
      }
    >
      {!ctx.year ? (
        <EmptyState size="card" title={k('noYear')} />
      ) : refused ? (
        <EmptyState size="card" icon={<Lock className="h-6 w-6" aria-hidden="true" />} title={t('examModule.list.refused.title')} description={t('examModule.list.refused.body')} />
      ) : (
        <>
          {!portrait && ctx.terms.length > 0 && (
            <GroupedList aria-label={k('term')}>
              <ListRow title={k('term')} value={termLine} onPress={() => setPicking(true)} />
            </GroupedList>
          )}
          {exams.length === 0 ? (
            <EmptyState
              size="card"
              title={t('examModule.list.empty.title')}
              description={t('examModule.list.empty.body')}
              action={abilities.create ? <Button className="min-h-11" onClick={() => void navigate({ to: '/exams/plan', search: {} as never })}>{t('examModule.plan.cta')}</Button> : undefined}
            />
          ) : view.rows.length === 0 ? (
            <EmptyState size="card" title={t('examModule.list.empty.term')} />
          ) : rows.length === 0 ? (
            <ListFilterEmpty listName={listName} onClear={() => set({ q: undefined, filters: undefined })} />
          ) : portrait ? (
            byStage.map((stage) => (
              <GroupedList key={stage.key} header={t(stage.label)}>
                {stage.rows.map(stageRow)}
              </GroupedList>
            ))
          ) : (
            <>
              {needs.length > 0 && <GroupedList header={k('needs', { value: formatNumber(needs.length) })}>{needs.map((e) => row(e, view.flagsOf.get(e.examId)))}</GroupedList>}
              {coming.length > 0 && <GroupedList header={k('coming')}>{coming.map((e) => row(e))}</GroupedList>}
              {done.length > 0 && <GroupedList header={k('done')}>{done.map((e) => row(e))}</GroupedList>}
            </>
          )}
        </>
      )}
      <FilterSheet
        open={filters.open}
        onClose={filters.closeSheet}
        sections={filters.sections}
        value={filters.value}
        onApply={filters.apply}
        resultCount={(draft) => filters.filter(searched, draft).length}
      />
      <PickerSheet
        open={picking}
        onClose={() => setPicking(false)}
        title={k('term')}
        options={[{ value: 'all', label: k('allYear') }, ...ctx.terms.map((tm) => ({ value: tm.id, label: tm.name, description: formatRange(tm.startDate, tm.endDate, 'monthDay') }))]}
        value={term ? term.id : 'all'}
        onSelect={(v) => {
          setPicking(false)
          set({ term: v })
        }}
      />
    </MobilePageFrame>
  )
}
