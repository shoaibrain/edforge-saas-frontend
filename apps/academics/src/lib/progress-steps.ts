/**
 * Rules for the Progress page steps: the roll call (Take attendance), the
 * marks draft (Record marks) and the term check (Finalize). Pure, so the
 * steps and the tests share one implementation.
 */
import { readApiError } from '@edforge/api-client'
import type { MarkCell, MarkRow } from './progress'

// ---------------------------------------------------------------------------
// Roll call
// ---------------------------------------------------------------------------

export type RollStatus = 'present' | 'absent' | 'late' | 'excused' | 'remote' | 'half_day' | 'early_departure'

export interface RollEntry {
  status: RollStatus | null
  reason: string
  note: string
}

export interface RollServerRecord {
  studentId: string
  status: string
  excuseReason?: string
  notes?: string
  updatedAt?: string
  version?: number
  checkInTime?: string
}

export interface RollStudent {
  studentId: string
  name: string
  number: string
  /** The classroom roll number, when the school numbers its rolls. */
  roll?: string | null
}

/**
 * Statuses a row another classroom already marked can take. Since edforge#1748
 * every classroom records its own mark (the day's status comes from the first
 * attending one), so the other mark is a hint and nothing is held back.
 */
export const LOCK_ALLOWED: readonly RollStatus[] = ['present', 'absent', 'late', 'excused', 'remote', 'half_day', 'early_departure']
const NEEDS_REASON: readonly RollStatus[] = ['absent', 'excused']

function emptyEntry(): RollEntry {
  return { status: null, reason: '', note: '' }
}

export function entryFromServer(r: RollServerRecord | undefined): RollEntry {
  if (!r) return emptyEntry()
  return { status: r.status as RollStatus, reason: r.excuseReason ?? '', note: r.notes ?? '' }
}

export function entryChanged(entry: RollEntry, server: RollServerRecord | undefined): boolean {
  const base = entryFromServer(server)
  return entry.status !== base.status || entry.reason !== base.reason || entry.note.trim() !== base.note.trim()
}

export function needsReason(entry: RollEntry): boolean {
  // An absence saves without one; an excuse says what excuses it.
  return entry.status === 'excused' && !entry.reason
}

export interface RollCounts {
  /** Attending here: present and remote (R4-1: remote counts as present). */
  present: number
  /** Of `present`, those who joined from home. */
  remote: number
  absent: number
  tardy: number
  excused: number
  other: number
  unmarked: number
  /** Not marked here because another classroom already marked them today. */
  elsewhere: number
  needReason: number
}

export function rollCounts(ids: readonly string[], entries: Readonly<Record<string, RollEntry>>, lockedIds: ReadonlySet<string> = new Set()): RollCounts {
  const c: RollCounts = { present: 0, remote: 0, absent: 0, tardy: 0, excused: 0, other: 0, unmarked: 0, elsewhere: 0, needReason: 0 }
  for (const id of ids) {
    const e = entries[id] ?? emptyEntry()
    if (needsReason(e)) c.needReason += 1
    switch (e.status) {
      case null:
        if (lockedIds.has(id)) c.elsewhere += 1
        else c.unmarked += 1
        break
      case 'present':
        c.present += 1
        break
      case 'remote':
        c.present += 1
        c.remote += 1
        break
      case 'absent':
        c.absent += 1
        break
      case 'late':
        c.tardy += 1
        break
      case 'excused':
        c.excused += 1
        break
      default:
        c.other += 1
    }
  }
  return c
}

export type RollChip = 'all' | 'unmarked' | 'absentTardy' | 'note'
export type RollSort = 'name' | 'roll' | 'number' | 'unmarked'

/** A search matches the name, the classroom roll or the student ID, the same on both layouts (W2-C2). */
export function rollMatches(s: RollStudent, search: string | undefined): boolean {
  const q = search?.trim().toLowerCase() ?? ''
  return !q || s.name.toLowerCase().includes(q) || (s.roll ?? '').toLowerCase().includes(q) || s.number.toLowerCase().includes(q)
}

