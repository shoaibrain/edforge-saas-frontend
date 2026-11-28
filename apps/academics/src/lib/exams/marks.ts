/**
 * Mark sheet rules (plan §4.2, R3, R30). Saved marks are the exam's scores
 * read once to the end and grouped by paper; a sheet's edits are diffed into
 * new marks (bulk POST), changed single-part marks (PATCH) and changes the
 * backend cannot take yet (a saved Theory/Practical mark, or clearing a mark:
 * B10).
 */
import type { ExamComponentDto, ExamScoreResponseDto } from '@aibrains/shared-types'
import { newUuid } from './paging'

export type SavedScore = Pick<ExamScoreResponseDto, 'examScoreId' | 'examCourseId' | 'enrollmentId' | 'rawScore'> &
  Partial<Pick<ExamScoreResponseDto, 'componentScores' | 'updatedAt' | 'version'>>

export interface MarkPaper {
  examCourseId: string
  maxMarks: number
  passingMarks: number
  components?: ExamComponentDto[]
}

/** One student's typed marks: `text` for a single-part paper, `components` by part code for a split one. */
export interface MarkEdit {
  text?: string
  components?: Record<string, string>
}

/**
 * Scores grouped paper → enrolment. Legacy duplicates (two rows for one
 * student and paper) keep the most recently updated row, so a duplicate never
 * counts twice.
 */
export function groupScoresByPaper<S extends SavedScore>(scores: readonly S[]): Map<string, Map<string, S>> {
  const out = new Map<string, Map<string, S>>()
  for (const s of scores) {
    let paper = out.get(s.examCourseId)
    if (!paper) out.set(s.examCourseId, (paper = new Map()))
    const prev = paper.get(s.enrollmentId)
    if (!prev || (s.updatedAt ?? '') > (prev.updatedAt ?? '')) paper.set(s.enrollmentId, s)
  }
  return out
}

/** The edit a saved score shows as, so an untouched row diffs to nothing. */
export function editFromSaved(saved: SavedScore | undefined, paper: MarkPaper): MarkEdit {
  const parts = paper.components ?? []
  if (parts.length > 0) {
    const components: Record<string, string> = {}
    for (const p of parts) {
      const v = saved?.componentScores?.[p.code]
      components[p.code] = v == null ? '' : String(v)
    }
    return { components }
  }
  return { text: saved ? String(saved.rawScore) : '' }
}

function parseMark(text: string | undefined, max: number): { value: number | null; ok: boolean } {
  const t = (text ?? '').trim()
  if (t === '') return { value: null, ok: true }
  const n = Number(t)
  if (!Number.isFinite(n) || n < 0 || n > max) return { value: null, ok: false }
  return { value: n, ok: true }
}

export type MarkRowState = 'notMarked' | 'passed' | 'belowPart' | 'invalid' | 'incomplete'

export interface EvaluatedRow {
  state: MarkRowState
  /** Σ parts, or the single mark; null when nothing valid is typed. */
  total: number | null
  /** Part code → mark, for a complete split row. */
  parts?: Record<string, number>
  /** Codes of parts whose value is out of range. */
  badParts: string[]
}

/** Not marked / passed / below a pass mark (a part's on split papers) / a mark out of range / a split row half filled. */
export function markRowState(edit: MarkEdit | undefined, paper: MarkPaper): EvaluatedRow {
  const parts = paper.components ?? []
  if (parts.length > 0) {
    let filled = 0
    let sum = 0
    let below = false
    const values: Record<string, number> = {}
    const badParts: string[] = []
    for (const p of parts) {
      const raw = edit?.components?.[p.code]
      if ((raw ?? '').trim() === '') continue
      const { value, ok } = parseMark(raw, p.fullMarks)
      if (!ok || value === null) {
        badParts.push(p.code)
        continue
      }
      filled += 1
      sum += value
      values[p.code] = value
      if (value < p.passMarks) below = true
    }
    if (badParts.length > 0) return { state: 'invalid', total: null, badParts }
    if (filled === 0) return { state: 'notMarked', total: null, badParts }
    if (filled < parts.length) return { state: 'incomplete', total: sum, badParts }
    return { state: below ? 'belowPart' : 'passed', total: sum, parts: values, badParts }
  }
  const { value, ok } = parseMark(edit?.text, paper.maxMarks)
  if (!ok) return { state: 'invalid', total: null, badParts: [] }
  if (value === null) return { state: 'notMarked', total: null, badParts: [] }
  return { state: value < paper.passingMarks ? 'belowPart' : 'passed', total: value, badParts: [] }
}

export interface MarkCreate {
  enrollmentId: string
  rawScore: number
  componentScores?: Record<string, number>
}

export interface MarkPatch {
  scoreId: string
  enrollmentId: string
  rawScore: number
}

