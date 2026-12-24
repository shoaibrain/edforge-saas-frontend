/**
 * Enter scores for one class (design `academics-classes-marks`): the class,
 * the exam paper it scores now (the exam asked for, else the first in
 * progress with a paper for its course), its students' enrolments, and the
 * paper's saved scores. A row saves on its own as soon as every part is in;
 * until then it is kept on this device (score-draft). A row someone else
 * saved after this page read it is not written over: it waits for the
 * reader to keep theirs or use their own.
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useExamScoreSheets, useMoveScoreSheet } from '@edforge/api-client/hooks'
import type { EnrollmentResponseDto, ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { ABACContext, usePermission } from '@edforge/abac'
import { useExamsContext } from './useExamsContext'
import { useExamScoresAll, markPatchBody } from './useExamScores'
import { useSection, useSectionRoster } from './useSections'
import { getOwnStaffId } from '../services/staff.service'
import { createBulkExamScores, deleteExamScore, getEnrollments, getExam, getExamCourses, getExams, updateExamScore } from '../services/academics.service'
import { mapLimit, newUuid, readAllPages } from '../lib/exams/paging'
import { changedByOthers, editFromSaved, markSheetDiff, type MarkEdit, type MarkPaper, type SavedScore } from '../lib/exams/marks'
import { isIn, partsOf, pickPaper, scoreProblem, typedOf, withTyped, type ScorePart } from '../lib/exams/enter-scores'
import { partOpen, returnedNote, sentAt, stageOf, toSend } from '../lib/exams/sheets'
import { keptOverSaved, readKept, scoreDraftKey, writeKept, type KeptRow } from '../lib/exams/score-draft'

const ACTIVE = new Set(['enrolled', 'active', 'pending'])
const REFRESH_MS = 30_000

export interface ScoreRow {
  enrollmentId: string
  studentId: string
  name: string
  studentNumber?: string
}

export interface Conflict {
  /** The row as the other save left it. */
  theirs: MarkEdit
  mine: MarkEdit
  at?: string
}

export type SaveState = 'idle' | 'saving' | 'saved' | 'failed'

const toPaper = (p: ExamCourseResponseDto): MarkPaper => ({ examCourseId: p.examCourseId, maxMarks: p.maxMarks, passingMarks: p.passingMarks, components: p.components })

function sameEdit(a: MarkEdit | undefined, b: MarkEdit | undefined, parts: readonly ScorePart[]): boolean {
  if (!!a?.notTaking !== !!b?.notTaking) return false
  if (a?.notTaking) return true
  return parts.every((p) => typedOf(a, p.code).trim() === typedOf(b, p.code).trim())
}