const byName = (a: RollStudent, b: RollStudent) => a.name.localeCompare(b.name)

/** Students with a roll first, in roll order (2 before 10); then the rest by name. */
export function byRoll(a: RollStudent, b: RollStudent): number {
  if (a.roll && b.roll) return a.roll.localeCompare(b.roll, undefined, { numeric: true }) || byName(a, b)
  if (a.roll || b.roll) return a.roll ? -1 : 1
  return byName(a, b)
}

export function filterRoll<S extends RollStudent>(
  students: readonly S[],
  entries: Readonly<Record<string, RollEntry>>,
  opts: { search?: string; chip?: RollChip },
): S[] {
  return students.filter((s) => {
    if (!rollMatches(s, opts.search)) return false
    const e = entries[s.studentId] ?? emptyEntry()
    switch (opts.chip) {
      case 'unmarked':
        return e.status === null
      case 'absentTardy':
        return e.status === 'absent' || e.status === 'late'
      case 'note':
        return !!e.note.trim() || !!e.reason
      default:
        return true
    }
  })
}

export function sortRoll<S extends RollStudent>(students: readonly S[], entries: Readonly<Record<string, RollEntry>>, sort: RollSort): S[] {
  const list = [...students]
  if (sort === 'roll') return list.sort(byRoll)
  if (sort === 'number') return list.sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }) || byName(a, b))
  if (sort === 'unmarked') {
    const rank = (s: S) => ((entries[s.studentId]?.status ?? null) === null ? 0 : 1)
    return list.sort((a, b) => rank(a) - rank(b) || byName(a, b))
  }
  return list.sort(byName)
}

/** Sets (or clears) the status of the students shown. Locked rows take only the statuses a lock allows. */
export function applyBulk(
  entries: Readonly<Record<string, RollEntry>>,
  ids: readonly string[],
  status: RollStatus | null,
  locked: ReadonlySet<string>,
): Record<string, RollEntry> {
  const next = { ...entries }
  for (const id of ids) {
    if (locked.has(id) && status !== null && !LOCK_ALLOWED.includes(status)) continue
    const prev = next[id] ?? emptyEntry()
    next[id] = status === null ? emptyEntry() : { ...prev, status, reason: NEEDS_REASON.includes(status) ? prev.reason : '' }
  }
  return next
}

export function setStatus(entry: RollEntry, status: RollStatus | null): RollEntry {
  if (status === null) return emptyEntry()
  return { ...entry, status, reason: NEEDS_REASON.includes(status) ? entry.reason : '' }
}

/** The records to send: every marked row that differs from what the server holds. */
export function changedRecords(
  ids: readonly string[],
  entries: Readonly<Record<string, RollEntry>>,
  server: ReadonlyMap<string, RollServerRecord>,
): Array<{ studentId: string; status: RollStatus; notes?: string; excuseReason?: string }> {
  const out: Array<{ studentId: string; status: RollStatus; notes?: string; excuseReason?: string }> = []
  for (const id of ids) {
    const e = entries[id]
    if (!e?.status || !entryChanged(e, server.get(id))) continue
    out.push({ studentId: id, status: e.status, notes: e.note.trim() || undefined, excuseReason: e.reason || undefined })
  }
  return out
}

/** Rows unmarked here that the server still holds: saving clears them there. */
export function clearedOnServer(ids: readonly string[], entries: Readonly<Record<string, RollEntry>>, server: ReadonlyMap<string, RollServerRecord>): string[] {
  return ids.filter((id) => server.has(id) && (entries[id]?.status ?? null) === null)
}

function signature(r: RollServerRecord | undefined): string {
  return r ? `${r.status}|${r.excuseReason ?? ''}|${r.notes ?? ''}` : ''
}

