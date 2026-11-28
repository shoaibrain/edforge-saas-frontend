/**
 * Marks (plan §5.3.5): one paper and one grade at a time, 50 students a page
 * (the school's enrolments are never drained). Saved marks come from the
 * exam's scores read to the end (R3); inputs wait for that read. Just before
 * saving, the scores are read again and rows someone else saved meanwhile are
 * left out and flagged. New marks go by bulk (one correlationId per chunk,
 * reused on retry), changed single-part marks by PATCH; a changed saved
 * Theory/Practical mark waits on the backend (B10). Writes are offered only
 * while the exam is In progress, to people who may enter that paper.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { EnrollmentResponseDto, ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { AlertChip, Avatar, ChipsDivider, ChipsShowing, CursorPager, FilterChips, InlineAlert, ListKey, PillSelect, SearchPill, SegmentedControl, cn } from '@edforge/ui'
import { usePermission } from '@edforge/abac'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../hooks/useExamDetail'
import { useExamRosterPage } from '../../../hooks/useExamRosterPage'
import { useSaveMarks } from '../../../hooks/useExamScores'
import { useBulkSectionRosters, useSections, flattenSectionPages } from '../../../hooks/useSections'
import { useDebounce } from '../../../hooks/useDebounce'
import { changedByOthers, dirtyRows, editFromSaved, markRowState, markSheetDiff, type MarkEdit, type MarkPaper, type SavedScore } from '../../../lib/exams/marks'
import type { ExamAbilities } from '../../../lib/exams/abilities'
import type { ExamDetailSearch } from '../../../lib/exams/search'
import { useAcademicsI18n } from '../../../lib/i18n'

export interface MarksTabProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  data: ExamDetailData
  abilities: ExamAbilities
  mine: ReadonlySet<string> | null
  search: ExamDetailSearch
  set: (patch: Partial<ExamDetailSearch>) => void
}

type Chip = 'all' | 'todo' | 'done' | 'below'

const toPaper = (p: ExamCourseResponseDto): MarkPaper => ({ examCourseId: p.examCourseId, maxMarks: p.maxMarks, passingMarks: p.passingMarks, components: p.components })

export function MarksTab({ ctx, exam, data, abilities, mine, search, set }: MarksTabProps) {
  const { t, formatNumber } = useAcademicsI18n()
  const k = (key: string, o?: Record<string, unknown>) => t(`examModule.marks.${key}`, o)
  const canRoster = usePermission('view', 'enrollment', ctx.schoolId)
  const grades = exam.gradeLevels ?? []
  const papers = useMemo(() => [...data.papers].sort((a, b) => Number(mine ? !mine.has(a.courseId) : 0) - Number(mine ? !mine.has(b.courseId) : 0)), [data.papers, mine])
  const paper = papers.find((p) => p.examCourseId === search.paper) ?? papers[0]
  const courseGrades = data.courses.find((c) => c.courseId === paper?.courseId)?.gradeLevels
  const paperGrades = courseGrades ? grades.filter((g) => courseGrades.includes(g)) : grades
  const grade = search.grade && paperGrades.includes(search.grade) ? search.grade : paperGrades[0] ?? ''

  const [q, setQ] = useState('')
  const debounced = useDebounce(q, 300)
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const cursor = cursors[cursors.length - 1]
  const [chip, setChip] = useState<Chip>('all')
  const [edits, setEdits] = useState<Record<string, MarkEdit>>({})
  const [guard, setGuard] = useState(false)
  const [othersChanged, setOthersChanged] = useState<string[]>([])
  const seededFrom = useRef<string>('')
  const tableRef = useRef<HTMLTableElement>(null)

  const roster = useExamRosterPage({ schoolId: ctx.schoolId, yearId: exam.academicYearId, grade, search: debounced, cursor, enabled: canRoster && !!paper })
  const sectionsQuery = useSections({ schoolId: ctx.schoolId, filters: { courseId: paper?.courseId, academicYearId: exam.academicYearId }, enabled: !!paper })
  const sections = useMemo(() => flattenSectionPages(sectionsQuery.data), [sectionsQuery.data])
  const rosters = useBulkSectionRosters(sections.map((s) => s.sectionId), ctx.schoolId)
  const inSection = useMemo(() => {
    const m = new Map<string, { sectionId: string; section: string; roll?: string }>()
    rosters.forEach((r, i) => {
      const s = sections[i]
      for (const st of r.data?.students ?? []) if (s) m.set(st.studentId, { sectionId: s.sectionId, section: s.sectionNumber ?? s.sectionName ?? '', roll: (st as { rollNumber?: string }).rollNumber })
    })
    return m
  }, [rosters, sections])
  const rostersLoaded = rosters.every((r) => !r.isLoading)

  const mp = paper ? toPaper(paper) : null
  const saved = useMemo<Map<string, SavedScore>>(() => (paper ? (data.scores.data?.byPaper.get(paper.examCourseId) as Map<string, SavedScore> | undefined) ?? new Map() : new Map()), [paper, data.scores.data])
  const rows: EnrollmentResponseDto[] = useMemo(() => {
    const all = roster.data?.items ?? []
    return search.section ? all.filter((e) => inSection.get(e.studentId)?.sectionId === search.section) : all
  }, [roster.data, search.section, inSection])

  // Seed from saved marks when the paper or page changes; after a save, rows
  // the operator has not touched take the new saved value.
  const seedKey = `${paper?.examCourseId}|${grade}|${cursor ?? ''}|${debounced}`
  useEffect(() => {
    if (!mp || !data.scores.isComplete) return
    const fresh = seededFrom.current !== seedKey
    setEdits((cur) => {
      const dirty = fresh ? new Set<string>() : new Set(dirtyRows(cur, saved, mp))
      const next: Record<string, MarkEdit> = {}
      for (const e of rows) next[e.enrollmentId] = dirty.has(e.enrollmentId) && cur[e.enrollmentId] ? cur[e.enrollmentId]! : editFromSaved(saved.get(e.enrollmentId), mp)
      return next
    })
    seededFrom.current = seedKey
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mp is derived from paper, which seedKey names
  }, [seedKey, rows, saved, data.scores.isComplete])

  const dirty = mp ? dirtyRows(edits, saved, mp) : []
  const writable = !!paper && abilities.enterMarks(paper.courseId) && canRoster
  const canType = writable && data.scores.isComplete
  const { save, saving } = useSaveMarks(exam.examId, exam.schoolId)

  const guarded = (patch: () => void) => {
    if (dirty.length > 0) {
      setGuard(true)
      return
    }
    setGuard(false)
    patch()
  }

  const evals = rows.map((e) => ({ e, row: mp ? markRowState(edits[e.enrollmentId], mp) : null }))
  const counts = {
    all: rows.length,
    todo: evals.filter((x) => x.row?.state === 'notMarked').length,
    done: evals.filter((x) => x.row && x.row.state !== 'notMarked').length,
    below: evals.filter((x) => x.row?.state === 'belowPart').length,
  }
  const shown = evals.filter((x) => chip === 'all' || (chip === 'todo' ? x.row?.state === 'notMarked' : chip === 'done' ? x.row && x.row.state !== 'notMarked' : x.row?.state === 'belowPart'))
  const diff = mp ? markSheetDiff(Object.fromEntries(dirty.map((id) => [id, edits[id]!])), saved, mp) : null

  const onSave = async () => {
    if (!mp || !paper || !diff || diff.invalid.length) return
    const reread = await data.scores.refetch()
    const after = (reread.data?.byPaper.get(paper.examCourseId) as Map<string, SavedScore> | undefined) ?? new Map()
    const moved = changedByOthers(saved, after, dirty)
    setOthersChanged(moved)
    const keep = new Set(dirty.filter((id) => !moved.includes(id)))
    const d = markSheetDiff(Object.fromEntries([...keep].map((id) => [id, edits[id]!])), after, mp)
    if (d.creates.length + d.patches.length === 0) return
    await save({ examCourseId: paper.examCourseId, creates: d.creates, patches: d.patches })
  }

  const onCellKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const target = e.currentTarget
    const col = target.dataset.col
    const rowIdx = Number(target.dataset.row)
    const next = tableRef.current?.querySelector<HTMLInputElement>(`input[data-col="${col}"][data-row="${rowIdx + 1}"]`)
    next?.focus()
  }

  if (data.papers.length === 0) return <InlineAlert variant="info">{k('noPapers')}</InlineAlert>
  if (!paper || !mp) return null

  const lock =
    exam.status === 'draft' || exam.status === 'scheduled'
      ? k('lockBefore')
      : exam.status === 'closed' || exam.status === 'published'
        ? k('lockAfter', { status: t(`examModule.status.${exam.status}`) })
        : !abilities.enterMarks(paper.courseId) && mine && !mine.has(paper.courseId)
          ? k('lockNotYours', { grades: paperGrades.join(', ') })
          : null
  const parts = paper.components?.length ? paper.components : null
  const myPapers = mine ? papers.filter((p) => mine.has(p.courseId)).map((p) => p.courseName).join(', ') : null
  const notInSection = sections.length > 0 && rostersLoaded ? rows.filter((e) => !inSection.has(e.studentId)).length : 0

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-64" value={q} onChange={(v) => guarded(() => { setQ(v); setCursors([undefined]) })} placeholder={k('search')} label={k('searchLabel')} />
        <PillSelect
          label={k('subject')}
          value={paper.examCourseId}
          options={papers.map((p) => ({ value: p.examCourseId, label: mine?.has(p.courseId) ? k('yours', { name: p.courseName ?? '' }) : p.courseName ?? p.courseCode ?? '—' }))}
          active
          onChange={(v) => guarded(() => { set({ paper: v, section: undefined }); setCursors([undefined]); setChip('all') })}
        />
        {sections.length > 0 && (
          <PillSelect
            label={k('section')}
            value={search.section ?? ''}
            options={[{ value: '', label: k('allSections') }, ...sections.map((s) => ({ value: s.sectionId, label: s.sectionName ?? s.sectionNumber ?? '' }))]}
            active={!!search.section}
            onChange={(v) => guarded(() => set({ section: v || undefined }))}
          />
        )}
        <span className="flex-1" />
        {paperGrades.length > 1 && (
          <SegmentedControl
            aria-label={k('grade')}
            value={grade}
            onChange={(g) => guarded(() => { set({ grade: g, section: undefined }); setCursors([undefined]) })}
            tabs={paperGrades.map((g) => ({ id: g, label: ctx.gradeLabel(g) }))}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FilterChips
          label={k('chips.label')}
          chips={(['all', 'todo', 'done'] as const).map((id) => ({ id, label: k(`chips.${id}`), count: counts[id], pressed: chip === id }))}
          onPick={(id) => setChip(id as Chip)}
        />
        <ChipsDivider />
        <AlertChip label={k('chips.below')} count={counts.below} pressed={chip === 'below'} onClick={() => setChip(chip === 'below' ? 'all' : 'below')} />
        <ChipsShowing>{parts ? k('schemeSplit', { parts: parts.map((p) => `${p.label ?? p.code} ${p.fullMarks}`).join(' + ') }) : k('schemeSingle', { full: paper.maxMarks, pass: paper.passingMarks })}</ChipsShowing>
      </div>
      <ListKey items={[mine ? k('keyYours', { list: myPapers || '—' }) : k('keyAll', { count: papers.length }), k('keyBlank')]} />

      {lock && <InlineAlert variant="info">{lock}</InlineAlert>}
      {!canRoster && <InlineAlert variant="info" title={k('noRosterTitle')}>{k('noRosterBody')}</InlineAlert>}
      {guard && dirty.length > 0 && (
        <InlineAlert variant="warning" role="alert">
          {k('switchGuard', { count: dirty.length, subject: paper.courseName ?? '' })}
        </InlineAlert>
      )}
      {othersChanged.length > 0 && <InlineAlert variant="warning" role="alert">{k('othersChanged', { count: othersChanged.length })}</InlineAlert>}
      {diff && diff.blocked.length > 0 && <InlineAlert variant="warning">{t('examModule.marks.blockedEdits', { count: diff.blocked.length })}</InlineAlert>}
      {notInSection > 0 && <InlineAlert variant="info">{k('notInSection', { count: notInSection })}</InlineAlert>}

      {canRoster && (
        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
          <div className="overflow-x-auto">
            <table ref={tableRef} className="w-full text-sm">
              <thead className="bg-[rgb(var(--background-primary))]">
                <tr>
                  <th scope="col" className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{k('student')}</th>
                  {(parts ?? [{ code: 'ALL', label: k('mark'), fullMarks: paper.maxMarks, passMarks: paper.passingMarks }]).map((p) => (
                    <th key={p.code} scope="col" className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">
                      {p.label ?? p.code}
                    </th>
                  ))}
                  {parts && <th scope="col" className="px-3 py-2.5 text-right text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{k('total')}</th>}
                  <th scope="col" className="px-3 py-2.5 text-left text-xs font-bold uppercase tracking-wide text-[rgb(var(--text-tertiary))]">{k('result')}</th>
                </tr>
              </thead>
              <tbody>
                {roster.isLoading && (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[rgb(var(--text-secondary))]" role="status">{k('loadingRoster')}</td>
                  </tr>
                )}
                {!roster.isLoading && shown.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-6 text-center text-[rgb(var(--text-secondary))]">{rows.length === 0 ? k('noStudents') : k('noneMatch')}</td>
                  </tr>
                )}
                {shown.map(({ e, row }, i) => {
                  const name = e.studentName || t('common.student')
                  const sec = inSection.get(e.studentId)
                  const edit = edits[e.enrollmentId] ?? {}
                  const flagged = othersChanged.includes(e.enrollmentId)
                  return (
                    <tr key={e.enrollmentId} className="border-t border-[rgb(var(--border-secondary))]">
                      <td className="px-3 py-2.5">
                        <span className="flex items-center gap-2.5">
                          <Avatar name={name} size="sm" />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold text-[rgb(var(--text-primary))]">{name}</span>
                            <span className="block text-xs text-[rgb(var(--text-secondary))]">
                              {ctx.gradeLabel(e.gradeLevel)}
                              {search.section && sec ? ` · ${k('sectionRoll', { section: sec.section, roll: sec.roll ?? '—' })}` : ''}
                            </span>
                            {sections.length > 0 && rostersLoaded && !sec && <span className="block text-xs font-semibold text-[rgb(var(--state-warning-fg))]">{k('notInSectionRow')}</span>}
                            {flagged && <span className="block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{k('changedByOther')}</span>}
                          </span>
                        </span>
                      </td>
                      {(parts ?? [{ code: '', label: '', fullMarks: paper.maxMarks, passMarks: paper.passingMarks }]).map((p, j) => {
                        const value = parts ? (edit.components?.[p.code] ?? '') : (edit.text ?? '')
                        const bad = parts ? row?.badParts.includes(p.code) : row?.state === 'invalid'
                        return (
                          <td key={p.code || 'all'} className="px-3 py-2.5">
                            <span className="inline-flex items-center gap-1">
                              <input
                                type="text"
                                inputMode="numeric"
                                data-col={j}
                                data-row={i}
                                value={value}
                                disabled={!canType}
                                onKeyDown={onCellKey}
                                aria-label={k('cellAria', { part: parts ? (p.label ?? p.code) : k('mark'), name, full: p.fullMarks })}
                                aria-invalid={bad || undefined}
                                onChange={(ev) => {
                                  const v = ev.target.value
                                  setGuard(false)
                                  setEdits((cur) => ({ ...cur, [e.enrollmentId]: parts ? { components: { ...(cur[e.enrollmentId]?.components ?? {}), [p.code]: v } } : { text: v } }))
                                }}
                                className={cn(
                                  'h-9 w-16 rounded-lg border bg-[rgb(var(--background-primary))] px-2 text-right tabular-nums text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:opacity-60',
                                  bad ? 'border-[rgb(var(--state-danger-border))]' : 'border-[rgb(var(--border-secondary))]',
                                )}
                              />
                              <span className="text-xs text-[rgb(var(--text-tertiary))]">/ {p.fullMarks}</span>
                            </span>
                            {bad && <span className="block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{k('max', { full: p.fullMarks })}</span>}
                          </td>
                        )
                      })}
                      {parts && <td className="px-3 py-2.5 text-right tabular-nums">{row?.total ?? '—'} / {paper.maxMarks}</td>}
                      <td className="px-3 py-2.5">
                        <span
                          className={cn(
                            'inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold',
                            row?.state === 'passed' ? 'bg-[rgb(var(--crayon-teal-soft))] text-[rgb(var(--crayon-teal-ink))]' : row?.state === 'belowPart' ? 'bg-[rgb(var(--crayon-gold-soft))] text-[rgb(var(--crayon-gold-ink))]' : row?.state === 'invalid' || row?.state === 'incomplete' ? 'bg-[rgb(var(--crayon-red-soft))] text-[rgb(var(--crayon-red-ink))]' : 'bg-[rgb(var(--background-tertiary))] text-[rgb(var(--text-secondary))]',
                          )}
                        >
                          {k(`state.${parts && row?.state === 'passed' ? 'passedParts' : row?.state ?? 'notMarked'}`)}
                        </span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-secondary))] px-4 py-3 text-sm">
            <span className="text-[rgb(var(--text-secondary))]" aria-live="polite">
              {!canType
                ? writable && !data.scores.isComplete
                  ? data.scores.isError ? k('loadFailed') : k('loadingSaved')
                  : k('readOnly')
                : diff && diff.invalid.length
                  ? <span className="font-semibold text-[rgb(var(--state-danger-fg))]">{k('fixRed')}</span>
                  : dirty.length
                    ? k('unsaved', { count: dirty.length })
                    : k('allSaved')}
            </span>
            {canType && <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('hint')}</span>}
            <span className="flex-1" />
            <CursorPager
              hasPrev={cursors.length > 1}
              hasNext={!!roster.data?.next}
              onPrev={() => guarded(() => setCursors((c) => c.slice(0, -1)))}
              onNext={() => guarded(() => setCursors((c) => [...c, roster.data?.next]))}
              labels={{ previous: k('prev'), next: k('next'), nav: k('pages') }}
            />
            {canType && (
              <>
                <button type="button" disabled={!dirty.length || saving} onClick={() => { setEdits(Object.fromEntries(rows.map((e) => [e.enrollmentId, editFromSaved(saved.get(e.enrollmentId), mp)]))); setGuard(false) }} className="h-10 rounded-xl border border-[rgb(var(--border-primary))] px-4 font-semibold text-[rgb(var(--text-primary))] disabled:opacity-50">
                  {k('discard')}
                </button>
                <button type="button" disabled={!dirty.length || saving || !!diff?.invalid.length} aria-busy={saving || undefined} onClick={() => void onSave()} className="h-10 rounded-xl bg-[rgb(var(--action-primary-bg))] px-4 font-semibold text-[rgb(var(--action-primary-fg))] disabled:opacity-50">
                  {saving ? k('saving') : k('save')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
      <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('total2', { marked: formatNumber(saved.size) })}</p>
    </div>
  )
}
