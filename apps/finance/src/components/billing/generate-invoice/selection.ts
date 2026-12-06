/**
 * Batch selection helpers. Pure functions over a `SelectionState`; the page
 * owns the state. Whole grades and single picks edit the same set of ids.
 */

import type { SelectionState, StudentSearchResult } from './types'

export function toggleStudent(state: SelectionState, id: string): SelectionState {
  const next = new Set(state.selectedIds)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return { ...state, selectedIds: next }
}

export function addStudents(
  state: SelectionState,
  ids: ReadonlyArray<string>,
): SelectionState {
  if (ids.length === 0) return state
  const next = new Set(state.selectedIds)
  for (const id of ids) next.add(id)
  return { ...state, selectedIds: next }
}

export function removeStudents(
  state: SelectionState,
  ids: ReadonlyArray<string>,
): SelectionState {
  if (ids.length === 0) return state
  const next = new Set(state.selectedIds)
  for (const id of ids) next.delete(id)
  return { ...state, selectedIds: next }
}

export function clearSelection(state: SelectionState): SelectionState {
  if (state.selectedIds.size === 0) return state
  return { ...state, selectedIds: new Set<string>() }
}

// ---------------------------------------------------------------------------
// Grade-group tri-state
// ---------------------------------------------------------------------------

export type GroupTickState = 'off' | 'mixed' | 'on'

export function gradeGroupState(
  state: SelectionState,
  students: ReadonlyArray<StudentSearchResult>,
): GroupTickState {
  if (students.length === 0) return 'off'
  let selected = 0
  for (const s of students) {
    if (state.selectedIds.has(s.studentId)) selected++
  }
  if (selected === 0) return 'off'
  if (selected === students.length) return 'on'
  return 'mixed'
}

/**
 * Tick or untick a whole grade group. Tri-state: off → on (add all),
 * mixed → on (add the rest), on → off (remove all).
 */
export function toggleGradeGroup(
  state: SelectionState,
  students: ReadonlyArray<StudentSearchResult>,
): SelectionState {
  const st = gradeGroupState(state, students)
  const ids = students.map(s => s.studentId)
  if (st === 'on') return removeStudents(state, ids)
  return addStudents(state, ids)
}

// ---------------------------------------------------------------------------
// Grouping for display
// ---------------------------------------------------------------------------

export interface GradeBucket {
  grade: string
  students: StudentSearchResult[]
}

/** Students with no grade on record share this bucket. */
export const UNKNOWN_GRADE = 'Unknown'

/**
 * The one grade order for every finance list (S3-13): pre-primary grades in
 * school order, then numbered grades by number, then any other code by name.
 * Codes match without regard to case, so `nur` sits with `NUR`.
 */
const PRE_PRIMARY = ['PG', 'NUR', 'LKG', 'UKG', 'ECD', 'PPC', 'PK', 'K']

function gradeRank(grade: string): number {
  const pre = PRE_PRIMARY.indexOf(grade.trim().toUpperCase())
  if (pre >= 0) return pre
  return /^\d+$/.test(grade.trim()) ? 100 + Number(grade.trim()) : 10_000
}

export function compareGrades(a: string, b: string): number {
  return gradeRank(a) - gradeRank(b) || a.localeCompare(b)
}

export function bucketByGrade(
  students: ReadonlyArray<StudentSearchResult>,
): GradeBucket[] {
  const buckets = new Map<string, StudentSearchResult[]>()
  for (const s of students) {
    const g = s.currentGradeLevel || UNKNOWN_GRADE
    const arr = buckets.get(g) ?? []
    arr.push(s)
    buckets.set(g, arr)
  }
  // Sort each bucket by name; sort buckets by canonical grade order
  // (unknown grades trail).
  for (const arr of buckets.values()) {
    arr.sort((a, b) => a.fullName.localeCompare(b.fullName))
  }
  return [...buckets.entries()]
    .map(([grade, ss]) => ({ grade, students: ss }))
    .sort((a, b) => compareGrades(a.grade, b.grade))
}
