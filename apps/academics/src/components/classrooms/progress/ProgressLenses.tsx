/**
 * The Progress page's student table, two lenses over the same students:
 * Marks (the gradebook, edited in place) and Register (the last ten school
 * days). A mark cell is a button: Enter or a digit edits it, Enter, Tab and
 * the arrows save and move, Esc cancels. Read-only cells are plain text. A
 * term assessment's column has a ⋯ menu to edit or delete it.
 */
import { useRef, useState, type KeyboardEvent } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ChevronRight, Lock, Plus } from 'lucide-react'
import { Input, cn, Avatar } from '@edforge/ui'
import { gradeKeys } from '../../../hooks/useGrades'
import { recordGrade } from '../../../services/academics.service'
import { gradeRefusal } from '../../../lib/grade-refusals'
import { longDate } from '../../../lib/school-date'
import { dayLabel, parseMark, type MarkCell, type MarkRow, type ProgressColumn, type RegisterCode, type RegisterDay } from '../../../lib/progress'
import type { PeopleRow } from '../../../lib/people-insights'
import type { PolicyCategory } from './useProgressData'
import { AssessmentMenu } from './AssessmentActions'

type Translate = (key: string, values?: Record<string, unknown>) => string

export interface SaveContext {
  sectionId: string
  courseId: string
  courseName?: string
  schoolId: string
  termId: string
  academicYearId: string
  teacherId: string
}

interface Editing {
  studentId: string
  colId: string
  value: string
  error: string | null
}

const STICKY = 'sticky left-0 z-10 bg-[rgb(var(--background-secondary))]'

function StudentHead({ name, number, studentId, open, onOpen, t, left }: {
  name: string
  number: string
  studentId: string
  open: boolean
  onOpen?: () => void
  t: Translate
  left?: boolean
}) {
  const body = (
    <>
      <Avatar personKind="student" personId={studentId} name={name} size="xs" />
      <span className="flex min-w-0 flex-col text-left">
        <span className="truncate font-semibold text-[rgb(var(--text-primary))]">{name}</span>
        {number && <span className="truncate font-mono text-xs font-normal text-[rgb(var(--text-tertiary))]">{number}</span>}
      </span>
    </>
  )
  return (
    <th scope="row" className={cn(STICKY, 'min-w-56 border-r border-[rgb(var(--border-secondary))] px-4 py-2 font-normal', open && 'bg-[rgb(var(--tint-soft))]')}>
      {onOpen && !left ? (
        <button
          type="button"
          onClick={onOpen}
          data-student-open={studentId}
          aria-expanded={open}
          aria-label={t('classrooms.people.openStudent', { name, number })}
          className="group flex w-full items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]"
        >
          {body}
          <ChevronRight className="ml-auto h-4 w-4 flex-none text-[rgb(var(--text-tertiary))] opacity-0 group-hover:opacity-100" aria-hidden="true" />
        </button>
      ) : (
        <span className="flex items-center gap-2.5">{body}</span>
      )}
    </th>
  )
}

function cellText(cell: MarkCell, t: Translate): { text: string; sr: string } {
  switch (cell.kind) {
    case 'mark':
      return {
        text: `${cell.earned} / ${cell.possible}`,
        sr: `${cell.earned} / ${cell.possible}${cell.below ? `, ${t('classrooms.progress.lens.belowPassSr')}` : ''}`,
      }
    case 'missing':
      return { text: t('classrooms.progress.lens.missing'), sr: t('classrooms.progress.lens.missingSr') }
    case 'excused':
      return { text: t('classrooms.progress.lens.excused'), sr: t('classrooms.progress.lens.excusedSr') }
    default:
      return { text: '—', sr: t('classrooms.progress.lens.blankSr') }
  }
}

