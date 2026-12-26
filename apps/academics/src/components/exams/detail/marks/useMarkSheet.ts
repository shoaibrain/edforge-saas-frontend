/**
 * The mark sheet behind the Marks tab, shared by the desktop table and the
 * phone entry list (plan §5.3.5, #717 spec §5.3): one paper and one grade at
 * a time. The whole grade is read, so the section and filters count every
 * student; 50 are drawn at a time.
 * Saved marks come from the exam's scores read to the end (R3); fields wait
 * for that read. Just before saving, the scores are read again and rows
 * someone else saved since the row was filled are left out and flagged, what was
 * typed stays, and saving again replaces theirs. New marks go by bulk
 * (one correlationId per chunk, reused on retry), changed single-part marks by
 * PATCH, emptied marks and Not takings by DELETE (A2); a changed saved
 * Theory/Practical mark waits on the backend (B10). A write that fails keeps
 * its row on the sheet as typed, with the refusal named when it has a name.
 * Writes are offered only while the exam is In progress, to people who may
 * enter that paper.
 *
 * `keepDraft` (phone): unsaved marks are also kept on the device per exam,
 * paper and grade, and come back after a reload.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import type { EnrollmentResponseDto, ExamCourseResponseDto, ExamResponseDto } from '@aibrains/shared-types'
import { usePermission } from '@edforge/abac'
import type { ExamsContext } from '../../../../hooks/useExamsContext'
import type { ExamDetailData } from '../../../../hooks/useExamDetail'
import { useExamRoster } from '../../../../hooks/useExamRoster'
import { useSaveMarks } from '../../../../hooks/useExamScores'
import { useBulkSectionRosters, useSections, flattenSectionPages } from '../../../../hooks/useSections'
import { useDebounce } from '../../../../hooks/useDebounce'
import { averageOf } from './saved-line'
import { blankEdit, changedByOthers, dirtyRows, editFromSaved, markRowState, markSheetDiff, notTakingEdit, type MarkEdit, type MarkPaper, type SavedScore } from '../../../../lib/exams/marks'
import type { ExamAbilities } from '../../../../lib/exams/abilities'
import type { ExamDetailSearch } from '../../../../lib/exams/search'
import { useAcademicsI18n } from '../../../../lib/i18n'
import type { ScoreErrorCode } from '../../../../lib/exams/score-errors'
import { cleanOldDrafts, draftBase, draftEdit, draftKey, readDraft, writeDraft } from './mark-draft'

export type MarkChip = 'all' | 'todo' | 'done' | 'below' | 'check'

const PAGE_SIZE = 50

export interface UseMarkSheetOptions {
  ctx: ExamsContext
  exam: ExamResponseDto
  data: ExamDetailData
  abilities: ExamAbilities
  mine: ReadonlySet<string> | null
  search: ExamDetailSearch
  set: (patch: Partial<ExamDetailSearch>) => void
  keepDraft?: boolean
}

const toPaper = (p: ExamCourseResponseDto): MarkPaper => ({ examCourseId: p.examCourseId, maxMarks: p.maxMarks, passingMarks: p.passingMarks, components: p.components })

export function useMarkSheet({ ctx, exam, data, abilities, mine, search, set, keepDraft = false }: UseMarkSheetOptions) {
  const { t } = useAcademicsI18n()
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
  const [page, setPage] = useState(0)
  const [chip, setChip] = useState<MarkChip>('all')
  // `base` is the saved score each row was filled from: a later one there is someone else's.
  const [{ edits, base }, setSheet] = useState<{ edits: Record<string, MarkEdit>; base: ReadonlyMap<string, SavedScore> }>({ edits: {}, base: new Map() })
  const setEdits = (next: (cur: Record<string, MarkEdit>) => Record<string, MarkEdit>) => setSheet((s) => ({ ...s, edits: next(s.edits) }))
  const [guard, setGuard] = useState(false)
  const [othersChanged, setOthersChanged] = useState<string[]>([])
  // The last save that didn't go through, kept on the sheet until the next edit, save or discard (a toast is easy to miss).
  const [saveFailed, setSaveFailed] = useState<{ saved: number; failed: number; refusal?: ScoreErrorCode | null } | null>(null)
  const seededFrom = useRef<string>('')
  const seededSheet = useRef<string>('')
  const seen = useRef(new Map<string, EnrollmentResponseDto>())

  const roster = useExamRoster({ schoolId: ctx.schoolId, yearId: exam.academicYearId, grade, search: debounced, enabled: canRoster && !!paper })
  const sectionsQuery = useSections({ schoolId: ctx.schoolId, filters: { courseId: paper?.courseId, academicYearId: exam.academicYearId }, enabled: !!paper })
  const sections = useMemo(() => flattenSectionPages(sectionsQuery.data), [sectionsQuery.data])
  const rosters = useBulkSectionRosters(sections.map((s) => s.sectionId), ctx.schoolId)
  const rostersStamp = rosters.map((r) => r.dataUpdatedAt).join(',')
  const inSection = useMemo(() => {
    const m = new Map<string, { sectionId: string; section: string; roll?: string }>()
    rosters.forEach((r, i) => {
      const s = sections[i]
      for (const st of r.data?.students ?? []) if (s) m.set(st.studentId, { sectionId: s.sectionId, section: s.sectionNumber ?? s.sectionName ?? '', roll: (st as { rollNumber?: string }).rollNumber })
    })
    return m
    // eslint-disable-next-line react-hooks/exhaustive-deps -- useQueries hands back a new array on every render; the rosters change only when one of them is read again
  }, [rostersStamp, sections])
  const rostersLoaded = rosters.every((r) => !r.isLoading)

  const mp = paper ? toPaper(paper) : null
  const saved = useMemo<Map<string, SavedScore>>(() => (paper ? (data.scores.data?.byPaper.get(paper.examCourseId) as Map<string, SavedScore> | undefined) ?? new Map() : new Map()), [paper, data.scores.data])
  const enrolled: EnrollmentResponseDto[] = useMemo(() => roster.data?.items ?? [], [roster.data])
  const rows = useMemo(() => (search.section ? enrolled.filter((e) => inSection.get(e.studentId)?.sectionId === search.section) : enrolled), [enrolled, search.section, inSection])

  const draft = keepDraft && paper ? draftKey(exam.examId, paper.examCourseId, grade) : null
  useEffect(() => {
    if (keepDraft) cleanOldDrafts()
  }, [keepDraft])

  // Seed from saved marks when the paper, grade or search changes (and, on a phone,
  // from the draft kept on the device); after a save, rows the operator has
  // not touched take the new saved value.
  const seedKey = `${paper?.examCourseId}|${grade}|${debounced}`
  useEffect(() => {
    // Rows kept from the last search must not be taken as this search's: its draft would be skipped.
    if (!mp || !data.scores.isComplete || roster.isPlaceholderData) return
    const fresh = seededFrom.current !== seedKey
    // A score typed while a search was on its way stays typed when the rows change.
    const sheetKey = `${paper?.examCourseId}|${grade}`
    const sameSheet = seededSheet.current === sheetKey
    const kept = fresh && draft ? readDraft(draft) : {}
    setSheet((cur) => {
      // Typed: no longer what the row was filled from, and not what is saved now.
      const typed = new Set(sameSheet ? dirtyRows(cur.edits, saved, mp).filter((id) => dirtyRows({ [id]: cur.edits[id]! }, cur.base, mp).length > 0) : [])
      const next: Record<string, MarkEdit> = {}
      const from = new Map<string, SavedScore>()
      for (const id of typed) {
        next[id] = cur.edits[id]!
        const had = cur.base.get(id)
        if (had) from.set(id, had)
      }
      for (const e of enrolled) {
        const id = e.enrollmentId
        const stays = typed.has(id) && !!cur.edits[id]
        const had = stays ? cur.base.get(id) : kept[id] ? draftBase(kept[id], saved.get(id)) : saved.get(id)
        if (had) from.set(id, had)
        next[id] = stays ? cur.edits[id]! : kept[id] ? draftEdit(kept[id]) : editFromSaved(saved.get(id), mp)
      }
      return { edits: next, base: from }
    })
    seededFrom.current = seedKey
    seededSheet.current = sheetKey
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mp is derived from paper, which seedKey names
  }, [seedKey, enrolled, saved, data.scores.isComplete, roster.isPlaceholderData])

  const dirty = mp ? dirtyRows(edits, saved, mp) : []

  // Keep what is typed on the device; merged with entries for students a search has hidden.
  const dirtyKey = dirty.map((id) => `${id}:${JSON.stringify(edits[id])}`).join('|')
  useEffect(() => {
    if (!draft || !mp || !data.scores.isComplete) return
    const merged = { ...readDraft(draft) }
    for (const e of enrolled) delete merged[e.enrollmentId]
    for (const id of dirty) merged[id] = { ...edits[id]!, over: base.get(id)?.version ?? 0 }
    writeDraft(draft, merged)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- dirtyKey names what changed
  }, [draft, dirtyKey, data.scores.isComplete])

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

  // A row with an unsaved score stays on screen even when the search's results leave it out.
  for (const e of rows) seen.current.set(e.enrollmentId, e)
  const onPage = new Set(rows.map((e) => e.enrollmentId))
  const carried = dirty.flatMap((id) => (onPage.has(id) ? [] : (seen.current.get(id) ?? [])))
  const listed = carried.length > 0 ? [...rows, ...carried] : rows

  const evals = listed.map((e) => ({ e, row: mp ? markRowState(edits[e.enrollmentId], mp) : null }))
  const needsCheck = (s: string | undefined) => s === 'belowPart' || s === 'invalid' || s === 'incomplete'
  const counts = {
    all: listed.length,
    todo: evals.filter((x) => x.row?.state === 'notMarked').length,
    done: evals.filter((x) => x.row && x.row.state !== 'notMarked').length,
    below: evals.filter((x) => x.row?.state === 'belowPart').length,
    check: evals.filter((x) => needsCheck(x.row?.state)).length,
  }
  const shown = evals.filter((x) => {
    switch (chip) {
      case 'todo':
        return x.row?.state === 'notMarked'
      case 'done':
        return !!x.row && x.row.state !== 'notMarked'
      case 'below':
        return x.row?.state === 'belowPart'
      case 'check':
        return needsCheck(x.row?.state)
      default:
        return true
    }
  })
  // A new list starts at its first page; a list that shrank while marking keeps to its last.
  const listKey = `${paper?.examCourseId}|${grade}|${debounced}|${search.section ?? ''}|${chip}`
  useEffect(() => setPage(0), [listKey])
  const pageStart = (length: number) => Math.min(page, Math.max(0, Math.ceil(length / PAGE_SIZE) - 1)) * PAGE_SIZE
  const pageOf = <T,>(list: T[]) => list.slice(pageStart(list.length), pageStart(list.length) + PAGE_SIZE)
  const pager = (length: number) => ({
    page: pageStart(length) / PAGE_SIZE,
    hasPrev: pageStart(length) > 0,
    hasNext: pageStart(length) + PAGE_SIZE < length,
    prev: () => setPage(pageStart(length) / PAGE_SIZE - 1),
    next: () => setPage(pageStart(length) / PAGE_SIZE + 1),
  })
  const diff = mp ? markSheetDiff(Object.fromEntries(dirty.map((id) => [id, edits[id]!])), saved, mp) : null

  const setEdit = (enrollmentId: string, fn: (cur: MarkEdit | undefined) => MarkEdit) => {
    setGuard(false)
    setSaveFailed(null)
    setEdits((cur) => ({ ...cur, [enrollmentId]: fn(cur[enrollmentId]) }))
  }

  /**
   * EXM-3: marks a student as not sitting this paper (no marks, no NG). Unticked,
   * the row goes back to its saved mark, or to a blank field to type one when
   * there is none or the saved score is itself Not taking.
   */
  const setNotTaking = (enrollmentId: string, on: boolean) => {
    if (!mp) return
    const was = saved.get(enrollmentId)
    setEdit(enrollmentId, () => (on ? notTakingEdit(mp) : was && !was.notTaking ? editFromSaved(was, mp) : blankEdit(mp)))
  }

  const discard = () => {
    if (!mp) return
    setSheet({ edits: Object.fromEntries(enrolled.map((e) => [e.enrollmentId, editFromSaved(saved.get(e.enrollmentId), mp)])), base: saved })
    setGuard(false)
    setSaveFailed(null)
    if (draft) writeDraft(draft, {})
  }

  // The saved state (S11-06): when the last full save went through, and the mean of the entered totals.
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const average = averageOf(evals.flatMap((x) => (x.row && (x.row.state === 'passed' || x.row.state === 'belowPart') && x.row.total !== null ? [x.row.total] : [])))

  const onSave = async () => {
    if (!mp || !paper || !diff || diff.invalid.length) return
    setSaveFailed(null)
    const reread = await data.scores.refetch()
    // Without a fresh read there is no telling what this save would replace.
    if (reread.isError) {
      setSaveFailed({ saved: 0, failed: dirty.length, refusal: null })
      return
    }
    const after = (reread.data?.byPaper.get(paper.examCourseId) as Map<string, SavedScore> | undefined) ?? new Map()
    const moved = changedByOthers(base, after, dirty)
    setOthersChanged(moved)
    // Told once: saving again replaces what they saved.
    setSheet((s) => {
      const from = new Map(s.base)
      for (const id of moved) {
        const theirs = after.get(id)
        if (theirs) from.set(id, theirs)
        else from.delete(id)
      }
      return { ...s, base: from }
    })
    const keep = new Set(dirty.filter((id) => !moved.includes(id)))
    const d = markSheetDiff(Object.fromEntries([...keep].map((id) => [id, edits[id]!])), after, mp)
    if (d.creates.length + d.patches.length + d.deletes.length === 0) return
    const result = await save({ examCourseId: paper.examCourseId, creates: d.creates, patches: d.patches, deletes: d.deletes })
    if (!result.errored && result.failed === 0) setSavedAt(Date.now())
    if (result.errored || result.failed > 0) setSaveFailed({ saved: result.created + result.patched + result.cleared, failed: Math.max(result.failed, 1), refusal: result.refusal })
    if (draft && !result.errored && result.failed === 0) {
      const merged = readDraft(draft)
      for (const id of keep) delete merged[id]
      writeDraft(draft, merged)
    }
  }

  const lock =
    exam.status === 'draft' || exam.status === 'scheduled'
      ? k('lockBefore')
      : exam.status === 'closed' || exam.status === 'published'
        ? k('lockAfter', { status: t(`examModule.status.${exam.status}`) })
        : paper && !abilities.enterMarks(paper.courseId) && mine && !mine.has(paper.courseId)
          ? k('lockNotYours', { grades: paperGrades.join(', ') })
          : null
  const parts = paper?.components?.length ? paper.components : null
  const myPapers = mine ? papers.filter((p) => mine.has(p.courseId)).map((p) => p.courseName).join(', ') : null
  const notInSection = sections.length > 0 && rostersLoaded ? rows.filter((e) => !inSection.has(e.studentId)).length : 0

  return {
    k,
    canRoster,
    papers,
    paper,
    mp,
    parts,
    paperGrades,
    grade,
    q,
    setQ,
    pageOf,
    pager,
    chip,
    setChip,
    edits,
    setEdit,
    setNotTaking,
    guard,
    setGuard,
    othersChanged,
    saveFailed,
    roster,
    sections,
    inSection,
    rostersLoaded,
    saved,
    rows: listed,
    dirty,
    writable,
    canType,
    saving,
    guarded,
    evals,
    counts,
    shown,
    diff,
    discard,
    onSave,
    lock,
    myPapers,
    notInSection,
    keptOnDevice: !!draft && dirty.length > 0,
    savedAt,
    average,
    currentSection: search.section,
    set,
  }
}

export type MarkSheet = ReturnType<typeof useMarkSheet>