/** Students someone else saved since this day was opened, among those changed here. */
const REFUSED_DAY: Record<string, string> = {
  ATTENDANCE_DATE_IN_FUTURE: 'future',
  ATTENDANCE_DATE_OUTSIDE_YEAR: 'outsideYear',
  ATTENDANCE_YEAR_NOT_FOUND: 'outsideYear',
  ATTENDANCE_YEAR_MISMATCH: 'outsideYear',
  DATE_NOT_INSTRUCTIONAL: 'notSchoolDay',
  ATTENDANCE_STUDENT_NOT_ON_ROSTER: 'notOnRoster',
  IDEMPOTENCY_CONFLICT: 'changedSinceSent',
  ATTENDANCE_VERSION_CONFLICT: 'markChanged',
  SECTION_CLOSED: 'closed',
  SECTION_DELETED: 'gone',
  SECTION_NOT_FOUND: 'gone',
  ATTENDANCE_CONTENDED: 'busy',
  ATTENDANCE_POLICY_UNAVAILABLE: 'rulesUnavailable',
}

const REFUSED_STATUS: Record<number, string> = { 400: 'invalid', 403: 'notAllowed', 404: 'gone', 422: 'invalid' }

/** What to say when the server refuses a roll call, in our words by the kind of refusal: never the server's own message. */
export function rollRefusalText(error: unknown, t: (key: string, options?: Record<string, unknown>) => string): string {
  const { code, status } = readApiError(error)
  const kind = (code ? REFUSED_DAY[code] : undefined) ?? (status ? REFUSED_STATUS[status] : undefined) ?? 'other'
  return t(`classrooms.progress.roll.refused.${kind}`)
}

export function rollConflicts(
  loaded: ReadonlyMap<string, RollServerRecord>,
  latest: ReadonlyMap<string, RollServerRecord>,
  changedIds: readonly string[],
): string[] {
  return changedIds.filter((id) => signature(loaded.get(id)) !== signature(latest.get(id)))
}

// ---------------------------------------------------------------------------
// Record marks
// ---------------------------------------------------------------------------

export type MarkStatus = 'marked' | 'blank' | 'missing' | 'excused'

export interface MarkDraft {
  value: string
  status: MarkStatus
}

export function draftFromCell(cell: MarkCell | undefined): MarkDraft {
  switch (cell?.kind) {
    case 'mark':
      return { value: String(cell.earned), status: 'marked' }
    case 'missing':
      return { value: '', status: 'missing' }
    case 'excused':
      return { value: '', status: 'excused' }
    default:
      return { value: '', status: 'blank' }
  }
}

/** A typed value decides the status: a number is Marked, an empty box is Blank. */
export function typeMark(value: string): MarkDraft {
  return { value, status: value.trim() === '' ? 'blank' : 'marked' }
}

export function draftError(draft: MarkDraft, max: number): 'over' | 'nan' | 'negative' | null {
  if (draft.status !== 'marked' || draft.value.trim() === '') return null
  const n = Number(draft.value)
  if (!Number.isFinite(n)) return 'nan'
  if (n < 0) return 'negative'
  if (max > 0 && n > max) return 'over'
  return null
}

export function draftChanged(draft: MarkDraft, cell: MarkCell | undefined): boolean {
  const base = draftFromCell(cell)
  if (draft.status !== base.status) return true
  return draft.status === 'marked' && Number(draft.value) !== Number(base.value)
}

/** The points a draft counts for: its mark, zero when Missing, nothing when Blank or Excused. */
export function draftPoints(draft: MarkDraft, max: number): number | null {
  if (draft.status === 'missing') return 0
  if (draft.status !== 'marked' || draftError(draft, max)) return null
  const n = Number(draft.value)
  return draft.value.trim() === '' ? null : n
}

export interface MarksStats {
  counted: number
  average: number | null
  median: number | null
  high: number | null
  low: number | null
  below: number
}