export type BlockedReason = 'splitEdit' | 'clear'

export interface MarkSheetDiff {
  creates: MarkCreate[]
  patches: MarkPatch[]
  blocked: Array<{ enrollmentId: string; reason: BlockedReason }>
  invalid: string[]
}

function sameParts(a: Record<string, number> | undefined, b: Record<string, number>): boolean {
  const ak = Object.keys(a ?? {})
  const bk = Object.keys(b)
  if (ak.length !== bk.length) return false
  return bk.every((k) => a?.[k] === b[k])
}

/**
 * New marks go to bulk POST; a changed single-part mark goes to PATCH (bulk
 * would write a duplicate row, R3); a changed split mark or a cleared mark is
 * blocked until B10.
 */
export function markSheetDiff(
  edits: Readonly<Record<string, MarkEdit>>,
  saved: ReadonlyMap<string, SavedScore>,
  paper: MarkPaper,
): MarkSheetDiff {
  const out: MarkSheetDiff = { creates: [], patches: [], blocked: [], invalid: [] }
  const split = (paper.components ?? []).length > 0
  for (const [enrollmentId, edit] of Object.entries(edits)) {
    const row = markRowState(edit, paper)
    const existing = saved.get(enrollmentId)
    if (row.state === 'invalid' || row.state === 'incomplete') {
      out.invalid.push(enrollmentId)
      continue
    }
    if (row.state === 'notMarked' || row.total === null) {
      if (existing) out.blocked.push({ enrollmentId, reason: 'clear' })
      continue
    }
    if (!existing) {
      out.creates.push(split ? { enrollmentId, rawScore: row.total, componentScores: row.parts } : { enrollmentId, rawScore: row.total })
      continue
    }
    if (split) {
      if (!sameParts(existing.componentScores, row.parts ?? {})) out.blocked.push({ enrollmentId, reason: 'splitEdit' })
      continue
    }
    if (existing.rawScore !== row.total) out.patches.push({ scoreId: existing.examScoreId, enrollmentId, rawScore: row.total })
  }
  return out
}

/** Edits that differ from what is saved (what "unsaved changes" counts). */
export function dirtyRows(edits: Readonly<Record<string, MarkEdit>>, saved: ReadonlyMap<string, SavedScore>, paper: MarkPaper): string[] {
  return Object.entries(edits)
    .filter(([id, edit]) => {
      const base = editFromSaved(saved.get(id), paper)
      if (paper.components?.length) return paper.components.some((p) => (edit.components?.[p.code] ?? '').trim() !== (base.components?.[p.code] ?? ''))
      return (edit.text ?? '').trim() !== (base.text ?? '')
    })
    .map(([id]) => id)
}

export const MARKS_CHUNK = 250

export function chunk<T>(items: readonly T[], size = MARKS_CHUNK): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/** A chunk's identity: the same marks for the same students, in any order. */
export function chunkSignature(examCourseId: string, items: readonly MarkCreate[]): string {
  return `${examCourseId}|${items
    .map((c) => `${c.enrollmentId}=${c.rawScore}${c.componentScores ? JSON.stringify(Object.entries(c.componentScores).sort()) : ''}`)
    .sort()
    .join(',')}`
}

/**
 * One correlationId per chunk, reused unchanged when the identical chunk is
 * sent again (a retry after a timeout), so the server can recognise it (R30).
 * A changed chunk gets a fresh id. `store` lives as long as the sheet.
 */
export function correlationIdFor(store: Map<string, string>, signature: string, make: () => string = newUuid): string {
  const known = store.get(signature)
  if (known) return known
  const id = make()
  store.set(signature, id)
  return id
}

/**
 * Saves that landed between loading the sheet and saving it: rows whose saved
 * score moved (new version, new row, or a different mark) are left out and
 * flagged instead of overwritten.
 */
export function changedByOthers(before: ReadonlyMap<string, SavedScore>, after: ReadonlyMap<string, SavedScore>, ids: readonly string[]): string[] {
  return ids.filter((id) => {
    const a = before.get(id)
    const b = after.get(id)
    if (!a && !b) return false
    if (!a || !b) return true
    return a.examScoreId !== b.examScoreId || (a.version ?? 0) !== (b.version ?? 0) || a.rawScore !== b.rawScore
  })
}

export interface SubjectProgress {
  marked: number
  expected: number | null
  /** 0–100, or null when expected is unknown or zero. */
  pct: number | null
}

/** Marked = distinct students with a saved mark (duplicates do not inflate); expected comes from the roster. */
export function subjectProgress(saved: ReadonlyMap<string, SavedScore> | undefined, expected: number | null): SubjectProgress {
  const marked = saved?.size ?? 0
  const pct = expected && expected > 0 ? Math.min(100, Math.round((marked / expected) * 100)) : null
  return { marked, expected, pct }
}
