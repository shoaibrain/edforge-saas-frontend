/**
 * ExamScoresTab — score entry surface (EM-3.1).
 *
 * Subject-at-a-time layout: a subject picker at top, then a roster of all
 * active enrollments for the exam's academic year with a numeric input per
 * row. Edits are local until "Save Changes" — which bulk-POSTs only the
 * changed rows with a fresh correlationId.
 *
 * Gated to exam.status ∈ {scheduled, in_progress} per the backend
 * `acceptsScoreWrites` guard (mirrored client-side via `acceptsScoreWrites`).
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, Lock, Save, Loader2, AlertCircle, Users } from 'lucide-react'
import type {
  EnrollmentResponseDto,
  ExamComponentDto,
  ExamCourseResponseDto,
  ExamResponseDto,
  ExamScoreResponseDto,
} from '@aibrains/shared-types'
import { TanstackDataTable, type ColumnDef } from '@edforge/ui'
import { useEnrollments, flattenEnrollmentPages } from '../../hooks/useEnrollments'
import { useExamCourses } from '../../hooks/useExamCourses'
import { useExamScoresAll, useSaveMarks } from '../../hooks/useExamScores'
import { dirtyRows, editFromSaved, markSheetDiff, type MarkEdit, type SavedScore } from '../../lib/exams/marks'
import { acceptsScoreWrites } from '../../schemas/exam-state-machine'
import { getExamStatusMeta } from '../../schemas/exam.form'
import { UserAvatar } from '../common/UserAvatar'
import { evalComponents } from './exam-scoring'
import { useAcademicsI18n } from '../../lib/i18n'

/**
 * Enrollment statuses that count as "currently on the roster" for score entry.
 * Mirrors the app-wide `isActive` definition in EnrollmentTable.tsx — the
 * canonical active status is `'enrolled'`, NOT the literal `'active'`. Used to
 * filter the score roster client-side (the server-side `status=active` filter
 * matches zero rows and breaks pagination — see the roster load below).
 */
const ACTIVE_ENROLLMENT_STATUSES = new Set(['enrolled', 'active', 'pending'])

interface RowEdit {
  /** The current input string (lets us distinguish empty from 0). */
  text: string
  /** The numeric value, or null if blank. */
  value: number | null
  /**
   * P1.5b — per-component input text keyed by component code, used only when the
   * selected subject is split (Theory/Practical/…). The single `text`/`value`
   * fields are unused in that mode; rawScore = Σ component values at save.
   */
  components?: Record<string, string>
}

function parseRow(text: string): { value: number | null; valid: boolean } {
  const t = text.trim()
  if (t === '') return { value: null, valid: true }
  const n = Number(t)
  if (!Number.isFinite(n)) return { value: null, valid: false }
  return { value: n, valid: true }
}

// ============================================================================
// SCORE CELL — editable input inside the roster table
//
// The score inputs are bound to component-level `edits` state. To keep them
// editable inside the data table WITHOUT rebuilding the `columns` array on
// every keystroke (which would reset the table's pagination/search), the edit
// state flows to the cells through context: `columns` stays referentially
// stable; only the ScoreCells re-render as the operator types.
// ============================================================================

interface ScoreEntryCtxValue {
  edits: Record<string, RowEdit>
  setRow: (enrollmentId: string, text: string) => void
  setComponent: (enrollmentId: string, code: string, text: string) => void
  maxMarks: number
  writable: boolean
  /** Subject component defs; non-empty ⇒ per-component entry (Theory/Practical/…). */
  components: ExamComponentDto[]
}

const ScoreEntryContext = createContext<ScoreEntryCtxValue | null>(null)

