/**
 * The mark ledger's sheet (AC-10, plan §5.3.5): one paper and one grade, 50
 * students a page (the school's enrolments are never drained), optionally one
 * class of it. Saved marks come from the exam's scores read to the end (R3);
 * fields wait for that read.
 *
 * What is typed is kept on the device at once (per exam, paper and grade) and
 * sent a moment after the last keystroke while the device is online; offline
 * it waits and goes when the connection is back. Just before sending, the
 * scores are read again and rows someone else saved meanwhile are left out and
 * flagged with both marks. New marks go by bulk (one correlationId per chunk,
 * reused on retry), changed marks by PATCH, emptied marks and Exempt rows by
 * DELETE (A2). Rows with a mark out of range wait until fixed. Writes are
 * offered only while the exam is In progress, to people who may enter that
 * paper.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { EnrollmentResponseDto, ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { usePermission } from '@edforge/abac'
import type { ExamsContext } from '../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../hooks/useExamDetail'
import { useExamRosterPage } from '../../../hooks/useExamRosterPage'
import { useSaveMarks } from '../../../hooks/useExamScores'
import { useBulkSectionRosters, useSections, flattenSectionPages } from '../../../hooks/useSections'
import { blankEdit, changedByOthers, dirtyRows, editFromSaved, markRowState, markSheetDiff, notTakingEdit, type MarkEdit, type MarkPaper, type SavedScore } from '../../../lib/exams/marks'
import type { ExamAbilities } from '../../../lib/exams/abilities'
import type { ScoreErrorCode } from '../../../lib/exams/score-errors'
import { cleanOldDrafts, draftKey, readDraftEntry, savedSinceDraft, savedStamp, writeDraft } from './mark-draft'

export interface UseMarkSheetOptions {
  ctx: ExamsContext
  exam: ExamResponseDto
  data: ExamDetailData
  abilities: ExamAbilities
  paper: ExamCourseResponseDto | undefined
  grade: string
  /** One class of the grade (its register section), or the whole grade. */
  section?: string
}

/** A row someone else saved while it was being typed here: both marks, to keep one. */
export interface OtherSave {
  enrollmentId: string
  theirs: MarkEdit
  mine: MarkEdit
  at?: string
}

const SEND_AFTER_MS = 900

function useOnline(): boolean {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine !== false))
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}

const toPaper = (p: ExamCourseResponseDto): MarkPaper => ({ examCourseId: p.examCourseId, maxMarks: p.maxMarks, passingMarks: p.passingMarks, components: p.components })

