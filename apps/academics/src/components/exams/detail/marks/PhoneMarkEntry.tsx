/**
 * Exam mark entry on a phone (#717 spec §5.3, §10.4, Marks.png): one student
 * per row with a number field, never a spreadsheet.
 *
 * - The paper, class and grade are rows that open picker sheets.
 * - To do / Done / Check segments. The rows in a segment stay put while a
 *   mark is typed, so a row never jumps away under the thumb; they refresh
 *   when the segment or the page changes.
 * - While a field has focus, a toolbar above the number pad shows "13 of 41
 *   entered", a progress bar, "Saved on this phone" and a solid Next that
 *   moves to the next student and centres that row above the keyboard.
 * - A paper split into parts (theory / practical) opens a sheet with one
 *   field per part.
 * - A student who does not take the paper (an optional subject) is marked
 *   Not taking with the row's toggle (EXM-3): no marks, no NG, and it
 *   counts as entered.
 * - Save runs the same bulk save and changed-by-others check as the desktop
 *   sheet. Unsaved marks are kept on the device until they are saved.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ExamResponseDto } from '@aibrains/shared-types'
import { Ban, ChevronDown, ChevronUp } from 'lucide-react'
import {
  Avatar,
  Button,
  GroupedList,
  InlineAlert,
  ListRow,
  MobileCardRow,
  MobilePageFrame,
  PickerSheet,
  SearchBar,
  SegmentedControl,
  StatusBadge,
  StickySaveBar,
  cn,
} from '@edforge/ui'
import { personPicture } from '@edforge/ui/avatar'
import type { ExamsContext } from '../../../../hooks/useExamsContext'
import { useAcademicsI18n } from '../../../../lib/i18n'
import { markSavedLine } from './saved-line'
import type { MarkSheet, MarkChip } from './useMarkSheet'
import { MarkPartsSheet } from './MarkPartsSheet'
import { MarkSaveNotes } from './MarkSaveNotes'
import { scrollToField } from './scroll-to-field'

type Segment = Extract<MarkChip, 'todo' | 'done' | 'check'>
const SEGMENTS: Segment[] = ['todo', 'done', 'check']
const SEARCH_FROM = 25

export interface PhoneMarkEntryProps {
  ctx: ExamsContext
  exam: ExamResponseDto
  mine: ReadonlySet<string> | null
  sheet: MarkSheet
  onBack?: () => void
}

export function PhoneMarkEntry({ ctx, exam, mine, sheet, onBack }: PhoneMarkEntryProps) {
  const { t, formatNumber, i18n } = useAcademicsI18n()
  const { k, paper, mp, parts, papers, sections, rows, evals, edits, counts, guarded, set, inSection, othersChanged, canType, diff, dirty, saving, cursors, setCursors, roster } = sheet
  const n = formatNumber
  const p = (key: string, o?: Record<string, unknown>) => t(`examModule.phone.${key}`, o)
  const [open, setOpen] = useState<null | 'paper' | 'class' | 'grade'>(null)
  const [focused, setFocused] = useState<string | null>(null)
  const [partsFor, setPartsFor] = useState<string | null>(null)
  const listRef = useRef<HTMLDivElement>(null)

  const segment: Segment = (SEGMENTS as string[]).includes(sheet.chip) ? (sheet.chip as Segment) : 'todo'
  useEffect(() => {
    if (!(SEGMENTS as string[]).includes(sheet.chip)) sheet.setChip('todo')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Which students a segment shows, fixed when the segment or the page changes.
  const rowsKey = rows.map((e) => e.enrollmentId).join(',')
  const [members, setMembers] = useState<string[] | null>(null)
  useEffect(() => {
    setMembers(sheet.shown.map((x) => x.e.enrollmentId))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refreshed when the segment, the page, the seeded marks or a save change, never while typing
  }, [segment, rowsKey, Object.keys(sheet.edits).length, sheet.saved.size])
  const byId = useMemo(() => new Map(evals.map((x) => [x.e.enrollmentId, x])), [evals])
  const visible = (members ?? sheet.shown.map((x) => x.e.enrollmentId)).map((id) => byId.get(id)).filter((x): x is (typeof evals)[number] => !!x)

  if (!paper || !mp) return null

  const classLabel = (() => {
    const id = sheet.currentSection
    const s = id ? sections.find((x) => x.sectionId === id) : undefined
    return s ? s.sectionName ?? s.sectionNumber ?? '' : ctx.gradeLabel(sheet.grade)
  })()

  const fieldFor = (id: string) => listRef.current?.querySelector<HTMLInputElement | HTMLButtonElement>(`[data-mark-for="${id}"]`)
  const move = (step: 1 | -1) => {
    const at = visible.findIndex((x) => x.e.enrollmentId === focused)
    // A Not taking row has no field to type in: Next passes over it.
    let to = at + step
    while (!parts && visible[to]?.row?.state === 'notTaking') to += step
    const next = visible[to]
    if (!next) {
      ;(document.activeElement as HTMLElement | null)?.blur()
      setFocused(null)
      return
    }
    if (parts) {
      setPartsFor(next.e.enrollmentId)
      return
    }
    const el = fieldFor(next.e.enrollmentId)
    el?.focus()
    scrollToField(el)
  }

  const pickPaper = (v: string) => guarded(() => { set({ paper: v, section: undefined }); setCursors([undefined]); sheet.setChip('todo') })
  const pickClass = (v: string) => guarded(() => set({ section: v || undefined }))
  const pickGrade = (v: string) => guarded(() => { set({ grade: v, section: undefined }); setCursors([undefined]) })

  const entered = counts.done
  const pct = counts.all > 0 ? Math.round((entered / counts.all) * 100) : 0
  const invalid = !!diff?.invalid.length
  const status = invalid
    ? { text: p('fixRed'), tone: 'danger' as const }
    : sheet.keptOnDevice
      ? { text: p('keptOnPhone'), tone: 'success' as const }
      : dirty.length > 0
        ? { text: p('notSaved'), tone: 'warning' as const }
        : saving
          ? { text: k('saving'), tone: 'neutral' as const }
          : sheet.savedAt
            ? { text: markSavedLine(sheet.savedAt, sheet.average, t, i18n.language, n), tone: 'success' as const }
            : { text: k('allSaved'), tone: 'neutral' as const }

  const toolbar = (
    <div className="sticky bottom-0 z-20 flex items-center gap-2 border-t border-[rgb(var(--border-primary)/0.15)] bg-[rgb(var(--background-secondary)/0.95)] px-4 pb-[calc(0.75rem+var(--content-safe-bottom))] pt-3 backdrop-blur">
      <div className="min-w-0 flex-1">
        <p className="m-0 text-sm text-[rgb(var(--text-secondary))]">
          <b className="font-semibold tabular-nums text-[rgb(var(--text-primary))]">{p('entered', { entered: n(entered), total: n(counts.all) })}</b>
        </p>
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[rgb(var(--background-tertiary))]" role="progressbar" aria-valuemin={0} aria-valuemax={counts.all} aria-valuenow={entered} aria-label={p('progress')}>
          <div className="h-full rounded-full bg-[rgb(var(--tint))] transition-[width] motion-reduce:transition-none" style={{ width: `${pct}%` }} />
        </div>
        <p role="status" className={cn('m-0 mt-1 text-xs', status.tone === 'danger' ? 'text-[rgb(var(--state-danger-fg))]' : status.tone === 'success' ? 'text-[rgb(var(--state-success-fg))]' : 'text-[rgb(var(--text-tertiary))]')}>{status.text}</p>
      </div>
      <Button variant="outline" size="icon" aria-label={p('previous')} onPointerDown={(e) => e.preventDefault()} onClick={() => move(-1)}>
        <ChevronUp className="h-5 w-5" aria-hidden="true" />
      </Button>
      <Button size="lg" onPointerDown={(e) => e.preventDefault()} onClick={() => move(1)}>
        {p('next')}
        <ChevronDown className="h-5 w-5" aria-hidden="true" />
      </Button>
    </div>
  )

  const saveBar = (
    <StickySaveBar
      summary={p('summary', { entered: n(entered), todo: n(counts.todo) })}
      status={status.text}
      statusTone={status.tone}
      secondary={dirty.length > 0 ? { label: k('discard'), onPress: sheet.discard } : undefined}
      primary={{
        label: dirty.length > 0 ? p('save', { count: dirty.length, value: n(dirty.length) }) : k('allSaved'),
        onPress: () => void sheet.onSave(),
        disabled: dirty.length === 0 || saving || invalid,
        busy: saving,
        busyLabel: k('saving'),
      }}
    />
  )

  const papersOptions = papers.map((p) => ({ value: p.examCourseId, label: mine?.has(p.courseId) ? k('yours', { name: p.courseName ?? '' }) : p.courseName ?? p.courseCode ?? '—' }))

  return (
    <MobilePageFrame
      // One heading per section (L-18): "{subject} marks", the exam, class and full marks below it.
      title={t('p5.marks.title', { subject: paper.courseName ?? paper.courseCode ?? '' })}
      subtitle={t('p5.marks.subtitle', { exam: exam.examName, class: classLabel, full: n(paper.maxMarks) })}
      back={onBack ? { label: exam.examName, onPress: onBack } : undefined}
      accessory={
        <SegmentedControl
          aria-label={k('chips.label')}
          value={segment}
          onChange={(v) => sheet.setChip(v as Segment)}
          className="w-full"
          tabs={SEGMENTS.map((s) => ({ id: s, label: `${p(`segment.${s}`)} ${n(counts[s])}` }))}
        />
      }
      bottomBar={canType ? (focused && !parts ? toolbar : saveBar) : undefined}
    >
      <GroupedList aria-label={p('choose')}>
        <ListRow title={k('subject')} value={paper.courseName ?? paper.courseCode ?? ''} onPress={() => setOpen('paper')} />
        {sections.length > 0 && <ListRow title={k('section')} value={sheet.currentSection ? classLabel : k('allSections')} onPress={() => setOpen('class')} />}
        {sheet.paperGrades.length > 1 && <ListRow title={k('grade')} value={ctx.gradeLabel(sheet.grade)} onPress={() => setOpen('grade')} />}
      </GroupedList>

      {sheet.lock && <InlineAlert variant="info">{sheet.lock}</InlineAlert>}
      {!sheet.canRoster && <InlineAlert variant="info" title={k('noRosterTitle')}>{k('noRosterBody')}</InlineAlert>}
      {sheet.guard && dirty.length > 0 && <InlineAlert variant="warning" role="alert">{k('switchGuard', { count: dirty.length, subject: paper.courseName ?? '' })}</InlineAlert>}
      {othersChanged.length > 0 && <InlineAlert variant="warning" role="alert">{k('othersChanged', { count: othersChanged.length })}</InlineAlert>}
      <MarkSaveNotes saveFailed={sheet.saveFailed} />
      {sheet.notInSection > 0 && <InlineAlert variant="info">{k('notInSection', { count: sheet.notInSection })}</InlineAlert>}

      {counts.all > SEARCH_FROM && (
        <SearchBar value={sheet.q} onChange={(v) => guarded(() => { sheet.setQ(v); setCursors([undefined]) })} placeholder={k('search')} />
      )}

      {sheet.canRoster && (
        <div ref={listRef}>
          {roster.isLoading ? (
            <GroupedList aria-label={p('listLabel')}>
              {Array.from({ length: 5 }, (_, i) => (
                <li key={i} aria-hidden="true" className="flex min-h-15 items-center gap-3 px-4 py-2.5">
                  <span className="h-10 w-10 flex-none animate-pulse rounded-full bg-[rgb(var(--background-tertiary))]" />
                  <span className="h-3.5 w-1/2 animate-pulse rounded bg-[rgb(var(--background-tertiary))]" />
                </li>
              ))}
            </GroupedList>
          ) : visible.length === 0 ? (
            <p className="m-0 rounded-xl bg-[rgb(var(--background-secondary))] px-4 py-6 text-center text-sm text-[rgb(var(--text-secondary))]">
              {rows.length === 0 ? k('noStudents') : p(`empty.${segment}`)}
            </p>
          ) : (
            <GroupedList aria-label={p('listLabel')}>
              {visible.map(({ e, row }) => {
                const name = e.studentName || t('common.student')
                const sec = inSection.get(e.studentId)
                const edit = edits[e.enrollmentId] ?? {}
                const bad = row?.state === 'invalid'
                const notTaking = row?.state === 'notTaking'
                const meta = bad && !parts
                  ? <span className="font-semibold text-[rgb(var(--state-danger-fg))]">{p('upTo', { full: n(paper.maxMarks) })}</span>
                  : othersChanged.includes(e.enrollmentId)
                    ? <span className="font-semibold text-[rgb(var(--state-danger-fg))]">{k('changedByOther')}</span>
                    : sec?.roll
                      ? p('roll', { roll: sec.roll })
                      : e.gradeLevel && e.gradeLevel !== sheet.grade
                        ? ctx.gradeLabel(e.gradeLevel)
                        : undefined
                const field = parts ? (
                  <button
                    type="button"
                    data-mark-for={e.enrollmentId}
                    onClick={() => setPartsFor(e.enrollmentId)}
                    disabled={!canType && row?.state === 'notMarked'}
                    className="flex min-h-11 min-w-20 items-center justify-end gap-1 rounded-xl border border-[rgb(var(--border-primary)/0.3)] bg-transparent px-3 text-base tabular-nums text-[rgb(var(--text-primary))]"
                    aria-label={p('partsAria', { name })}
                  >
                    {notTaking ? <StatusBadge tone="info">{p('notTakingBadge')}</StatusBadge> : row && row.state !== 'notMarked' ? <StatusBadge tone={row.state === 'passed' ? 'success' : row.state === 'belowPart' ? 'warning' : 'danger'}>{row.total ?? '—'}/{paper.maxMarks}</StatusBadge> : p('enter')}
                  </button>
                ) : (
                  <span className="flex items-center gap-1.5">
                    {notTaking ? (
                      <StatusBadge tone="info">{p('notTakingBadge')}</StatusBadge>
                    ) : (
                      <>
                        <input
                          type="text"
                          inputMode="numeric"
                          enterKeyHint="next"
                          autoComplete="off"
                          data-mark-for={e.enrollmentId}
                          value={edit.text ?? ''}
                          readOnly={!canType}
                          aria-label={k('cellAriaWhole', { name, full: n(paper.maxMarks) })}
                          aria-invalid={bad || undefined}
                          onFocus={() => setFocused(e.enrollmentId)}
                          onBlur={() => setFocused((cur) => (cur === e.enrollmentId ? null : cur))}
                          onKeyDown={(ev) => {
                            if (ev.key !== 'Enter') return
                            ev.preventDefault()
                            move(1)
                          }}
                          onChange={(ev) => {
                            const v = ev.target.value.replace(/[^\d.]/g, '')
                            sheet.setEdit(e.enrollmentId, () => ({ text: v }))
                          }}
                          placeholder="–"
                          className={cn(
                            'h-11 w-18 rounded-xl border-2 bg-transparent px-2 text-center text-base font-semibold tabular-nums text-[rgb(var(--text-primary))] placeholder:text-[rgb(var(--text-tertiary))] focus-visible:border-[rgb(var(--tint))] focus-visible:outline-none',
                            bad ? 'border-[rgb(var(--state-danger-fg))] text-[rgb(var(--state-danger-fg))]' : 'border-[rgb(var(--border-primary)/0.3)]',
                          )}
                        />
                        <span className="text-sm text-[rgb(var(--text-tertiary))]">/{paper.maxMarks}</span>
                      </>
                    )}
                    {canType && (
                      <button
                        type="button"
                        aria-pressed={notTaking}
                        aria-label={p('notTakingToggle', { name })}
                        onPointerDown={(ev) => ev.preventDefault()}
                        onClick={() => sheet.setNotTaking(e.enrollmentId, !notTaking)}
                        className={cn(
                          'flex h-11 w-11 flex-none items-center justify-center rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                          notTaking ? 'bg-[rgb(var(--state-info-bg))] text-[rgb(var(--state-info-fg))]' : 'text-[rgb(var(--text-tertiary))]',
                        )}
                      >
                        <Ban className="h-5 w-5" aria-hidden="true" />
                      </button>
                    )}
                  </span>
                )
                return (
                  <MobileCardRow
                    key={e.enrollmentId}
                    className={cn(focused === e.enrollmentId && 'bg-[rgb(var(--tint-soft)/0.4)]')}
                    leading={<Avatar decorative name={name} src={personPicture('student', e.studentId)} size="md" className="ring-0" />}
                    title={name}
                    meta={meta}
                    control={field}
                  />
                )
              })}
            </GroupedList>
          )}
        </div>
      )}

      {(cursors.length > 1 || !!roster.data?.next) && (
        <GroupedList aria-label={k('pages')}>
          {cursors.length > 1 && <ListRow title={p('prevPage')} onPress={() => guarded(() => setCursors((c) => c.slice(0, -1)))} />}
          {!!roster.data?.next && <ListRow title={p('nextPage')} onPress={() => guarded(() => setCursors((c) => [...c, roster.data?.next]))} />}
        </GroupedList>
      )}

      <PickerSheet open={open === 'paper'} onClose={() => setOpen(null)} title={p('pickPaper')} options={papersOptions} value={paper.examCourseId} onSelect={pickPaper} />
      <PickerSheet
        open={open === 'class'}
        onClose={() => setOpen(null)}
        title={p('pickClass')}
        options={[{ value: '', label: k('allSections') }, ...sections.map((s) => ({ value: s.sectionId, label: s.sectionName ?? s.sectionNumber ?? '' }))]}
        value={sheet.currentSection ?? ''}
        onSelect={pickClass}
      />
      <PickerSheet open={open === 'grade'} onClose={() => setOpen(null)} title={p('pickGrade')} options={sheet.paperGrades.map((g) => ({ value: g, label: ctx.gradeLabel(g) }))} value={sheet.grade} onSelect={pickGrade} />

      {parts && (
        <MarkPartsSheet
          sheet={sheet}
          enrollmentId={partsFor}
          name={partsFor ? rows.find((r) => r.enrollmentId === partsFor)?.studentName || t('common.student') : ''}
          hasNext={!!partsFor && visible.findIndex((x) => x.e.enrollmentId === partsFor) < visible.length - 1}
          onNext={() => {
            const at = visible.findIndex((x) => x.e.enrollmentId === partsFor)
            setPartsFor(visible[at + 1]?.e.enrollmentId ?? null)
          }}
          onClose={() => setPartsFor(null)}
        />
      )}
    </MobilePageFrame>
  )
}