function ScoreCell({ enrollmentId, studentName }: { enrollmentId: string; studentName: string }) {
  const ctx = useContext(ScoreEntryContext)
  const { t, formatNumber } = useAcademicsI18n()
  if (!ctx) return null
  const { edits, setRow, setComponent, maxMarks, writable, components } = ctx
  const row = edits[enrollmentId] ?? { text: '', value: null }

  // P1.5b — per-component entry (Theory/Practical/…). rawScore is the Σ shown
  // read-only; a partially-filled split (some components blank) is flagged.
  if (components.length > 0) {
    const ev = evalComponents(components, row)
    const partial = ev.anyFilled && !ev.complete
    return (
      <div className="flex items-center justify-end gap-2 flex-wrap">
        {components.map((d) => {
          const componentText = row.components?.[d.code] ?? ''
          const n = Number(componentText)
          const err = componentText.trim() !== '' && (!Number.isFinite(n) || n < 0 || n > d.fullMarks)
          return (
            <div key={d.code} className="flex items-center gap-1">
              <span className="text-xs text-text-tertiary">{d.label ?? d.code}</span>
              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={d.fullMarks}
                step="any"
                value={componentText}
                disabled={!writable}
                onChange={(e) => setComponent(enrollmentId, d.code, e.target.value)}
                className={`w-16 rounded-lg border bg-surface-primary px-2 py-1 text-sm tabular-nums text-right ${
                  err ? 'border-[rgb(var(--state-danger-border))] text-[rgb(var(--state-danger-fg))]' : 'border-border-secondary text-text-primary'
                } disabled:opacity-50`}
                aria-label={t('tables.examScores.componentScoreForStudent', {
                  component: d.label ?? d.code,
                  studentName,
                })}
                aria-invalid={err || undefined}
              />
              <span className="text-xs text-text-tertiary">/{formatNumber(d.fullMarks)}</span>
            </div>
          )
        })}
        <span
          className={`text-xs tabular-nums w-16 text-right ${partial ? 'text-[rgb(var(--state-danger-fg))]' : 'text-text-secondary'}`}
        >
          = {ev.anyFilled ? formatNumber(ev.sum) : '—'}/{formatNumber(maxMarks)}
        </span>
      </div>
    )
  }

  const parsed = parseRow(row.text)
  const tooHigh = parsed.valid && parsed.value != null && parsed.value > maxMarks
  const tooLow = parsed.valid && parsed.value != null && parsed.value < 0
  const showError = !parsed.valid || tooHigh || tooLow
  return (
    <div className="flex items-center justify-end gap-2">
      <input
        type="number"
        inputMode="numeric"
        min={0}
        max={maxMarks}
        step="any"
        value={row.text}
        disabled={!writable}
        onChange={(ev) => setRow(enrollmentId, ev.target.value)}
        className={`w-24 rounded-lg border bg-surface-primary px-2 py-1 text-sm tabular-nums text-right ${
          showError ? 'border-[rgb(var(--state-danger-border))] text-[rgb(var(--state-danger-fg))]' : 'border-border-secondary text-text-primary'
        } disabled:opacity-50`}
        aria-label={t('tables.examScores.scoreForStudent', { studentName })}
        aria-invalid={showError || undefined}
      />
      <span className="text-xs text-text-tertiary tabular-nums w-12">/ {formatNumber(maxMarks)}</span>
    </div>
  )
}