export function useEnterScores(sectionId: string, askedExam: string | undefined, single: string) {
  const ctx = useExamsContext()
  const { schoolId, academicYearId, perms } = ctx
  const abac = useContext(ABACContext)
  const user = abac?.user
  const roles = user ? [...(user.schoolRoles?.[schoolId] ?? []), user.assignments?.[schoolId]] : []
  const isAdmin = user?.globalRole === 'TenantAdmin'
  // The design draws the principal reading this page; checking happens on Check scores.
  const reader = !isAdmin && roles.includes('Principal') && !roles.includes('VicePrincipal')
  const scoped = perms.enterMarks && !perms.transition
  const canRoster = usePermission('view', 'enrollment', schoolId)

  const sectionQuery = useSection({ sectionId, schoolId, enabled: perms.view })
  const section = sectionQuery.data
  const grade = section?.gradeLevel ?? ''

  const pickQuery = useQuery({
    queryKey: ['enter-scores-paper', schoolId, academicYearId, sectionId, askedExam ?? ''],
    queryFn: async () => {
      const exams: ExamResponseDto[] = askedExam
        ? [await getExam(askedExam, schoolId)]
        : (await readAllPages((cursor) => getExams({ schoolId, academicYearId, status: 'in_progress', limit: 100, cursor }))).items
      const candidates = exams.filter((e) => askedExam || !grade || !e.gradeLevels?.length || e.gradeLevels.includes(grade))
      const lists = await mapLimit(candidates, 4, (e) => getExamCourses(e.examId, schoolId).then((r) => [e.examId, r.items ?? []] as const))
      return pickPaper(exams, new Map(lists), { courseId: section?.courseId, gradeLevel: grade }, askedExam)
    },
    enabled: perms.view && !!section && !!schoolId && (!!askedExam || !!academicYearId),
    staleTime: 60_000,
  })
  const exam = pickQuery.data?.exam
  const paper = pickQuery.data?.paper
  const mp = useMemo(() => (paper ? toPaper(paper) : null), [paper])
  const parts = useMemo(() => (mp ? partsOf(mp, single) : []), [mp, single])

  const roster = useSectionRoster({ sectionId, schoolId, enabled: perms.view && canRoster })
  const yearId = exam?.academicYearId ?? academicYearId
  const enrolQuery = useQuery({
    queryKey: ['enter-scores-enrolments', schoolId, yearId, grade],
    queryFn: async () => (await readAllPages((cursor) => getEnrollments(schoolId, yearId, { gradeLevel: grade, limit: 100, cursor }))).items as EnrollmentResponseDto[],
    enabled: canRoster && !!grade && !!yearId && !!schoolId,
    staleTime: 60_000,
  })

  const rows = useMemo<ScoreRow[]>(() => {
    const students = roster.data?.students ?? []
    // A student who sat the paper and left since keeps their row: a withdrawn enrolment still carries their score.
    const byStudent = new Map<string, EnrollmentResponseDto>()
    for (const e of enrolQuery.data ?? []) {
      const had = byStudent.get(e.studentId)
      if (!had || (!ACTIVE.has(had.status) && ACTIVE.has(e.status))) byStudent.set(e.studentId, e)
    }
    return students.flatMap((s) => {
      const e = byStudent.get(s.studentId)
      return e ? [{ enrollmentId: e.enrollmentId, studentId: s.studentId, name: s.studentName ?? s.studentNumber ?? '', studentNumber: s.studentNumber }] : []
    })
  }, [roster.data, enrolQuery.data])
  const order = useMemo(() => rows.map((r) => r.enrollmentId), [rows])

  const scores = useExamScoresAll(exam?.examId ?? '', schoolId, !!exam)
  const saved = useMemo<Map<string, SavedScore>>(
    () => (paper ? ((scores.data?.byPaper.get(paper.examCourseId) as Map<string, SavedScore> | undefined) ?? new Map()) : new Map()),
    [paper, scores.data],
  )

  const ownStaff = useQuery({ queryKey: ['own-staff-id', user?.id], queryFn: () => getOwnStaffId(user?.id as string), enabled: scoped && !!user?.id, staleTime: 600_000 })
  const teachesHere = !scoped || (!!ownStaff.data && !!section && (section.primaryTeacherId === ownStaff.data || (section.coTeacherIds ?? []).includes(ownStaff.data)))
  // Score sheets (server switch): the paper's stage, which parts may be typed in, and sending to the checker.
  const sheetRead = useExamScoreSheets(schoolId, exam?.examId ?? '', { examCourseId: paper?.examCourseId, canRead: perms.view && !!paper })
  const move = useMoveScoreSheet(schoolId, exam?.examId ?? '')
  const sheets = useMemo(() => (sheetRead.data?.items ?? []).filter((x) => x.sectionId === sectionId), [sheetRead.data, sectionId])
  const hasSheets = sheetRead.state === 'ready' && sheets.length > 0
  const canEdit =
    !!exam && exam.status === 'in_progress' && perms.enterMarks && !reader && teachesHere && scores.isComplete && (!hasSheets || sheets.some((x) => x.allowed.includes('edit')))

  const [edits, setEdits] = useState<Record<string, MarkEdit>>({})
  // Bumped when a row changes from outside the box (a newer read, a clash settled), so its box shows the new value.
  const [rev, setRev] = useState<Record<string, number>>({})
  const bump = useCallback((ids: readonly string[]) => setRev((cur) => Object.fromEntries([...Object.entries(cur), ...ids.map((id) => [id, (cur[id] ?? 0) + 1])])), [])
  const [ready, setReady] = useState('')
  const [conflicts, setConflicts] = useState<Record<string, Conflict>>({})
  const [save, setSave] = useState<{ state: SaveState; at?: number; failed?: string[] }>({ state: 'idle' })
  const base = useRef(new Map<string, SavedScore | undefined>())
  const own = useRef(new Set<string>())
  const kept = useRef<Record<string, KeptRow>>({})
  const seeded = useRef('')
  const draft = exam && paper ? scoreDraftKey(exam.examId, paper.examCourseId, sectionId) : null

  // Seed once per paper: saved scores, then rows kept on this device that no newer save has passed.
  const seedKey = `${exam?.examId}|${paper?.examCourseId}|${order.join(',')}`
  useEffect(() => {
    if (!mp || !scores.isComplete || !order.length || seeded.current === seedKey) return
    seeded.current = seedKey
    kept.current = draft ? keptOverSaved(readKept(draft), saved) : {}
    if (draft) writeKept(draft, kept.current)
    const next: Record<string, MarkEdit> = {}
    for (const id of order) {
      base.current.set(id, saved.get(id))
      next[id] = kept.current[id]?.edit ?? editFromSaved(saved.get(id), mp)
    }
    setEdits(next)
    setReady(seedKey)
  }, [seedKey, mp, scores.isComplete, order, saved, draft])

  // A newer read: rows this page wrote, or hasn't touched, take it; a touched row someone else changed waits.
  useEffect(() => {
    if (!mp || seeded.current !== seedKey) return
    const before = new Map([...base.current].filter((e): e is [string, SavedScore] => !!e[1]))
    const moved = changedByOthers(before, saved, order)
    if (!moved.length) return
    const quiet: Record<string, MarkEdit> = {}
    const clash: Record<string, Conflict> = {}
    for (const id of moved) {
      const theirs = editFromSaved(saved.get(id), mp)
      const was = editFromSaved(base.current.get(id), mp)
      base.current.set(id, saved.get(id))
      if (own.current.delete(id)) continue
      if (sameEdit(edits[id], was, parts) || sameEdit(edits[id], theirs, parts)) quiet[id] = theirs
      else clash[id] = { theirs, mine: edits[id] ?? theirs, at: saved.get(id)?.updatedAt }
    }
    if (Object.keys(quiet).length) {
      setEdits((cur) => ({ ...cur, ...quiet }))
      bump(Object.keys(quiet))
    }
    if (Object.keys(clash).length) setConflicts((cur) => ({ ...cur, ...clash }))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs when a read lands
  }, [saved])

  const queryClient = useQueryClient()
  useEffect(() => {
    if (!exam || !canEdit) return
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') void queryClient.invalidateQueries({ queryKey: ['exam-scores', exam.examId] })
    }, REFRESH_MS)
    return () => clearInterval(t)
  }, [exam, canEdit, queryClient])

  const keep = useCallback(
    (id: string, edit: MarkEdit | null) => {
      if (!draft) return
      const next = { ...kept.current }
      if (edit) next[id] = { edit, at: Date.now() }
      else delete next[id]
      kept.current = next
      writeKept(draft, next)
    },
    [draft],
  )

  const write = useCallback(
    async (id: string, edit: MarkEdit) => {
      if (!exam || !mp) return
      const diff = markSheetDiff({ [id]: edit }, saved, mp)
      if (!diff.creates.length && !diff.patches.length && !diff.deletes.length) {
        keep(id, null)
        return
      }
      setSave({ state: 'saving' })
      try {
        if (diff.creates.length) {
          const r = await createBulkExamScores(exam.examId, schoolId, {
            correlationId: newUuid(),
            scores: diff.creates.map((c) =>
              c.notTaking
                ? { examCourseId: mp.examCourseId, enrollmentId: c.enrollmentId, notTaking: true }
                : { examCourseId: mp.examCourseId, enrollmentId: c.enrollmentId, rawScore: c.rawScore, ...(c.componentScores ? { componentScores: c.componentScores } : {}) },
            ),
          })
          if (r.totalFailed > 0) throw new Error('refused')
        }
        // With sheets on, a change names the version it read, so it can't land over one this page never saw.
        const read = hasSheets ? saved.get(id)?.version : undefined
        for (const p of diff.patches) await updateExamScore(exam.examId, schoolId, p.scoreId, { ...markPatchBody(p), ...(read ? { expectedVersion: read } : {}) })
        for (const d of diff.deletes) await deleteExamScore(exam.examId, d.scoreId, schoolId, read)
        own.current.add(id)
        keep(id, null)
        setSave((s) => ({ state: 'saved', at: Date.now(), failed: s.failed?.filter((x) => x !== id) }))
      } catch {
        keep(id, edit)
        setSave((s) => ({ state: 'failed', at: s.at, failed: [...new Set([...(s.failed ?? []), id])] }))
      } finally {
        await queryClient.invalidateQueries({ queryKey: ['exam-scores', exam.examId] })
      }
    },
    [exam, mp, saved, schoolId, keep, queryClient, hasSheets],
  )

  // Back online: rows kept on this device while the server was out of reach go now.
  useEffect(() => {
    const send = () => {
      for (const [id, row] of Object.entries(kept.current)) if (isIn(row.edit, parts)) void write(id, row.edit)
    }
    window.addEventListener('online', send)
    return () => window.removeEventListener('online', send)
  }, [parts, write])

  /** Puts one row's edit on the sheet: saved when every part is in, kept here while a part is blank, never sent while impossible. */
  const setRow = useCallback(
    (id: string, edit: MarkEdit) => {
      setEdits((cur) => ({ ...cur, [id]: edit }))
      if (conflicts[id]) return
      if (!edit.notTaking && parts.some((p) => scoreProblem(typedOf(edit, p.code), p))) return
      const empty = !edit.notTaking && parts.every((p) => typedOf(edit, p.code).trim() === '')
      if (isIn(edit, parts) || empty) void write(id, edit)
      else keep(id, edit)
    },
    [conflicts, parts, write, keep],
  )

  const setScore = useCallback((id: string, code: string, value: string) => setRow(id, withTyped(edits[id], code, value)), [edits, setRow])

  const resolve = useCallback(
    (id: string, use: 'theirs' | 'mine') => {
      const c = conflicts[id]
      if (!c) return
      setConflicts((cur) => {
        const { [id]: _gone, ...rest } = cur
        return rest
      })
      bump([id])
      if (use === 'theirs') {
        setEdits((cur) => ({ ...cur, [id]: c.theirs }))
        keep(id, null)
      } else {
        setEdits((cur) => ({ ...cur, [id]: c.mine }))
        void write(id, c.mine)
      }
    },
    [conflicts, keep, write, bump],
  )

  /** Bring scores in: every row at once, one bulk write. The page's rows take the new values only once the server has them. */
  const addMany = useCallback(
    async (batch: Record<string, MarkEdit>): Promise<boolean> => {
      if (!exam || !mp) return false
      const sendable = Object.fromEntries(Object.entries(batch).filter(([, e]) => isIn(e, parts)))
      const diff = markSheetDiff(sendable, saved, mp)
      try {
        if (diff.creates.length) {
          const r = await createBulkExamScores(exam.examId, schoolId, {
            correlationId: newUuid(),
            scores: diff.creates.map((c) =>
              c.notTaking
                ? { examCourseId: mp.examCourseId, enrollmentId: c.enrollmentId, notTaking: true }
                : { examCourseId: mp.examCourseId, enrollmentId: c.enrollmentId, rawScore: c.rawScore, ...(c.componentScores ? { componentScores: c.componentScores } : {}) },
            ),
          })
          if (r.totalFailed > 0) throw new Error('refused')
        }
        for (const p of diff.patches) await updateExamScore(exam.examId, schoolId, p.scoreId, markPatchBody(p))
        for (const id of Object.keys(sendable)) own.current.add(id)
        setEdits((cur) => ({ ...cur, ...sendable }))
        bump(Object.keys(sendable))
        return true
      } catch {
        return false
      } finally {
        await queryClient.invalidateQueries({ queryKey: ['exam-scores', exam.examId] })
      }
    },
    [exam, mp, parts, saved, schoolId, queryClient, bump],
  )

  const retry = useCallback(() => {
    for (const id of save.failed ?? []) if (edits[id]) void write(id, edits[id]!)
  }, [save.failed, edits, write])

  const [sending, setSending] = useState<'idle' | 'busy' | 'failed'>('idle')
  const send = useCallback(
    async (acknowledgeMissing: boolean) => {
      setSending('busy')
      try {
        for (const x of toSend(sheets)) {
          await move.mutateAsync({ action: 'submit', examCourseId: x.examCourseId, sectionId: x.sectionId, part: x.part, expectedVersion: x.version, ...(acknowledgeMissing ? { acknowledgeMissing } : {}) })
        }
        setSending('idle')
      } catch {
        setSending('failed')
      }
    },
    [sheets, move],
  )

  const loading = (!!paper && sheetRead.state === 'loading') || (!!mp && !!order.length && scores.isComplete && ready !== seedKey) || sectionQuery.isLoading || pickQuery.isLoading || roster.isLoading || enrolQuery.isLoading || (!!exam && scores.isLoading)
  const error = sectionQuery.error ?? pickQuery.error ?? roster.error ?? enrolQuery.error ?? scores.error ?? (sheetRead.state === 'failed' || sheetRead.state === 'refused' ? new Error('sheets') : null)

  return {
    ctx,
    section,
    exam,
    paper,
    parts,
    rows,
    order,
    edits,
    saved,
    conflicts,
    rev,
    save,
    keptCount: () => Object.keys(kept.current).length,
    canEdit,
    canType: (code: string) => canEdit && (!hasSheets || partOpen(sheets, code)),
    sheets: hasSheets
      ? {
          stage: stageOf(sheets),
          returned: returnedNote(sheets),
          sentAt: sentAt(sheets),
          toSend: toSend(sheets),
          sending,
          send,
        }
      : null,
    reader,
    isAdmin,
    denied: !perms.view || !canRoster || (scoped && ownStaff.isSuccess && !teachesHere),
    missing: !loading && !error && !!section && pickQuery.isSuccess && !pickQuery.data,
    loading,
    error,
    setScore,
    setRow,
    addMany,
    resolve,
    retry,
    reload: () => {
      void sectionQuery.refetch()
      void pickQuery.refetch()
      void roster.refetch()
      void enrolQuery.refetch()
      void scores.refetch()
      sheetRead.refetch()
    },
  }
}
