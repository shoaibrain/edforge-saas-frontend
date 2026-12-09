/**
 * Today from a person's jobs (Round 4, C-01): each job's content (lead,
 * teach, money) comes from the Today hook that already serves it, and this
 * joins them into one page:
 *
 * - the figures strip: every job's cards in job order, each card once;
 * - Needs you: every job's rows, each once, and none that repeats a figure
 *   already in the strip (the count lives on its tile; Needs you keeps the
 *   actions the strip does not show);
 * - the page has settled only when every job has.
 *
 * Pure, so the merge rules are unit-tested.
 */
import type { DeckId, DeckCard, NeedRow } from './today-cards'
import type { TodayJob } from './today-jobs'

export interface JobContent {
  cards: DeckCard[]
  settled?: boolean
  needs: NeedRow[] | null
  needsComplete: boolean
  abilities: { setUpYear: boolean; setUpClasses: boolean }
}

/** A Needs you row whose figure a strip tile already shows. */
const TILE_OF_NEED: Partial<Record<NeedRow['id'], readonly DeckId[]>> = {
  signIns: ['signIns'],
  examResults: ['exams'],
  overdueAccounts: ['overdue'],
}

function needKey(row: NeedRow): string {
  switch (row.id) {
    case 'classAttendance':
      return `classAttendance:${row.sectionId}`
    case 'classes':
      return `classes:${row.mine ? 'mine' : 'school'}`
    default:
      return row.id
  }
}

function repeatsTile(row: NeedRow, tiles: ReadonlySet<DeckId>): boolean {
  // The school's classes still to mark are the attendance tile's figure; a teacher's own classes are not.
  if (row.id === 'classes') return !row.mine && (tiles.has('attendance') || tiles.has('notMarked'))
  return (TILE_OF_NEED[row.id] ?? []).some((id) => tiles.has(id))
}

export interface MergedToday {
  cards: DeckCard[]
  settled: boolean
  needs: NeedRow[] | null
  needsComplete: boolean
  abilities: { setUpYear: boolean; setUpClasses: boolean }
}

/**
 * `onTiles: 'drop'` (from 768 px, where the band shows every tile at once)
 * leaves out a row whose figure a tile already shows; a phone's card row
 * scrolls, so it keeps them (`'keep'`).
 */
export function mergeToday(parts: ReadonlyArray<readonly [TodayJob, JobContent]>, { tiles = 'drop' }: { tiles?: 'drop' | 'keep' } = {}): MergedToday {
  const seenCards = new Set<DeckId>()
  const cards: DeckCard[] = []
  for (const [, c] of parts) {
    for (const card of c.cards) {
      if (seenCards.has(card.id)) continue
      seenCards.add(card.id)
      cards.push(card)
    }
  }
  const waiting = parts.some(([, c]) => c.needs === null)
  const seenNeeds = new Set<string>()
  const needs: NeedRow[] = []
  let onTiles = false
  if (!waiting) {
    for (const [, c] of parts) {
      for (const row of c.needs ?? []) {
        const key = needKey(row)
        if (seenNeeds.has(key)) continue
        if (tiles === 'drop' && repeatsTile(row, seenCards)) {
          onTiles = true
          continue
        }
        seenNeeds.add(key)
        needs.push(row)
      }
    }
  }
  return {
    cards,
    settled: parts.every(([, c]) => c.settled !== false),
    needs: waiting ? null : needs,
    // A row left out because its tile carries it is still something to do: never "nothing needs you" then.
    needsComplete: !waiting && !onTiles && parts.every(([, c]) => c.needsComplete),
    abilities: {
      setUpYear: parts.some(([, c]) => c.abilities.setUpYear),
      setUpClasses: parts.some(([, c]) => c.abilities.setUpClasses),
    },
  }
}

// ---------------------------------------------------------------------------
// Attendance by grade (the lead job's section)
// ---------------------------------------------------------------------------

export interface GradeToday {
  grade: string
  total: number
  present: number
  absent: number
  /** Students marked; null on a server that does not count them. */
  marked: number | null
}

const PRE_PRIMARY = ['PG', 'NUR', 'LKG', 'UKG', 'ECD', 'PPC', 'PK', 'K', 'KG']

function gradeRank(code: string): number {
  const i = PRE_PRIMARY.indexOf(code.toUpperCase())
  if (i >= 0) return i
  const n = Number(code)
  return Number.isFinite(n) ? 100 + n : 1000
}

/** Today's attendance by grade, Nursery → Grade 10; grades with no students left out. */
export function attendanceByGrade(
  byGrade: Readonly<Record<string, { total: number; present: number; absent: number; recordedCount?: number }>> | null | undefined,
): GradeToday[] {
  return Object.entries(byGrade ?? {})
    .filter(([, g]) => Number.isFinite(g.total) && g.total > 0)
    .map(([grade, g]) => ({ grade, total: g.total, present: g.present, absent: g.absent, marked: typeof g.recordedCount === 'number' ? g.recordedCount : null }))
    .sort((a, b) => gradeRank(a.grade) - gradeRank(b.grade) || a.grade.localeCompare(b.grade, undefined, { numeric: true }))
}