export function ExamScoresTab({
  exam,
  canManage,
}: {
  exam: ExamResponseDto
  canManage: boolean
}) {
  const { t, dataTableLabels } = useAcademicsI18n()
  const writable = canManage && acceptsScoreWrites(exam.status)

  const { data: examCoursesData, isLoading: subjectsLoading } = useExamCourses(exam.examId)
  const examCourses = useMemo(() => examCoursesData?.items ?? [], [examCoursesData])

  const [selectedExamCourseId, setSelectedExamCourseId] = useState<string>('')
  useEffect(() => {
    if (!selectedExamCourseId && examCourses[0]) {
      setSelectedExamCourseId(examCourses[0].examCourseId)
    }
  }, [examCourses, selectedExamCourseId])

  const selectedCourse: ExamCourseResponseDto | undefined = useMemo(
    () => examCourses.find((c) => c.examCourseId === selectedExamCourseId),
    [examCourses, selectedExamCourseId],
  )

  // Roster: enrollments for the exam's academic year. Score entry needs the
  // full roster, so auto-page through the infinite query.
  //
  // NB: do NOT pass a server-side `status: 'active'` filter. The canonical
  // active enrollment status in this system is `'enrolled'` (not the literal
  // `'active'`) — see the app-wide `isActive` definition in
  // EnrollmentTable.tsx and the `byStatus.enrolled` summary key. A
  // `status=active` server filter is a DDB FilterExpression that matches zero
  // PABSON rows, so every page returns empty `items` with a continuation
  // cursor (`hasMore: true`) and the roster drains to []. We instead load all
  // AY enrollments and apply the active-status filter client-side, mirroring
  // the rest of the app.
  const {
    data: enrollmentsData,
    isLoading: rosterLoading,
    hasNextPage: enrollmentsHasNextPage,
    isFetchingNextPage: enrollmentsFetchingNext,
    fetchNextPage: enrollmentsFetchNext,
  } = useEnrollments({
    schoolId: exam.schoolId,
    yearId: exam.academicYearId,
    limit: 100,
    enabled: !!exam.schoolId && !!exam.academicYearId,
  })
  useEffect(() => {
    if (enrollmentsHasNextPage && !enrollmentsFetchingNext) {
      void enrollmentsFetchNext()
    }
  }, [enrollmentsHasNextPage, enrollmentsFetchingNext, enrollmentsFetchNext])
  const allEnrollments: EnrollmentResponseDto[] = useMemo(
    () => flattenEnrollmentPages(enrollmentsData),
    [enrollmentsData],
  )

  // ELS.9 — scope the roster to (a) currently-active enrollments and (b) the
  // exam's grade levels.
  //
  // (a) Active-status set mirrors the app-wide `isActive` definition
  // (EnrollmentTable.tsx): a student is on the roster while `enrolled`
  // (canonical), `active`, or `pending`. Withdrawn / graduated / transferred /
  // provisional enrollments are excluded — they aren't sitting the exam.
  //
  // (b) Grade filter mirrors the backend ELS.3 result-batch Lambda
  // (`enrollment.gradeLevel ∈ exam.gradeLevels`) so the operator enters marks
  // only against students who actually sit this exam, and the score sheet
  // can't create rows for off-scope students (e.g. a Grade 8 child on a
  // Grade 9/10 Send-Up). Legacy exams with empty/undefined gradeLevels keep
  // the full active roster — the back-compat path the Lambda also takes until
  // ELS.4 backfill lands.
  const examGradeSet = useMemo(() => new Set(exam.gradeLevels ?? []), [exam.gradeLevels])
  const activeEnrollments = useMemo(
    () => allEnrollments.filter((e) => ACTIVE_ENROLLMENT_STATUSES.has(e.status)),
    [allEnrollments],
  )
  const enrollments: EnrollmentResponseDto[] = useMemo(
    () =>
      examGradeSet.size === 0
        ? activeEnrollments
        : activeEnrollments.filter((e) => examGradeSet.has(e.gradeLevel)),
    [activeEnrollments, examGradeSet],
  )

  // Saved marks: every score of the exam read once to the end (the paper
  // filter runs after the page limit server-side, so one filtered page can
  // come back empty while marks exist). Editing waits for the whole read.
  const allScores = useExamScoresAll(exam.examId, exam.schoolId)
  const scoresComplete = allScores.isComplete
  const scoreByEnrollmentId = useMemo<Map<string, ExamScoreResponseDto>>(
    () => allScores.data?.byPaper.get(selectedExamCourseId) ?? new Map(),
    [allScores.data, selectedExamCourseId],
  )

  const maxMarks = selectedCourse?.maxMarks ?? 0
  const components = useMemo<ExamComponentDto[]>(() => selectedCourse?.components ?? [], [selectedCourse])

  // Local edit state, keyed by enrollmentId.
  const [edits, setEdits] = useState<Record<string, RowEdit>>({})
  const seededFrom = useRef<{ paper: string; saved: Map<string, ExamScoreResponseDto> } | null>(null)

  // The roster auto-pages (effect above); `enrollments` grows page-by-page
  // until then. Seeding must wait for the full roster — otherwise each
  // arriving page re-fires the seed and `setEdits(seed)` wipes any marks the
  // operator already typed on a >100-student roster.
  const rosterFullyLoaded = !enrollmentsHasNextPage && !enrollmentsFetchingNext

  // Seed from saved marks when the paper changes; after a re-read (a save,
  // or a failed save) only rows the operator has not changed take the new
  // saved value, so a failed chunk never wipes what was typed.
  useEffect(() => {
    if (!selectedExamCourseId || !rosterFullyLoaded || !scoresComplete || !selectedCourse) return
    const paper = { examCourseId: selectedCourse.examCourseId, maxMarks, passingMarks: selectedCourse.passingMarks, components }
    const prev = seededFrom.current
    const samePaper = prev?.paper === selectedExamCourseId
    setEdits((current) => {
      const dirty = samePaper ? new Set(dirtyRows(current as Record<string, MarkEdit>, prev.saved as Map<string, SavedScore>, paper)) : new Set<string>()
      const seed: Record<string, RowEdit> = {}
      for (const e of enrollments) {
        if (dirty.has(e.enrollmentId) && current[e.enrollmentId]) {
          seed[e.enrollmentId] = current[e.enrollmentId]
          continue
        }
        const base = editFromSaved(scoreByEnrollmentId.get(e.enrollmentId), paper)
        seed[e.enrollmentId] = base.components
          ? { text: '', value: null, components: base.components }
          : { text: base.text ?? '', value: parseRow(base.text ?? '').value }
      }
      return seed
    })
    seededFrom.current = { paper: selectedExamCourseId, saved: scoreByEnrollmentId }
  }, [selectedExamCourseId, rosterFullyLoaded, scoresComplete, enrollments, scoreByEnrollmentId, selectedCourse, maxMarks, components])

  // Validate + diff against saved marks: new marks → bulk, changed
  // single-part marks → PATCH, changed split marks and cleared marks wait on
  // the backend (B10).
  const diffs = useMemo(() => {
    if (!selectedCourse) return { creates: [], patches: [], blocked: [], invalidCount: 0, blanksCount: 0, changeCount: 0 }
    const paper = { examCourseId: selectedCourse.examCourseId, maxMarks, passingMarks: selectedCourse.passingMarks, components }
    const rows: Record<string, MarkEdit> = {}
    let blanksCount = 0
    for (const e of enrollments) {
      const row = edits[e.enrollmentId]
      if (!row) continue
      rows[e.enrollmentId] = components.length > 0 ? { components: row.components } : { text: row.text }
      const filled = components.length > 0 ? Object.values(row.components ?? {}).some((v) => v.trim() !== '') : row.text.trim() !== ''
      if (!filled) blanksCount++
    }
    const d = markSheetDiff(rows, scoreByEnrollmentId, paper)
    return {
      creates: d.creates,
      patches: d.patches,
      blocked: d.blocked,
      invalidCount: d.invalid.length,
      blanksCount,
      changeCount: d.creates.length + d.patches.length,
    }
  }, [edits, enrollments, scoreByEnrollmentId, selectedCourse, maxMarks, components])

  const { save, saving } = useSaveMarks(exam.examId, exam.schoolId)
  const canType = writable && scoresComplete

  // Roster table wiring. `setRow` is stable; the context value carries the
  // live edit state to the ScoreCells. `columns` only depends on label copy,
  // so typing never resets the table's pagination/search.
  const setRow = useCallback((enrollmentId: string, text: string) => {
    setEdits((prev) => ({ ...prev, [enrollmentId]: { text, value: parseRow(text).value } }))
  }, [])
  const setComponent = useCallback((enrollmentId: string, code: string, text: string) => {
    setEdits((prev) => {
      const row = prev[enrollmentId] ?? { text: '', value: null, components: {} }
      return {
        ...prev,
        [enrollmentId]: { ...row, components: { ...(row.components ?? {}), [code]: text } },
      }
    })
  }, [])
  const scoreCtx = useMemo<ScoreEntryCtxValue>(
    () => ({ edits, setRow, setComponent, maxMarks, writable: canType, components }),
    [edits, setRow, setComponent, maxMarks, canType, components],
  )
  const columns: ColumnDef<EnrollmentResponseDto, unknown>[] = useMemo(
    () => [
      {
        accessorKey: 'studentName',
        header: t('tables.examScores.student'),
        size: 300,
        cell: ({ row }) => {
          const e = row.original
          const displayName = e.studentName || t('common.student')
          return (
            <div className="flex items-center gap-3 min-w-0">
              <UserAvatar userId={e.studentId} userName={displayName} role="student" size="md" />
              <span className="text-sm font-medium text-text-primary truncate">{displayName}</span>
            </div>
          )
        },
      },
      {
        accessorKey: 'gradeLevel',
        header: t('tables.examScores.grade'),
        size: 110,
        cell: ({ row }) => (
          <span className="inline-block px-2 py-0.5 text-xs font-medium rounded-full bg-surface-secondary text-text-secondary">
            {row.original.gradeLevel}
          </span>
        ),
      },
      {
        id: 'score',
        header: () => <span className="block text-right">{t('tables.examScores.score')}</span>,
        size: 340,
        enableSorting: false,
        cell: ({ row }) => (
          <ScoreCell
            enrollmentId={row.original.enrollmentId}
            studentName={row.original.studentName ?? t('common.student')}
          />
        ),
      },
    ],
    [t],
  )

  const handleSave = async () => {
    if (!selectedExamCourseId || !scoresComplete) return
    if (diffs.changeCount === 0 || diffs.invalidCount > 0) return
    await save({ examCourseId: selectedExamCourseId, creates: diffs.creates, patches: diffs.patches })
  }

  // Loading
  if (subjectsLoading) {
    return (
      <div className="animate-pulse space-y-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-12 rounded-lg bg-surface-secondary" />
        ))}
      </div>
    )
  }

  // No subjects → nothing to score
  if (examCourses.length === 0) {
    return (
      <div className="rounded-xl border border-border-secondary p-10 text-center">
        <BookOpen className="w-10 h-10 mx-auto text-text-tertiary mb-3" />
        <h4 className="text-base font-medium text-text-primary mb-1">{t('tables.examScores.noSubjectsTitle')}</h4>
        <p className="text-sm text-text-secondary">
          {t('tables.examScores.noSubjectsDescription')}
        </p>
      </div>
    )
  }

  const lockReason = !acceptsScoreWrites(exam.status)
    ? t('tables.examScores.lockedStatus', {
        status: t(`status.${exam.status}`, {
          defaultValue: getExamStatusMeta(exam.status).label,
        }),
      })
    : !canManage
      ? t('tables.examScores.lockedPermission')
      : null

  return (
    <div className="space-y-4">
      {/* Subject picker + counts */}
      <div className="flex flex-wrap items-center gap-3">
        <label className="text-xs font-medium text-text-tertiary">
          {t('tables.examScores.subject')}
          <select
            value={selectedExamCourseId}
            onChange={(e) => setSelectedExamCourseId(e.target.value)}
            className="ml-2 rounded-lg border border-border-secondary bg-surface-primary px-3 py-2 text-sm text-text-primary"
          >
            {examCourses.map((c) => (
              <option key={c.examCourseId} value={c.examCourseId}>
                {c.courseName ?? c.courseCode ?? t('tables.examScores.subjectFallback')} ({t('tables.examScores.maxMarks', { marks: c.maxMarks })})
              </option>
            ))}
          </select>
        </label>
        <div className="text-xs text-text-tertiary">
          {t('tables.examScores.summary', {
            students: t('common.students', { count: enrollments.length }),
            max: maxMarks,
          })}
          {selectedCourse?.passingMarks != null && (
            <> · {t('tables.examScores.pass', { marks: selectedCourse.passingMarks })}</>
          )}
          {components.length > 0 && (
            <> · {components.map((c) => c.label ?? c.code).join(' + ')}</>
          )}
        </div>
      </div>

      {writable && !scoresComplete && (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-border-secondary bg-surface-secondary/50 px-4 py-3 text-sm text-text-secondary">
          <Loader2 className="w-4 h-4 mt-0.5 flex-shrink-0 animate-spin" aria-hidden="true" />
          <span>{allScores.isError ? t('examModule.marks.loadFailed') : t('examModule.marks.loadingSaved')}</span>
        </div>
      )}
      {diffs.blocked.length > 0 && (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-[rgb(var(--state-warning-border))] bg-[rgb(var(--state-warning-bg))] px-4 py-3 text-sm text-[rgb(var(--state-warning-fg))]">
          <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" aria-hidden="true" />
          <span>{t('examModule.marks.blockedEdits', { count: diffs.blocked.length })}</span>
        </div>
      )}

      {/* Lock notice */}
      {lockReason && (
        <div className="flex items-start gap-2 rounded-lg border border-border-secondary bg-surface-secondary/50 px-4 py-3 text-sm text-text-secondary">
          <Lock className="w-4 h-4 text-text-tertiary mt-0.5 flex-shrink-0" />
          <span>{lockReason}</span>
        </div>
      )}

      {/* Roster — TanstackDataTable: avatar + name, grade, editable score.
          Internal pagination + scroll (maxHeight) keep the page from
          stretching unbounded on large rosters. */}
      <ScoreEntryContext.Provider value={scoreCtx}>
        <TanstackDataTable
          columns={columns}
          data={enrollments}
          getRowId={(e) => e.enrollmentId}
          isLoading={rosterLoading}
          tableId="academics.exam-scores"
          enableSorting
          searchPlaceholder={t('tables.examScores.search')}
          pagination={{ pageSize: 20 }}
          maxHeight="calc(100vh - 22rem)"
          emptyState={{
            icon: <Users className="w-10 h-10" />,
            title: t('tables.examScores.emptyNoStudents'),
            description:
              examGradeSet.size > 0 && activeEnrollments.length > 0
                ? t('tables.examScores.emptyNoActiveForGrades', {
                    grades: (exam.gradeLevels ?? []).join(', '),
                  })
                : t('tables.examScores.emptyNoActiveEnrollments'),
          }}
          labels={dataTableLabels}
        />
      </ScoreEntryContext.Provider>

      {/* Save bar */}
      {writable && enrollments.length > 0 && (
        <div className="sticky bottom-4 flex items-center justify-between gap-3 rounded-xl border border-border-secondary bg-surface-primary/95 backdrop-blur px-4 py-3 shadow-sm">
          <div className="text-sm text-text-secondary">
            {diffs.invalidCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 text-[rgb(var(--state-danger-fg))]">
                <AlertCircle className="w-4 h-4" />
                {t('tables.examScores.invalidRows', { count: diffs.invalidCount, max: maxMarks })}
              </span>
            ) : diffs.changeCount === 0 ? (
              <span className="text-text-tertiary">{t('tables.examScores.noChanges')}</span>
            ) : (
              <span>
                {t('tables.examScores.pendingChanges', { count: diffs.changeCount })}
                {diffs.blanksCount > 0 && (
                  <span className="text-text-tertiary"> · {t('tables.examScores.blankCount', { count: diffs.blanksCount })}</span>
                )}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !scoresComplete || diffs.changeCount === 0 || diffs.invalidCount > 0}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-[rgb(var(--action-primary-fg))] bg-[rgb(var(--action-primary-bg))] rounded-lg hover:bg-[rgb(var(--action-primary-bg-hover))] transition-colors disabled:opacity-50"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {t('tables.examScores.saving')}
              </>
            ) : (
              <>
                <Save className="w-4 h-4" />
                {t('tables.examScores.saveScores')}
              </>
            )}
          </button>
        </div>
      )}
    </div>
  )
}
