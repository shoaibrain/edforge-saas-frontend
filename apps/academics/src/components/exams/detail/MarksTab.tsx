/**
 * Marks (plan §5.3.5): one paper and one grade at a time, 50 students a page.
 * The sheet's rules live in marks/useMarkSheet. Tablets and desktops get the
 * table; phones get one student per row with a number field, Next above the
 * keyboard and a draft kept on the device (marks/PhoneMarkEntry).
 */
import { useEffect, useId, useRef, type KeyboardEvent } from 'react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import {
  AlertChip,
  Avatar,
  Checkbox,
  ChipsDivider,
  ChipsShowing,
  CursorPager,
  FilterChips,
  InlineAlert,
  ListKey,
  PillSelect,
  SearchPill,
  SegmentedControl,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  cn,
  useIsPhone,
} from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../hooks/useExamDetail'
import type { ExamAbilities } from '../../../lib/exams/abilities'
import type { ExamDetailSearch } from '../../../lib/exams/search'
import { useAcademicsI18n } from '../../../lib/i18n'
import { markSavedLine } from './marks/saved-line'
import { MarkSaveNotes } from './marks/MarkSaveNotes'
import { useMarkSheet, type MarkSheet } from './marks/useMarkSheet'
import { PhoneMarkEntry } from './marks/PhoneMarkEntry'
import { RESULT_TONE } from './marks/result-tone'

export interface MarksTabProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  data: ExamDetailData
  abilities: ExamAbilities
  mine: ReadonlySet<string> | null
  search: ExamDetailSearch
  set: (patch: Partial<ExamDetailSearch>) => void
  /** Phones only: leaves mark entry for the exam's overview. */
  onBack?: () => void
}

export function MarksTab(props: MarksTabProps) {
  const isPhone = useIsPhone()
  const sheet = useMarkSheet({ ...props, keepDraft: isPhone })
  if (props.data.papers.length === 0) return <InlineAlert variant="info">{sheet.k('noPapers')}</InlineAlert>
  if (!sheet.paper || !sheet.mp) return null
  return isPhone ? (
    <PhoneMarkEntry ctx={props.ctx} exam={props.exam} mine={props.mine} sheet={sheet} onBack={props.onBack} />
  ) : (
    <DesktopMarks ctx={props.ctx} data={props.data} search={props.search} mine={props.mine} sheet={sheet} />
  )
}

