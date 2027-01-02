/**
 * Enter scores for one class (design `academics-classes-marks`): the class,
 * the exam paper it scores now (the exam asked for, else the first in
 * progress with a paper for its course), its students' enrolments, and the
 * paper's saved scores. A row saves on its own as soon as every part the
 * reader scores is in, so two scorers of one split paper each save their own;
 * until then, and until the server has it, it is kept on this device
 * (score-draft). One write per row runs at a time. A row someone else saved
 * after this page read it is not written over: it waits for the reader to
 * keep theirs or use their own.
 */
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useExamScoreSheets, useMoveScoreSheet } from '@edforge/api-client/hooks'
import type { EnrollmentResponseDto, ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import type { RosterStudentWave1 } from '../types/wave1'
import { ABACContext, usePermission } from '@edforge/abac'
import { useExamsContext } from './useExamsContext'
import { examScoreKeys, useExamScoresAll, markPatchBody, type AllExamScores } from './useExamScores'
import { useSection, useSectionRoster } from './useSections'
import { getOwnStaffId } from '../services/staff.service'
import { createBulkExamScores, getEnrollments, getExam, getExamCourses, getExams, updateExamScore } from '../services/academics.service'
import { deleteReadScore } from '../services/exam-score-delete'
import { mapLimit, newUuid, readAllPages } from '../lib/exams/paging'
import { changedByOthers, editFromSaved, markSheetDiff, type MarkEdit, type MarkPaper, type SavedScore } from '../lib/exams/marks'
import { isIn, overSaved, partsOf, pickPaper, scoreProblem, typedOf, withTyped, type ScorePart } from '../lib/exams/enter-scores'
import { partOpen, returnedNote, sentAt, stageOf, toSend } from '../lib/exams/sheets'
import { readKept, scoreDraftKey, sortKept, versionOf, writeKept, type KeptRow } from '../lib/exams/score-draft'

const ACTIVE = new Set(['enrolled', 'active', 'pending'])
const REFRESH_MS = 30_000

export interface ScoreRow {
  enrollmentId: string
  studentId: string
  name: string
  studentNumber?: string
  /** The roll number in the class: the exam number off the answer book's cover. */
  examNumber?: string
}

export interface Conflict {
  /** The row as the other save left it. */
  theirs: MarkEdit
  mine: MarkEdit
  at?: string
}

type SaveState = 'idle' | 'saving' | 'saved' | 'failed'

/** A row kept on this device that the server doesn't hold: it couldn't be sent, or a part is still blank. */
type Unsaved = 'unsent' | 'partial'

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
      return e ? [{ enrollmentId: e.enrollmentId, studentId: s.studentId, name: s.studentName ?? s.studentNumber ?? '', studentNumber: s.studentNumber, examNumber: (s as RosterStudentWave1).rollNumber ?? undefined }] : []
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
    !!exam && exam.status === 'in_progress' && perms.enterMarks && !reader && teachesHere && !!scores.data?.complete && (!hasSheets || sheets.some((x) => x.allowed.includes('edit')))
  /** The parts the reader scores: all of them, unless the sheets give them only some. */
  const mine = useMemo(() => {
    const open = hasSheets ? parts.filter((p) => partOpen(sheets, p.code)) : parts
    return open.length ? open : parts
  }, [hasSheets, sheets, parts])
  const sheetsSettled = sheetRead.state !== 'loading'

  const [edits, setEditState] = useState<Record<string, MarkEdit>>({})
  // Read by writes and by a second change to a row before the next render.
  const editsRef = useRef(edits)
  const setEdits = useCallback((change: (cur: Record<string, MarkEdit>) => Record<string, MarkEdit>) => {
    editsRef.current = change(editsRef.current)
    setEditState(editsRef.current)
  }, [])
  // Bumped when a row changes from outside the box (a newer read, a clash settled), so its box shows the new value.
  const [rev, setRev] = useState<Record<string, number>>({})
  const bump = useCallback((ids: readonly string[]) => setRev((cur) => Object.fromEntries([...Object.entries(cur), ...ids.map((id) => [id, (cur[id] ?? 0) + 1])])), [])
  const [ready, setReady] = useState('')
  const [conflicts, setConflictState] = useState<Record<string, Conflict>>({})
  const clashRef = useRef(conflicts)
  const setConflicts = useCallback((change: (cur: Record<string, Conflict>) => Record<string, Conflict>) => {
    clashRef.current = change(clashRef.current)
    setConflictState(clashRef.current)
  }, [])
  const [keptRows, setKeptRows] = useState<Record<string, KeptRow>>({})
  /** The latest edit of each row being written. */
  const [queued, setQueued] = useState<readonly string[]>([])
  const queue = useRef(new Map<string, MarkEdit>())
  const [savedAt, setSavedAt] = useState(0)
  const base = useRef(new Map<string, SavedScore | undefined>())
  const own = useRef(new Set<string>())
  const kept = useRef<Record<string, KeptRow>>({})
  const seeded = useRef('')
  const flushed = useRef('')
  const draft = exam && paper ? scoreDraftKey(exam.examId, paper.examCourseId, sectionId) : null

  const putKept = useCallback(
    (next: Record<string, KeptRow>) => {
      kept.current = next
      setKeptRows(next)
      if (draft) writeKept(draft, next)
    },
    [draft],
  )
  const keep = useCallback(
    (id: string, edit: MarkEdit | null) => {
      const next = { ...kept.current }
      // A row already kept stays typed over the version it was first typed over.
      if (edit) {
        const had = base.current.get(id)
        next[id] = { edit, version: next[id] ? next[id].version : versionOf(had), over: next[id] ? next[id].over : mp ? editFromSaved(had, mp) : undefined, at: Date.now() }
      }
      else delete next[id]
      putKept(next)
    },
    [putKept, mp],
  )

  // Seed once per paper: saved scores, then rows kept on this device that the server doesn't hold.
  const seedKey = `${exam?.examId}|${paper?.examCourseId}|${order.join(',')}`
  useEffect(() => {
    if (!mp || !scores.isComplete || !sheetsSettled || !order.length || seeded.current === seedKey) return
    seeded.current = seedKey
    const { unsent, clashed } = sortKept(
      draft ? readKept(draft) : {},
      saved,
      (s, edit) => sameEdit(editFromSaved(s, mp), edit, mine),
      (s, over) => mine.length < parts.length && sameEdit(editFromSaved(s, mp), over ?? editFromSaved(undefined, mp), mine),
    )
    putKept({ ...unsent, ...clashed })
    const next: Record<string, MarkEdit> = {}
    for (const id of order) {
      base.current.set(id, saved.get(id))
      const row = kept.current[id]
      next[id] = row ? overSaved(row.edit, editFromSaved(saved.get(id), mp), mine, parts) : editFromSaved(saved.get(id), mp)
    }
    setEdits(() => next)
    setConflicts(() => Object.fromEntries(Object.entries(clashed).map(([id, row]) => [id, { theirs: editFromSaved(saved.get(id), mp), mine: row.edit, at: saved.get(id)?.updatedAt }])))
    setReady(seedKey)
  }, [seedKey, mp, scores.isComplete, sheetsSettled, order, saved, draft, parts, mine, putKept, setEdits, setConflicts])

  // A newer read: rows this page wrote, or hasn't touched, take it; a touched row someone else changed waits.
  useEffect(() => {
    if (!mp || seeded.current !== seedKey) return
    const before = new Map([...base.current].filter((e): e is [string, SavedScore] => !!e[1]))
    const moved = changedByOthers(before, saved, order)
    if (!moved.length) return
    const quiet: Record<string, MarkEdit> = {}
    const clash: Record<string, Conflict> = {}
    const merged: Record<string, MarkEdit> = {}
    for (const id of moved) {
      const theirs = editFromSaved(saved.get(id), mp)
      const was = editFromSaved(base.current.get(id), mp)
      base.current.set(id, saved.get(id))
      if (own.current.has(id)) continue
      const typed = editsRef.current[id]
      if (sameEdit(typed, theirs, parts) || (!kept.current[id] && sameEdit(typed, was, parts))) quiet[id] = theirs
      // Another scorer's parts moved and the reader's didn't: theirs come in beside what is typed here.
      else if (typed && mine.length < parts.length && sameEdit(theirs, was, mine)) merged[id] = overSaved(typed, theirs, mine, parts)
      else clash[id] = { theirs, mine: typed ?? theirs, at: saved.get(id)?.updatedAt }
    }
    if (Object.keys(merged).length) {
      setEdits((cur) => ({ ...cur, ...merged }))
      const next = { ...kept.current }
      for (const [id, edit] of Object.entries(merged)) if (next[id]) next[id] = { ...next[id], edit, version: versionOf(base.current.get(id)), over: editFromSaved(base.current.get(id), mp) }
      putKept(next)
      bump(Object.keys(merged))
    }
    if (Object.keys(quiet).length) {
      setEdits((cur) => ({ ...cur, ...quiet }))
      for (const id of Object.keys(quiet)) if (kept.current[id]) keep(id, null)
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

  /** Sends one edit over the row as this page read it, then reads what the server holds. */
  const sendRow = useCallback(
    async (id: string, edit: MarkEdit) => {
      if (!exam || !mp) return
      const reread = () => queryClient.invalidateQueries({ queryKey: ['exam-scores', exam.examId] })
      const latest = () => (queryClient.getQueryData<AllExamScores>(examScoreKeys.everything(exam.examId, schoolId))?.byPaper.get(mp.examCourseId) as Map<string, SavedScore> | undefined)?.get(id)
      // A second attempt when the only save in between was another scorer's part.
      for (let again = mine.length < parts.length; ; again = false) {
        const had = base.current.get(id)
        const row = overSaved(edit, editFromSaved(had, mp), mine, parts)
        const diff = markSheetDiff({ [id]: row }, new Map(had ? [[id, had]] : []), mp, mine.length < parts.length)
        if (!diff.creates.length && !diff.patches.length && !diff.deletes.length) return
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
          const read = hasSheets ? had?.version : undefined
          for (const p of diff.patches) await updateExamScore(exam.examId, schoolId, p.scoreId, { ...markPatchBody(p), ...(read ? { expectedVersion: read } : {}) })
          for (const d of diff.deletes) await deleteReadScore(exam.examId, d.scoreId, schoolId, read)
          break
        } catch (error) {
          await reread()
          const now = latest()
          if (!again || versionOf(now) === versionOf(had) || !sameEdit(editFromSaved(now, mp), editFromSaved(had, mp), mine)) throw error
          base.current.set(id, now)
        }
      }
      own.current.add(id)
      await reread()
      if (queryClient.getQueryData(examScoreKeys.everything(exam.examId, schoolId))) base.current.set(id, latest())
      own.current.delete(id)
    },
    [exam, mp, schoolId, queryClient, hasSheets, mine, parts],
  )

  /** Writes a row, one write at a time; a change made meanwhile goes after it. */
  const write = useCallback(
    async (id: string, edit: MarkEdit) => {
      keep(id, edit)
      const running = queue.current.has(id)
      queue.current.set(id, edit)
      if (running) return
      setQueued([...queue.current.keys()])
      try {
        for (let next: MarkEdit | undefined = edit; next && !clashRef.current[id]; ) {
          const sent: MarkEdit = next
          await sendRow(id, sent)
          const row = kept.current[id]
          if (row && sameEdit(row.edit, sent, parts)) keep(id, null)
          else if (row) putKept({ ...kept.current, [id]: { ...row, version: versionOf(base.current.get(id)) } })
          const latest: MarkEdit = queue.current.get(id)!
          next = sameEdit(latest, sent, parts) ? undefined : latest
          setSavedAt(Date.now())
        }
      } catch {
        // The row stays kept: it is marked not saved until a later write gets through.
      } finally {
        queue.current.delete(id)
        setQueued([...queue.current.keys()])
      }
    },
    [keep, putKept, sendRow, parts],
  )

  /** Every part the reader scores is in, or they emptied theirs on a saved row. */
  const sendable = useCallback(
    (id: string, edit: MarkEdit) => {
      if (isIn(edit, mine)) return true
      const had = base.current.get(id)
      if (!had || !mp || edit.notTaking || !mine.every((p) => typedOf(edit, p.code).trim() === '')) return false
      return mine.length === parts.length || mine.some((p) => typedOf(editFromSaved(had, mp), p.code) !== '')
    },
    [mine, parts, mp],
  )
  const unsaved: Record<string, Unsaved> = {}
  for (const [id, row] of Object.entries(keptRows)) {
    if (queued.includes(id) || conflicts[id] || parts.some((p) => !row.edit.notTaking && scoreProblem(typedOf(row.edit, p.code), p))) continue
    unsaved[id] = sendable(id, row.edit) ? 'unsent' : 'partial'
  }

  const retry = useCallback(async () => {
    // Read first: a save whose answer was lost may already be there.
    if (exam && mp) {
      await queryClient.invalidateQueries({ queryKey: ['exam-scores', exam.examId] })
      const held = queryClient.getQueryData<AllExamScores>(examScoreKeys.everything(exam.examId, schoolId))?.byPaper.get(mp.examCourseId) as Map<string, SavedScore> | undefined
      for (const [id, row] of Object.entries(kept.current)) {
        const now = held?.get(id)
        if (now && sameEdit(editFromSaved(now, mp), row.edit, parts)) {
          base.current.set(id, now)
          keep(id, null)
        }
      }
    }
    for (const [id, row] of Object.entries(kept.current)) if (!clashRef.current[id] && sendable(id, row.edit)) void write(id, row.edit)
  }, [sendable, write, exam, mp, schoolId, parts, keep, queryClient])

  // Rows kept from an earlier visit go as soon as this page may type, and again when the connection returns.
  useEffect(() => {
    if (!canEdit || ready !== seedKey || flushed.current === seedKey) return
    flushed.current = seedKey
    void retry()
  }, [canEdit, ready, seedKey, retry])
  useEffect(() => {
    window.addEventListener('online', retry)
    return () => window.removeEventListener('online', retry)
  }, [retry])

  /** Puts one row's edit on the sheet: saved when every part is in, kept here until then, never sent while impossible. */
  const setRow = useCallback(
    (id: string, edit: MarkEdit) => {
      setEdits((cur) => ({ ...cur, [id]: edit }))
      if (clashRef.current[id]) {
        setConflicts((cur) => ({ ...cur, [id]: { ...cur[id]!, mine: edit } }))
        keep(id, edit)
      } else if (sendable(id, edit)) {
        void write(id, edit)
      } else {
        const empty = !edit.notTaking && mine.every((p) => typedOf(edit, p.code).trim() === '')
        keep(id, empty ? null : edit)
      }
    },
    [mine, write, keep, sendable, setEdits, setConflicts],
  )

  const setScore = useCallback((id: string, code: string, value: string) => setRow(id, withTyped(editsRef.current[id], code, value)), [setRow])

  const resolve = useCallback(
    (id: string, use: 'theirs' | 'mine') => {
      const c = clashRef.current[id]
      if (!c) return
      setConflicts((cur) => {
        const { [id]: _gone, ...rest } = cur
        return rest
      })
      bump([id])
      // Either way the kept row now sits over the version just shown.
      keep(id, null)
      setEdits((cur) => ({ ...cur, [id]: use === 'theirs' ? c.theirs : c.mine }))
      if (use === 'mine') setRow(id, c.mine)
    },
    [keep, bump, setRow, setConflicts, setEdits],
  )

  /** Bring scores in: every row at once, one bulk write. The page's rows take the new values only once the server has them. */
  const addMany = useCallback(
    async (batch: Record<string, MarkEdit>): Promise<'added' | 'changed' | 'failed' | 'partial'> => {
      if (!exam || !mp) return 'failed'
      const had = new Map([...base.current].filter((e): e is [string, SavedScore] => !!e[1]))
      // Only the parts the reader scores are taken from the sheet; the others stay as saved.
      const sendable = Object.fromEntries(Object.entries(batch).filter(([, e]) => isIn(e, mine)).map(([id, e]) => [id, overSaved(e, editFromSaved(had.get(id), mp), mine, parts)]))
      const ids = Object.keys(sendable)
      const diff = markSheetDiff(sendable, had, mp, mine.length < parts.length)
      const reread = () => queryClient.invalidateQueries({ queryKey: ['exam-scores', exam.examId] })
      const held = () => queryClient.getQueryData<AllExamScores>(examScoreKeys.everything(exam.examId, schoolId))?.byPaper.get(mp.examCourseId) as Map<string, SavedScore> | undefined
      try {
        // Read once more first: a score saved since the check is shown again, never written over.
        await queryClient.invalidateQueries({ queryKey: ['exam-scores', exam.examId] }, { throwOnError: true })
        const latest = held()
        if (latest && ids.some((id) => versionOf(latest.get(id)) !== versionOf(had.get(id)))) return 'changed'
        if (diff.creates.length) {
          const r = await createBulkExamScores(exam.examId, schoolId, {
            correlationId: newUuid(),
            ...(hasSheets ? { source: 'imported' as const } : {}),
            scores: diff.creates.map((c) =>
              c.notTaking
                ? { examCourseId: mp.examCourseId, enrollmentId: c.enrollmentId, notTaking: true }
                : { examCourseId: mp.examCourseId, enrollmentId: c.enrollmentId, rawScore: c.rawScore, ...(c.componentScores ? { componentScores: c.componentScores } : {}) },
            ),
          })
          if (r.totalFailed > 0) throw new Error('refused')
        }
        for (const p of diff.patches) {
          const read = hasSheets ? had.get(p.enrollmentId)?.version : undefined
          await updateExamScore(exam.examId, schoolId, p.scoreId, { ...markPatchBody(p), ...(read ? { expectedVersion: read } : {}) })
        }
      } catch {
        // "Nothing went in" is said only when a fresh read shows every score as it was.
        try {
          await queryClient.invalidateQueries({ queryKey: ['exam-scores', exam.examId] }, { throwOnError: true })
          const now = held()
          if (now && ids.every((id) => versionOf(now.get(id)) === versionOf(had.get(id)))) return 'failed'
        } catch {
          return 'partial'
        }
        return 'partial'
      }
      for (const id of ids) own.current.add(id)
      await reread()
      const now = held()
      for (const id of ids) {
        if (now) base.current.set(id, now.get(id))
        own.current.delete(id)
      }
      putKept(Object.fromEntries(Object.entries(kept.current).filter(([id]) => !sendable[id])))
      setEdits((cur) => ({ ...cur, ...sendable }))
      bump(ids)
      return 'added'
    },
    [exam, mp, parts, mine, schoolId, queryClient, bump, hasSheets, putKept, setEdits],
  )

  const state: SaveState = Object.values(unsaved).includes('unsent') ? 'failed' : queued.length ? 'saving' : savedAt ? 'saved' : 'idle'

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
  // A re-read that fails leaves the sheet up over what was last read: only a first read can take it away.
  const unread = [sectionQuery, pickQuery, roster, enrolQuery, scores].find((q) => q.data === undefined && q.error)
  const error = unread?.error ?? (sheetRead.state === 'failed' || sheetRead.state === 'refused' ? new Error('sheets') : null)

  return {
    ctx,
    section,
    exam,
    paper,
    parts,
    mine,
    rows,
    order,
    edits,
    saved,
    conflicts,
    rev,
    save: { state, failed: Object.keys(unsaved).filter((id) => unsaved[id] === 'unsent') },
    unsaved,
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