export function useMarkSheet({ ctx, exam, data, abilities, paper, grade, section }: UseMarkSheetOptions) {
  const canRoster = usePermission('view', 'enrollment', ctx.schoolId)
  const online = useOnline()
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const cursor = cursors[cursors.length - 1]
  const [edits, setEdits] = useState<Record<string, MarkEdit>>({})
  const [others, setOthers] = useState<OtherSave[]>([])
  const [saveFailed, setSaveFailed] = useState<{ saved: number; failed: number; refusal?: ScoreErrorCode | null } | null>(null)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const seededFrom = useRef<string>('')

  const roster = useExamRosterPage({ schoolId: ctx.schoolId, yearId: exam.academicYearId, grade, search: '', cursor, enabled: canRoster && !!paper && !!grade })
  const sectionsQuery = useSections({ schoolId: ctx.schoolId, filters: { courseId: paper?.courseId, academicYearId: exam.academicYearId }, enabled: !!paper })
  const sections = useMemo(() => flattenSectionPages(sectionsQuery.data), [sectionsQuery.data])
  const rosters = useBulkSectionRosters(sections.map((s) => s.sectionId), ctx.schoolId)
  const rostersStamp = rosters.map((r) => r.dataUpdatedAt).join(',')
  const inSection = useMemo(() => {
    const m = new Map<string, { sectionId: string; studentNumber?: string }>()
    rosters.forEach((r, i) => {
      const s = sections[i]
      for (const st of r.data?.students ?? []) if (s) m.set(st.studentId, { sectionId: s.sectionId, studentNumber: st.studentNumber })
    })
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useQueries hands back a new array on every render; the rosters change only when one of them is read again
  }, [rostersStamp, sections])

  const mp = paper ? toPaper(paper) : null
  const saved = useMemo<Map<string, SavedScore>>(() => (paper ? (data.scores.data?.byPaper.get(paper.examCourseId) as Map<string, SavedScore> | undefined) ?? new Map() : new Map()), [paper, data.scores.data])
  const rows: EnrollmentResponseDto[] = useMemo(() => {
    const all = roster.data?.items ?? []
    return section ? all.filter((e) => inSection.get(e.studentId)?.sectionId === section || e.sectionId === section) : all
  }, [roster.data, section, inSection])

  const draft = paper && grade ? draftKey(exam.examId, paper.examCourseId, grade) : null
  useEffect(() => cleanOldDrafts(), [])

  // Seed from saved marks and the device's draft when the paper or page changes;
  // after a save, rows not typed since take the new saved value.
  const seedKey = `${paper?.examCourseId}|${grade}|${cursor ?? ''}`
  useEffect(() => {
    // Wait for the roster too: seeding before its rows arrive would mark the page seeded and drop the draft.
    if (!mp || !data.scores.isComplete || !roster.data) return
    const fresh = seededFrom.current !== seedKey
    const entry = fresh && draft ? readDraftEntry(draft) : null
    const kept: Record<string, MarkEdit> = {}
    const clashes: OtherSave[] = []
    // A draft typed over a save the server has since replaced is not applied: both saves are shown to choose from.
    for (const e of rows) {
      const mine = entry?.edits[e.enrollmentId]
      if (!entry || !mine) continue
      const now = saved.get(e.enrollmentId)
      if (dirtyRows({ [e.enrollmentId]: mine }, saved, mp).length === 0) continue
      if (savedSinceDraft(entry, e.enrollmentId, now)) clashes.push({ enrollmentId: e.enrollmentId, theirs: editFromSaved(now, mp), mine, at: now?.updatedAt })
      else kept[e.enrollmentId] = mine
    }
    if (clashes.length) setOthers((cur) => [...cur.filter((o) => !clashes.some((c) => c.enrollmentId === o.enrollmentId)), ...clashes])
    setEdits((cur) => {
      const dirty = fresh ? new Set<string>() : new Set(dirtyRows(cur, saved, mp))
      const next: Record<string, MarkEdit> = {}
      for (const e of rows) {
        next[e.enrollmentId] = dirty.has(e.enrollmentId) && cur[e.enrollmentId] ? cur[e.enrollmentId]! : kept[e.enrollmentId] ?? editFromSaved(saved.get(e.enrollmentId), mp)
      }
      return next
    })
    seededFrom.current = seedKey
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mp is derived from paper, which seedKey names
  }, [seedKey, rows, saved, data.scores.isComplete, roster.data])

  const dirty = mp ? dirtyRows(edits, saved, mp) : []
  const dirtyKey = dirty.map((id) => `${id}:${JSON.stringify(edits[id])}`).join('|')
  useEffect(() => {
    if (!draft || !mp || !data.scores.isComplete) return
    const stored = readDraftEntry(draft)
    const merged = { ...stored.edits }
    const bases = { ...stored.bases }
    for (const e of rows) {
      delete merged[e.enrollmentId]
      delete bases[e.enrollmentId]
    }
    for (const id of dirty) {
      merged[id] = edits[id]!
      bases[id] = savedStamp(saved.get(id))
    }
    writeDraft(draft, merged, bases)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dirtyKey names what changed
  }, [draft, dirtyKey, data.scores.isComplete])

  const writable = !!paper && abilities.enterMarks(paper.courseId) && canRoster
  const canType = writable && data.scores.isComplete
  const { save, saving } = useSaveMarks(exam.examId, exam.schoolId)

  const evals = rows.map((e) => ({ e, row: mp ? markRowState(edits[e.enrollmentId], mp) : null }))
  const ready = (id: string) => {
    const s = mp ? markRowState(edits[id], mp).state : 'invalid'
    return s !== 'invalid' && s !== 'incomplete'
  }
  const flagged = new Set(others.map((o) => o.enrollmentId))
  const sendable = dirty.filter((id) => ready(id) && !flagged.has(id))

  const setEdit = (enrollmentId: string, fn: (cur: MarkEdit | undefined) => MarkEdit) => {
    setSaveFailed(null)
    setEdits((cur) => ({ ...cur, [enrollmentId]: fn(cur[enrollmentId]) }))
  }

  /** EXM-3 Exempt: the student does not sit this paper (no marks, no NG). Off, the row goes back to its saved mark or a blank. */
  const setNotTaking = (enrollmentId: string, on: boolean) => {
    if (!mp) return
    const was = saved.get(enrollmentId)
    setEdit(enrollmentId, () => (on ? notTakingEdit(mp) : was && !was.notTaking ? editFromSaved(was, mp) : blankEdit(mp)))
  }

  /** Keeps one of two saves of the same row: theirs as saved, or this device's typed over it. */
  const resolveOther = (enrollmentId: string, keep: 'theirs' | 'mine') => {
    const o = others.find((x) => x.enrollmentId === enrollmentId)
    if (!o) return
    setOthers((cur) => cur.filter((x) => x.enrollmentId !== enrollmentId))
    setEdit(enrollmentId, () => (keep === 'theirs' ? o.theirs : o.mine))
  }

  const sendingRef = useRef(false)
  const send = useCallback(async () => {
    if (!mp || !paper || sendingRef.current || sendable.length === 0) return
    sendingRef.current = true
    try {
      setSaveFailed(null)
      const reread = await data.scores.refetch()
      const after = (reread.data?.byPaper.get(paper.examCourseId) as Map<string, SavedScore> | undefined) ?? new Map()
      const moved = changedByOthers(saved, after, sendable)
      if (moved.length) setOthers((cur) => [...cur, ...moved.map((id) => ({ enrollmentId: id, theirs: editFromSaved(after.get(id), mp), mine: edits[id]!, at: after.get(id)?.updatedAt }))])
      const keep = sendable.filter((id) => !moved.includes(id))
      const d = markSheetDiff(Object.fromEntries(keep.map((id) => [id, edits[id]!])), after, mp)
      if (d.creates.length + d.patches.length + d.deletes.length === 0) return
      const result = await save({ examCourseId: paper.examCourseId, creates: d.creates, patches: d.patches, deletes: d.deletes })
      if (result.errored || result.failed > 0) {
        setSaveFailed({ saved: result.created + result.patched + result.cleared, failed: Math.max(result.failed, 1), refusal: result.refusal })
        return
      }
      setSavedAt(Date.now())
      if (draft) {
        const stored = readDraftEntry(draft)
        const merged = { ...stored.edits }
        for (const id of keep) delete merged[id]
        writeDraft(draft, merged, stored.bases)
      }
    } finally {
      sendingRef.current = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dirtyKey names the edits
  }, [mp, paper, dirtyKey, saved, draft, others.length])

  const sendKey = sendable.map((id) => `${id}:${JSON.stringify(edits[id])}`).join('|')
  useEffect(() => {
    if (!canType || !online || !sendKey || saveFailed) return
    const timer = setTimeout(() => void send(), SEND_AFTER_MS)
    return () => clearTimeout(timer)
  }, [sendKey, canType, online, saveFailed, send])

  const lastSaved = useMemo(() => {
    let at = ''
    for (const s of saved.values()) if ((s.updatedAt ?? '') > at) at = s.updatedAt ?? ''
    return at ? Date.parse(at) : null
  }, [saved])

  return {
    paper,
    mp,
    parts: paper?.components?.length ? paper.components : null,
    grade,
    sections,
    inSection,
    roster,
    rows,
    evals,
    edits,
    setEdit,
    setNotTaking,
    saved,
    dirty,
    writable,
    canType,
    canRoster,
    online,
    saving,
    pending: dirty.length,
    others,
    resolveOther,
    saveFailed,
    retry: () => {
      setSaveFailed(null)
      void send()
    },
    savedAt: savedAt ?? lastSaved,
    cursors,
    setCursors,
  }
}