function DesktopMarks({ ctx, data, search, mine, sheet }: { ctx: ExamsContext; data: ExamDetailData; search: ExamDetailSearch; mine: ReadonlySet<string> | null; sheet: MarkSheet }) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const tableRef = useRef<HTMLTableElement>(null)
  const ids = useId()
  // Set by Previous and Next: the pager drops focus while the page loads, so the new page's first box takes it.
  const paged = useRef(false)
  const { k, paper, mp, parts, papers, sections, rows, shown, edits, counts, chip, setChip, guarded, set, inSection, rostersLoaded, othersChanged, canType, writable, diff, dirty, saving, cursors, setCursors, roster, saved } = sheet
  const rosterLoading = !!sheet.roster.isLoading
  const page = sheet.cursors.length
  useEffect(() => {
    if (!paged.current || rosterLoading) return
    paged.current = false
    const table = tableRef.current
    const box = table?.querySelector<HTMLInputElement>('input[data-row="0"]:not(:disabled)')
    if (box) box.focus()
    else table?.focus()
  }, [page, rosterLoading])
  if (!paper || !mp) return null
  const cols = (parts ? parts.length + 1 : 1) + 3

  const onCellKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const target = e.currentTarget
    const next = tableRef.current?.querySelector<HTMLInputElement>(`input[data-col="${target.dataset.col}"][data-row="${Number(target.dataset.row) + 1}"]`)
    next?.focus()
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchPill className="w-64" value={sheet.q} onChange={(v) => guarded(() => { sheet.setQ(v); setCursors([undefined]) })} placeholder={k('search')} label={k('searchLabel')} />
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
        {sheet.paperGrades.length > 1 && (
          <SegmentedControl
            aria-label={k('grade')}
            value={sheet.grade}
            onChange={(g) => guarded(() => { set({ grade: g, section: undefined }); setCursors([undefined]) })}
            tabs={sheet.paperGrades.map((g) => ({ id: g, label: ctx.gradeLabel(g) }))}
          />
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FilterChips
          label={k('chips.label')}
          chips={(['all', 'todo', 'done'] as const).map((id) => ({ id, label: k(`chips.${id}`), count: counts[id], pressed: chip === id }))}
          onPick={(id) => setChip(id as typeof chip)}
        />
        <ChipsDivider />
        <AlertChip label={k('chips.below')} count={counts.below} pressed={chip === 'below'} onClick={() => setChip(chip === 'below' ? 'all' : 'below')} />
        <ChipsShowing>{parts ? k('schemeSplit', { parts: parts.map((p) => `${p.label ?? p.code} ${p.fullMarks}`).join(' + ') }) : k('schemeSingle', { full: paper.maxMarks, pass: paper.passingMarks })}</ChipsShowing>
      </div>
      <ListKey items={[mine ? k('keyYours', { list: sheet.myPapers || '—' }) : k('keyAll', { count: papers.length }), k('keyBlank'), k('keyNotTaking')]} />

      {sheet.lock && <InlineAlert variant="info">{sheet.lock}</InlineAlert>}
      {!sheet.canRoster && <InlineAlert variant="info" title={k('noRosterTitle')}>{k('noRosterBody')}</InlineAlert>}
      {sheet.guard && dirty.length > 0 && (
        <InlineAlert variant="warning" role="alert">
          {k('switchGuard', { count: dirty.length, subject: paper.courseName ?? '' })}
        </InlineAlert>
      )}
      {othersChanged.length > 0 && <InlineAlert variant="warning" role="alert">{k('othersChanged', { count: othersChanged.length })}</InlineAlert>}
      <MarkSaveNotes saveFailed={sheet.saveFailed} />
      {sheet.notInSection > 0 && <InlineAlert variant="info">{k('notInSection', { count: sheet.notInSection })}</InlineAlert>}

      {sheet.canRoster && (
        <div className="overflow-hidden rounded-2xl border border-[rgb(var(--border-primary)/0.3)] bg-[rgb(var(--background-secondary))]">
          <Table ref={tableRef} tabIndex={-1}>
            <TableHeader className="bg-[rgb(var(--background-primary))]">
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col" className="h-auto px-3 py-2.5 text-xs font-bold">{k('student')}</TableHead>
                {(parts ?? [{ code: 'ALL', label: k('mark'), fullMarks: paper.maxMarks, passMarks: paper.passingMarks }]).map((p) => (
                  <TableHead key={p.code} scope="col" className="h-auto px-3 py-2.5 text-xs font-bold">
                    {p.label ?? p.code}
                  </TableHead>
                ))}
                {parts && <TableHead scope="col" className="h-auto px-3 py-2.5 text-right text-xs font-bold">{k('total')}</TableHead>}
                <TableHead scope="col" className="h-auto px-3 py-2.5 text-xs font-bold">{k('notTaking')}</TableHead>
                <TableHead scope="col" className="h-auto px-3 py-2.5 text-xs font-bold">{k('result')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roster.isLoading && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={cols} className="px-3 py-6 text-center text-[rgb(var(--text-secondary))]" role="status">{k('loadingRoster')}</TableCell>
                </TableRow>
              )}
              {!roster.isLoading && shown.length === 0 && (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={cols} className="px-3 py-6 text-center text-[rgb(var(--text-secondary))]">{rows.length === 0 ? k('noStudents') : k('noneMatch')}</TableCell>
                </TableRow>
              )}
              {shown.map(({ e, row }, i) => {
                const name = e.studentName || t('common.student')
                const sec = inSection.get(e.studentId)
                const edit = edits[e.enrollmentId] ?? {}
                const flagged = othersChanged.includes(e.enrollmentId)
                const notTaking = row?.state === 'notTaking'
                return (
                  <TableRow key={e.enrollmentId} className="hover:bg-transparent">
                    <TableCell className="px-3 py-2.5">
                      <span className="flex items-center gap-2.5">
                        <Avatar decorative name={name} src={personPicture('student', e.studentId)} size="sm" />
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
                    </TableCell>
                    {(parts ?? [{ code: '', label: '', fullMarks: paper.maxMarks, passMarks: paper.passingMarks }]).map((p, j) => {
                      const value = parts ? (edit.components?.[p.code] ?? '') : (edit.text ?? '')
                      const bad = parts ? row?.badParts.includes(p.code) : row?.state === 'invalid'
                      return (
                        <TableCell key={p.code || 'all'} className="px-3 py-2.5">
                          <span className="inline-flex items-center gap-1">
                            {/* eslint-disable-next-line edforge-design-system/prefer-ui-form-controls -- a score cell in a dense table: the shared field's frame and label don't fit a cell */}
                            <input
                              type="text"
                              inputMode="numeric"
                              data-col={j}
                              data-row={i}
                              value={notTaking ? '' : value}
                              disabled={!canType || notTaking}
                              onKeyDown={onCellKey}
                              aria-label={parts ? k('cellAria', { part: p.label ?? p.code, name, full: formatNumber(p.fullMarks) }) : k('cellAriaWhole', { name, full: formatNumber(p.fullMarks) })}
                              aria-invalid={bad || undefined}
                              aria-describedby={bad ? `${ids}-${e.enrollmentId}-${p.code}` : undefined}
                              onChange={(ev) => {
                                const v = ev.target.value
                                sheet.setEdit(e.enrollmentId, (cur) => (parts ? { components: { ...(cur?.components ?? {}), [p.code]: v } } : { text: v }))
                              }}
                              className={cn(
                                'h-9 w-16 rounded-lg border bg-[rgb(var(--background-primary))] px-2 text-right tabular-nums text-[rgb(var(--text-primary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))] disabled:opacity-60',
                                bad ? 'border-[rgb(var(--state-danger-border))]' : 'border-[rgb(var(--border-secondary))]',
                              )}
                            />
                            <span className="text-xs text-[rgb(var(--text-tertiary))]">/ {p.fullMarks}</span>
                          </span>
                          {bad && <span id={`${ids}-${e.enrollmentId}-${p.code}`} className="block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{k('max', { full: p.fullMarks })}</span>}
                        </TableCell>
                      )
                    })}
                    {parts && <TableCell className="px-3 py-2.5 text-right tabular-nums">{row?.total ?? '—'} / {paper.maxMarks}</TableCell>}
                    <TableCell className="px-3 py-2.5">
                      <Checkbox
                        checked={notTaking}
                        disabled={!canType}
                        aria-label={k('notTakingAria', { name, subject: paper.courseName ?? paper.courseCode ?? '' })}
                        onChange={(ev) => sheet.setNotTaking(e.enrollmentId, ev.target.checked)}
                      />
                    </TableCell>
                    <TableCell className="px-3 py-2.5">
                      <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', RESULT_TONE[row?.state ?? 'notMarked'])}>
                        {k(`state.${parts && row?.state === 'passed' ? 'passedParts' : row?.state ?? 'notMarked'}`)}
                      </span>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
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
                    : sheet.savedAt
                      ? <span className="font-semibold text-[rgb(var(--state-success-fg))]">{markSavedLine(sheet.savedAt, sheet.average, t, i18n.language, formatNumber)}</span>
                      : k('allSaved')}
            </span>
            {canType && <span className="text-xs text-[rgb(var(--text-tertiary))]">{k('hint')}</span>}
            <span className="flex-1" />
            <CursorPager
              hasPrev={cursors.length > 1}
              hasNext={!!roster.data?.next}
              onPrev={() => guarded(() => { paged.current = true; setCursors((c) => c.slice(0, -1)) })}
              onNext={() => guarded(() => { paged.current = true; setCursors((c) => [...c, roster.data?.next]) })}
              labels={{ previous: k('prev'), next: k('next'), nav: k('pages') }}
            />
            {canType && (
              <>
                <button type="button" disabled={!dirty.length || saving} onClick={sheet.discard} className="h-10 rounded-xl border border-[rgb(var(--border-primary))] px-4 font-semibold text-[rgb(var(--text-primary))] disabled:opacity-50">
                  {k('discard')}
                </button>
                <button type="button" disabled={!dirty.length || saving || !!diff?.invalid.length} aria-busy={saving || undefined} onClick={() => void sheet.onSave()} className="h-10 rounded-xl bg-[rgb(var(--tint))] px-4 font-semibold text-[rgb(var(--on-tint))] disabled:opacity-50">
                  {saving ? k('saving') : k('save')}
                </button>
              </>
            )}
          </div>
        </div>
      )}
      <p className="text-xs text-[rgb(var(--text-tertiary))]">{k('total2', { count: saved.size, value: formatNumber(saved.size) })}</p>
    </div>
  )
}