export function MarksLens({
  rows,
  allRows,
  columns,
  categories,
  canEdit,
  canManage = false,
  save,
  passMark,
  unjudged = false,
  openStudentId,
  onOpenStudent,
  onAddAssessment,
  onOpenClasswork,
  calendar,
  t,
}: {
  rows: MarkRow[]
  /** Every student's row, not only those the search or a focus shows. */
  allRows: MarkRow[]
  columns: ProgressColumn[]
  categories: PolicyCategory[]
  /** Mark cells save through POST /grades/record, which checks grades:create. */
  canEdit: boolean
  /** The assessment menu edits and deletes through /grades/assessments, which checks grades:edit. */
  canManage?: boolean
  save: SaveContext | null
  passMark: number | null
  /** A pre-primary classroom while pre-primary is not judged: "Not judged" instead of letters. */
  unjudged?: boolean
  openStudentId: string | null
  onOpenStudent: (id: string) => void
  onAddAssessment?: () => void
  onOpenClasswork: () => void
  calendar: string
  t: Translate
}) {
  const queryClient = useQueryClient()
  const tableRef = useRef<HTMLTableElement>(null)
  // The cell being edited. A blur from any other input, such as the one
  // leaving the page as the next cell opens, is ignored.
  const editingKey = useRef<string | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  // Marks saved but not yet back from the server, shown in place meanwhile.
  const [pending, setPending] = useState<Record<string, number | null>>({})
  // Marks the server refused: kept on screen until a save of the cell goes through.
  const [refused, setRefused] = useState<Record<string, number | null>>({})
  const [announce, setAnnounce] = useState('')
  const catName = new Map(categories.map((c) => [c.id, c.name]))
  const current = rows.filter((r) => !r.left)
  const left = rows.filter((r) => r.left)
  const ordered = [...current, ...left]
  // A finalized term reads only, so its assessments can't change either.
  const manage = canManage && save && !allRows.some((r) => r.isFinal) ? save : null
  const nameOf = (id: string) => allRows.find((r) => r.studentId === id)?.name ?? id
  const keyOf = (r: MarkRow, c: ProgressColumn) => `${r.studentId}:${c.id}`
  const stored = (r: MarkRow, c: ProgressColumn): MarkCell => r.cells[c.id] ?? { kind: 'blank' }
  const shown = (r: MarkRow, c: ProgressColumn): MarkCell => {
    const key = keyOf(r, c)
    const value = key in pending ? pending[key] : refused[key]
    if (value === undefined) return stored(r, c)
    if (value === null) return { kind: 'blank' }
    return { kind: 'mark', earned: value, possible: c.possible, below: passMark !== null && c.possible > 0 && (value / c.possible) * 100 < passMark }
  }
  const editable = (r: MarkRow, c: ProgressColumn) => {
    const cell = shown(r, c)
    return canEdit && !!save && !r.isFinal && !r.left && (cell.kind === 'mark' || cell.kind === 'blank')
  }

  const focusCell = (ri: number, ci: number) =>
    requestAnimationFrame(() => tableRef.current?.querySelector<HTMLElement>(`[data-cell="${ri}:${ci}"]`)?.focus())

  const startEdit = (r: MarkRow, c: ProgressColumn, initial?: string) => {
    if (!editable(r, c)) return
    editingKey.current = keyOf(r, c)
    const cell = shown(r, c)
    setEditing({ studentId: r.studentId, colId: c.id, value: initial ?? (cell.kind === 'mark' ? String(cell.earned) : ''), error: null })
  }

  const stopEdit = () => {
    editingKey.current = null
    setEditing(null)
  }

  const without = <T,>(map: Record<string, T>, key: string) => {
    const next = { ...map }
    delete next[key]
    return next
  }

  /** Saves a mark; null saves the entry without points, which clears it. */
  const persist = async (r: MarkRow, c: ProgressColumn, value: number | null) => {
    if (!save) return
    const key = keyOf(r, c)
    setPending((p) => ({ ...p, [key]: value }))
    setRefused((p) => without(p, key))
    try {
      await recordGrade({
        studentId: r.studentId,
        studentName: r.name,
        courseId: save.courseId,
        courseName: save.courseName,
        sectionId: save.sectionId,
        schoolId: save.schoolId,
        termId: save.termId,
        academicYearId: save.academicYearId,
        teacherId: save.teacherId,
        assignment: {
          assignmentId: c.id,
          assignmentName: c.name,
          assignmentType: c.assignmentType || 'assignment',
          categoryId: c.categoryId ?? '',
          possiblePoints: c.possible,
          earnedPoints: value ?? undefined,
        },
      })
      await queryClient.invalidateQueries({ queryKey: gradeKeys.sectionGrades() })
      setAnnounce(value === null ? t('classrooms.progress.lens.cleared', { name: r.name }) : t('classrooms.progress.lens.saved', { name: r.name, mark: `${value} / ${c.possible}` }))
    } catch (err) {
      setRefused((p) => ({ ...p, [key]: value }))
      // Someone else may have changed it: read what is stored now, behind the typed mark.
      void queryClient.invalidateQueries({ queryKey: gradeKeys.sectionGrades() })
      toast.error(t('classrooms.progress.lens.saveFailed', { name: r.name, reason: gradeRefusal(err, t, nameOf).text }))
    } finally {
      setPending((p) => without(p, key))
    }
  }

  /** Checks the typed mark now and saves it in the background; false keeps the cell open with the reason. */
  const commit = (r: MarkRow, c: ProgressColumn, value: string): boolean => {
    const parsed = parseMark(value, c.possible)
    if (!parsed.ok) {
      const error = parsed.reason === 'over' ? t('classrooms.progress.lens.over', { max: c.possible }) : t('classrooms.progress.lens.notNumber')
      setEditing({ studentId: r.studentId, colId: c.id, value, error })
      return false
    }
    // A refused mark was never stored, so it is compared with what is.
    const key = keyOf(r, c)
    const cell = key in refused ? stored(r, c) : shown(r, c)
    stopEdit()
    setRefused((p) => without(p, key))
    if (parsed.value === null) {
      if (cell.kind === 'mark') void persist(r, c, null)
      return true
    }
    if (cell.kind === 'mark' && cell.earned === parsed.value) return true
    void persist(r, c, parsed.value)
    return true
  }

  /** A refused mark that was opened and not retyped: leaving it must not send it again. */
  const untouched = (r: MarkRow, c: ProgressColumn, value: string) => {
    const kept = refused[keyOf(r, c)]
    return kept !== undefined && value === String(kept ?? '')
  }

  const move = (ri: number, ci: number, dr: number, dc: number): [number, number] => {
    let r = ri + dr
    let c = ci + dc
    if (c >= columns.length) { c = 0; r += 1 }
    if (c < 0) { c = columns.length - 1; r -= 1 }
    r = Math.max(0, Math.min(ordered.length - 1, r))
    return [r, c]
  }

  const onInputKey = (e: KeyboardEvent<HTMLInputElement>, ri: number, ci: number) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      stopEdit()
      focusCell(ri, ci)
      return
    }
    const step: Record<string, [number, number]> = { Enter: [1, 0], ArrowDown: [1, 0], ArrowUp: [-1, 0], Tab: [0, e.shiftKey ? -1 : 1] }
    const d = step[e.key]
    if (!d) return
    e.preventDefault()
    const typed = (e.target as HTMLInputElement).value
    // Enter sends a refused mark again; moving past it doesn't.
    if (e.key !== 'Enter' && untouched(ordered[ri], columns[ci], typed)) stopEdit()
    else if (!commit(ordered[ri], columns[ci], typed)) return
    const [nr, nc] = move(ri, ci, d[0], d[1])
    const next = ordered[nr]
    if (next && editable(next, columns[nc]) && !(nr === ri && nc === ci)) startEdit(next, columns[nc])
    else focusCell(nr, nc)
  }

  const onCellKey = (e: KeyboardEvent<HTMLElement>, ri: number, ci: number) => {
    const arrows: Record<string, [number, number]> = { ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowRight: [0, 1], ArrowLeft: [0, -1] }
    const d = arrows[e.key]
    if (d) {
      e.preventDefault()
      const r = Math.max(0, Math.min(ordered.length - 1, ri + d[0]))
      const c = Math.max(0, Math.min(columns.length - 1, ci + d[1]))
      focusCell(r, c)
      return
    }
    if (/^[0-9.]$/.test(e.key)) {
      e.preventDefault()
      startEdit(ordered[ri], columns[ci], e.key)
    }
  }

  const renderRow = (r: MarkRow, ri: number) => (
    <tr key={r.studentId} className={cn('border-t border-[rgb(var(--border-secondary))]', openStudentId === r.studentId && 'bg-[rgb(var(--tint-soft)/0.5)]')}>
      <StudentHead name={r.name} number={r.number} studentId={r.studentId} open={openStudentId === r.studentId} onOpen={() => onOpenStudent(r.studentId)} t={t} left={r.left} />
      {columns.map((c, ci) => {
        const cell = shown(r, c)
        const { text, sr } = cellText(cell, t)
        const busy = keyOf(r, c) in pending
        const unsaved = keyOf(r, c) in refused
        const isEditing = editing?.studentId === r.studentId && editing.colId === c.id
        const tone = unsaved || (cell.kind === 'mark' && cell.below)
          ? 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]'
          : cell.kind === 'mark'
            ? 'text-[rgb(var(--text-primary))]'
            : 'text-[rgb(var(--text-tertiary))]'
        return (
          <td key={c.id} className="border-r border-[rgb(var(--border-secondary))] px-1.5 py-1 text-center">
            {isEditing && editing ? (
              <span className="inline-flex flex-col items-center gap-0.5">
                <Input
                  autoFocus
                  size="sm"
                  inputMode="decimal"
                  value={editing.value}
                  onChange={(e) => setEditing({ ...editing, value: e.target.value, error: null })}
                  onKeyDown={(e) => onInputKey(e, ri, ci)}
                  onBlur={(e) => {
                    if (editingKey.current !== keyOf(r, c)) return
                    if (untouched(r, c, e.target.value)) return stopEdit()
                    commit(r, c, e.target.value)
                  }}
                  aria-label={t('classrooms.progress.lens.markFor', { name: r.name, item: c.name, max: c.possible })}
                  invalid={!!editing.error}
                  aria-describedby={editing.error ? `mark-error-${ri}-${ci}` : undefined}
                  className="w-20 tabular-nums"
                />
                {editing.error && (
                  <span id={`mark-error-${ri}-${ci}`} className="text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{editing.error}</span>
                )}
              </span>
            ) : editable(r, c) ? (
              <button
                type="button"
                data-cell={`${ri}:${ci}`}
                onClick={() => startEdit(r, c)}
                onKeyDown={(e) => onCellKey(e, ri, ci)}
                aria-label={t('classrooms.progress.lens.cellLabel', { name: r.name, item: c.name, mark: sr })}
                aria-describedby={unsaved ? `mark-unsaved-${ri}-${ci}` : undefined}
                aria-busy={busy}
                className={cn(
                  'inline-flex h-8 min-w-16 items-center justify-center rounded-md px-2 text-sm font-semibold tabular-nums hover:bg-[rgb(var(--background-tertiary))] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--border-focus))]',
                  tone,
                  busy && 'opacity-60',
                )}
              >
                {text}
              </button>
            ) : (
              <span data-cell={`${ri}:${ci}`} tabIndex={-1} onKeyDown={(e) => onCellKey(e, ri, ci)} className={cn('inline-flex h-8 min-w-16 items-center justify-center rounded-md px-2 text-sm font-semibold tabular-nums !outline-none', tone)}>
                <span aria-hidden="true">{text}</span>
                <span className="sr-only">{sr}</span>
              </span>
            )}
            {unsaved && !isEditing && (
              <span id={`mark-unsaved-${ri}-${ci}`} className="block text-xs font-semibold text-[rgb(var(--state-danger-fg))]">{t('classrooms.progress.lens.notSaved')}</span>
            )}
          </td>
        )
      })}
      <td className="px-3 py-1 text-center tabular-nums">
        {r.term ? (
          <span className={cn('font-semibold', r.belowPass ? 'text-[rgb(var(--state-danger-fg))]' : 'text-[rgb(var(--text-primary))]')}>
            {r.term.percent}%{r.belowPass && <span className="sr-only">, {t('classrooms.progress.lens.belowPassSr')}</span>}
          </span>
        ) : (
          <span className="text-[rgb(var(--text-tertiary))]">—</span>
        )}
      </td>
      <td className="px-3 py-1 text-center">
        <span className="inline-flex items-center gap-1 font-semibold text-[rgb(var(--text-primary))]">
          {unjudged && r.term ? <span className="text-xs font-medium text-[rgb(var(--text-tertiary))]">{t('classrooms.progress.notJudged')}</span> : r.term?.letter || '—'}
          {r.isFinal && <Lock className="h-3 w-3 text-[rgb(var(--text-tertiary))]" aria-label={t('classrooms.progress.lens.final')} />}
        </span>
      </td>
      {onAddAssessment && <td />}
    </tr>
  )

  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)]">
        <table ref={tableRef} className="w-full border-collapse text-sm">
          <caption className="sr-only">{t('classrooms.progress.lens.marksCaption')}</caption>
          <thead>
            <tr className="bg-[rgb(var(--background-primary))] text-left text-xs font-semibold text-[rgb(var(--text-tertiary))]">
              <th scope="col" className={cn(STICKY, 'bg-[rgb(var(--background-primary))] px-4 py-2.5 uppercase tracking-wide')}>{t('classrooms.people.col.student')}</th>
              {columns.map((c) => (
                <th key={c.id} scope="col" className="min-w-28 border-r border-[rgb(var(--border-secondary))] px-2 py-2 text-center align-bottom">
                  <span className="flex flex-col items-center gap-0.5">
                    <span className="inline-flex max-w-48 items-center gap-1.5 text-sm font-semibold normal-case text-[rgb(var(--text-primary))]">
                      <span className={cn('h-2 w-2 flex-none rounded-full', c.linked ? 'bg-[rgb(var(--tint))]' : 'bg-[rgb(var(--text-tertiary))]')} aria-hidden="true" />
                      {c.linked ? (
                        <button type="button" onClick={onOpenClasswork} className="truncate hover:underline" title={c.name}>{c.name}</button>
                      ) : (
                        <span className="truncate" title={c.name}>{c.name}</span>
                      )}
                      {manage && !c.linked && (
                        <AssessmentMenu
                          column={c}
                          at={{ schoolId: manage.schoolId, sectionId: manage.sectionId, courseId: manage.courseId, termId: manage.termId }}
                          marked={allRows.filter((r) => (r.cells[c.id]?.kind ?? 'blank') !== 'blank').length}
                          nameOf={nameOf}
                          t={t}
                        />
                      )}
                    </span>
                    <span className="font-normal normal-case">
                      {[c.categoryId ? catName.get(c.categoryId) : null, t('classrooms.progress.lens.points', { points: c.possible }), c.linked ? t('classrooms.progress.lens.classwork') : c.date ? longDate(c.date, calendar) : null]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                </th>
              ))}
              <th scope="col" className="px-3 py-2.5 text-center uppercase tracking-wide">{t('classrooms.progress.lens.term')}</th>
              <th scope="col" className="px-3 py-2.5 text-center uppercase tracking-wide">{t('classrooms.progress.lens.letter')}</th>
              {onAddAssessment && (
                <th scope="col" className="px-2 py-2.5 text-center">
                  <button type="button" onClick={onAddAssessment} className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold normal-case text-[rgb(var(--tint-ink))] hover:bg-[rgb(var(--tint-soft))]">
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {t('classrooms.progress.lens.addAssessment')}
                  </button>
                </th>
              )}
            </tr>
          </thead>
          <tbody>{current.map((r, i) => renderRow(r, i))}</tbody>
          {left.length > 0 && (
            <tbody>
              <tr className="border-t border-[rgb(var(--border-secondary))] bg-[rgb(var(--background-primary))]">
                <th scope="rowgroup" colSpan={columns.length + 3 + (onAddAssessment ? 1 : 0)} className="px-4 py-2 text-left text-xs font-semibold text-[rgb(var(--text-secondary))]">
                  {t('classrooms.progress.lens.leftGroup', { count: left.length })}
                </th>
              </tr>
              {left.map((r, i) => renderRow(r, current.length + i))}
            </tbody>
          )}
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
        <span><span className="mr-1 inline-flex h-5 min-w-8 items-center justify-center rounded-md bg-[rgb(var(--background-tertiary))]">—</span>{t('classrooms.progress.lens.legendBlank')}</span>
        <span><span className="mr-1 inline-flex h-5 items-center rounded-md bg-[rgb(var(--state-danger-bg))] px-1.5 font-semibold text-[rgb(var(--state-danger-fg))]">3 / 20</span>{t('classrooms.progress.lens.legendBelow')}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[rgb(var(--tint))]" aria-hidden="true" />{t('classrooms.progress.lens.legendLinked')}</span>
        {canEdit && <span>{t('classrooms.progress.lens.keys')}</span>}
      </div>
      <span className="sr-only" aria-live="polite">{announce}</span>
    </div>
  )
}