export function marksStats(drafts: readonly MarkDraft[], max: number, passMark: number | null): MarksStats {
  const pts = drafts.map((d) => draftPoints(d, max)).filter((n): n is number => n !== null).sort((a, b) => a - b)
  if (pts.length === 0) return { counted: 0, average: null, median: null, high: null, low: null, below: 0 }
  const mid = Math.floor(pts.length / 2)
  const median = pts.length % 2 ? pts[mid] : (pts[mid - 1] + pts[mid]) / 2
  return {
    counted: pts.length,
    average: Math.round((pts.reduce((n, p) => n + p, 0) / pts.length) * 10) / 10,
    median,
    high: pts[pts.length - 1],
    low: pts[0],
    below: passMark === null || max <= 0 ? 0 : pts.filter((p) => (p / max) * 100 < passMark).length,
  }
}

export interface PastePreview {
  matched: Array<{ studentId: string; name: string; value: number }>
  over: Array<{ name: string; value: number }>
  unmatched: string[]
}

/**
 * Two columns pasted from a spreadsheet: who (student ID, else the exact
 * name) and the mark. Header lines and empty lines are skipped.
 */
export function parsePaste(text: string, roster: readonly RollStudent[], max: number): PastePreview {
  const byNumber = new Map(roster.filter((s) => s.number).map((s) => [s.number.toLowerCase(), s]))
  const byName = new Map<string, RollStudent | null>()
  for (const s of roster) {
    const k = s.name.toLowerCase()
    byName.set(k, byName.has(k) ? null : s)
  }
  const out: PastePreview = { matched: [], over: [], unmatched: [] }
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split(/\t|,/).map((c) => c.trim()).filter(Boolean)
    if (cells.length < 2) continue
    const value = Number(cells[cells.length - 1])
    if (!Number.isFinite(value)) continue
    const who = cells.slice(0, -1).join(' ')
    const s = byNumber.get(cells[0].toLowerCase()) ?? byName.get(who.toLowerCase()) ?? null
    if (!s) {
      out.unmatched.push(who)
      continue
    }
    if (value < 0 || (max > 0 && value > max)) out.over.push({ name: s.name, value })
    else out.matched.push({ studentId: s.studentId, name: s.name, value })
  }
  return out
}

export interface BulkGradeLine {
  studentId: string
  studentName?: string
  earnedPoints?: number
  isMissing?: boolean
  isExcused?: boolean
}

/**
 * The lines to save: every changed row. A Blank line replaces the student's
 * entry with one without points, which clears a mark. A new assessment with
 * no marks yet is saved as a blank line for everyone, so its column exists.
 */
export function bulkLines(
  roster: readonly RollStudent[],
  drafts: Readonly<Record<string, MarkDraft>>,
  original: Readonly<Record<string, MarkCell | undefined>>,
  isNew: boolean,
): BulkGradeLine[] {
  const lines: BulkGradeLine[] = []
  for (const s of roster) {
    const d = drafts[s.studentId]
    if (!d || !draftChanged(d, original[s.studentId])) continue
    const line: BulkGradeLine = { studentId: s.studentId, studentName: s.name }
    if (d.status === 'marked' && d.value.trim() !== '') line.earnedPoints = Number(d.value)
    if (d.status === 'missing') line.isMissing = true
    if (d.status === 'excused') line.isExcused = true
    lines.push(line)
  }
  if (lines.length === 0 && isNew) return roster.map((s) => ({ studentId: s.studentId, studentName: s.name }))
  return lines
}

// ---------------------------------------------------------------------------
// Finalize
// ---------------------------------------------------------------------------

export interface FinalizeSummary {
  ready: MarkRow[]
  noMarks: MarkRow[]
  alreadyFinal: MarkRow[]
  withBlanks: MarkRow[]
  below: number
}

export function finalizeSummary(rows: readonly MarkRow[]): FinalizeSummary {
  const current = rows.filter((r) => !r.left)
  const ready = current.filter((r) => r.term && !r.isFinal)
  return {
    ready,
    noMarks: current.filter((r) => !r.term && !r.isFinal),
    alreadyFinal: current.filter((r) => r.isFinal),
    withBlanks: ready.filter((r) => r.blanks > 0),
    below: ready.filter((r) => r.belowPass).length,
  }
}