const CODE_STYLE: Record<RegisterCode, string> = {
  P: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  A: 'bg-[rgb(var(--state-danger-bg))] text-[rgb(var(--state-danger-fg))]',
  T: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  E: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  R: 'bg-[rgb(var(--tint-soft))] text-[rgb(var(--tint-ink))]',
  H: 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]',
  none: 'text-[rgb(var(--text-tertiary))]',
}

const CODE_LABEL: Record<RegisterCode, string> = {
  P: 'present',
  A: 'absent',
  T: 'tardy',
  E: 'excused',
  R: 'remote',
  H: 'halfDay',
  none: 'notTaken',
}

export function RegisterLens({
  rows,
  people,
  days,
  codes,
  openStudentId,
  onOpenStudent,
  onOpenDay,
  calendar,
  locale,
  t,
}: {
  rows: MarkRow[]
  people: ReadonlyMap<string, PeopleRow>
  days: RegisterDay[]
  codes: Record<string, RegisterCode[]>
  openStudentId: string | null
  onOpenStudent: (id: string) => void
  onOpenDay?: (date: string) => void
  calendar: string
  locale: string
  t: Translate
}) {
  const current = rows.filter((r) => !r.left)
  return (
    <div className="flex flex-col gap-2">
      <div className="overflow-auto rounded-xl border border-[rgb(var(--border-primary)/0.3)]">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{t('classrooms.progress.lens.registerCaption')}</caption>
          <thead>
            <tr className="bg-[rgb(var(--background-primary))] text-xs font-semibold text-[rgb(var(--text-tertiary))]">
              <th scope="col" className={cn(STICKY, 'bg-[rgb(var(--background-primary))] px-4 py-2.5 text-left uppercase tracking-wide')}>{t('classrooms.people.col.student')}</th>
              <th scope="col" className="px-3 py-2.5 text-left uppercase tracking-wide">{t('classrooms.progress.attendance.atSchool30')}</th>
              {days.map((d) => {
                const { n, w } = dayLabel(d.date, calendar, locale)
                const full = longDate(d.date, calendar)
                const inner = (
                  <>
                    <span aria-hidden="true" className="block text-sm font-semibold text-[rgb(var(--text-primary))]">{n}</span>
                    <span aria-hidden="true" className="block font-medium">{w}</span>
                    <span className="sr-only">{full}</span>
                  </>
                )
                return (
                  <th key={d.date} scope="col" className={cn('min-w-11 px-1 py-2 text-center', d.isToday && 'bg-[rgb(var(--tint-soft))]')}>
                    {onOpenDay ? (
                      <button type="button" onClick={() => onOpenDay(d.date)} className="w-full rounded-md hover:bg-[rgb(var(--background-tertiary))]" title={t('classrooms.progress.attendance.openDay', { date: full })}>
                        {inner}
                      </button>
                    ) : inner}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {current.map((r) => {
              const p = people.get(r.studentId)
              const rate = p?.attendance?.rate
              return (
                <tr key={r.studentId} className={cn('border-t border-[rgb(var(--border-secondary))]', openStudentId === r.studentId && 'bg-[rgb(var(--tint-soft)/0.5)]')}>
                  <StudentHead name={r.name} number={r.number} studentId={r.studentId} open={openStudentId === r.studentId} onOpen={() => onOpenStudent(r.studentId)} t={t} />
                  <td className="px-3 py-1 tabular-nums">
                    {typeof rate === 'number' ? (
                      <span className={cn('inline-flex h-6 items-center rounded-md px-2 text-xs font-semibold', p?.lowAttendance ? 'bg-[rgb(var(--state-warning-bg))] text-[rgb(var(--state-warning-fg))]' : 'text-[rgb(var(--text-primary))]')}>
                        {rate}%{p?.lowAttendance && <span className="sr-only">, {t('classrooms.progress.attendance.underLineSr')}</span>}
                      </span>
                    ) : (
                      <span className="text-[rgb(var(--text-tertiary))]">—</span>
                    )}
                  </td>
                  {(codes[r.studentId] ?? days.map(() => 'none' as RegisterCode)).map((code, i) => (
                    <td key={days[i]?.date ?? i} className="px-1 py-1 text-center">
                      <span className={cn('inline-grid h-7 w-7 place-items-center rounded-md text-xs font-bold', CODE_STYLE[code])}>
                        <span aria-hidden="true">{code === 'none' ? '·' : code}</span>
                        <span className="sr-only">{t(`classrooms.progress.register.${CODE_LABEL[code]}`)}</span>
                      </span>
                    </td>
                  ))}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[rgb(var(--text-secondary))]">
        {(['P', 'A', 'T', 'E', 'R', 'H', 'none'] as RegisterCode[]).map((c) => (
          <span key={c} className="inline-flex items-center gap-1.5">
            <span className={cn('inline-grid h-5 w-5 place-items-center rounded text-xs font-bold', CODE_STYLE[c])} aria-hidden="true">{c === 'none' ? '·' : c}</span>
            {t(`classrooms.progress.register.${CODE_LABEL[c]}`)}
          </span>
        ))}
      </div>
    </div>
  )
}
