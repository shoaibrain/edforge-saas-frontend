/**
 * selection.ts — pure-function tests
 *
 * Pins the batch selection state machine:
 *   - toggleStudent / addStudents / removeStudents are immutable + idempotent
 *   - gradeGroupState returns tri-state correctly
 *   - toggleGradeGroup off → on → off
 *   - bucketByGrade groups in canonical grade order
 */

import { describe, it, expect } from 'vitest'
import {
  compareGrades,
  toggleStudent,
  addStudents,
  removeStudents,
  clearSelection,
  gradeGroupState,
  toggleGradeGroup,
  bucketByGrade,
} from '../selection'
import { byGrade } from '../../../../lib/phone-list-filters'
import { emptySelection } from '../types'
import type { StudentSearchResult } from '@edforge/finance-services'

function S(id: string, grade: string, name = id): StudentSearchResult {
  return {
    studentId: id,
    firstName: name,
    lastName: '',
    fullName: name,
    currentGradeLevel: grade,
    status: 'active',
  }
}

const G4_A = S('g4-a', '4', 'Alice')
const G4_B = S('g4-b', '4', 'Bob')
const G4_C = S('g4-c', '4', 'Charlie')
const G5_D = S('g5-d', '5', 'Dipa')
const G5_E = S('g5-e', '5', 'Eli')

describe('toggleStudent', () => {
  it('adds an unselected student; removes a selected one', () => {
    const s0 = emptySelection()
    const s1 = toggleStudent(s0, 'x')
    expect(s1.selectedIds.has('x')).toBe(true)
    const s2 = toggleStudent(s1, 'x')
    expect(s2.selectedIds.has('x')).toBe(false)
  })

  it('does not mutate the input state (immutability)', () => {
    const s0 = emptySelection()
    toggleStudent(s0, 'x')
    expect(s0.selectedIds.size).toBe(0)
  })
})

describe('addStudents / removeStudents', () => {
  it('addStudents is idempotent on already-selected IDs', () => {
    const s0 = addStudents(emptySelection(), ['a', 'b'])
    const s1 = addStudents(s0, ['b', 'c'])
    expect([...s1.selectedIds].sort()).toEqual(['a', 'b', 'c'])
  })

  it('removeStudents handles unselected IDs gracefully', () => {
    const s0 = addStudents(emptySelection(), ['a'])
    const s1 = removeStudents(s0, ['x', 'a'])
    expect(s1.selectedIds.size).toBe(0)
  })

  it('empty array → same reference (no-op short-circuit)', () => {
    const s0 = emptySelection()
    expect(addStudents(s0, [])).toBe(s0)
    expect(removeStudents(s0, [])).toBe(s0)
  })
})

describe('clearSelection', () => {
  it('drops every selected id', () => {
    const s = clearSelection(addStudents(emptySelection(), ['a', 'b']))
    expect(s.selectedIds.size).toBe(0)
  })

  it('is a no-op when nothing is selected', () => {
    const s = emptySelection()
    expect(clearSelection(s)).toBe(s)
  })
})

describe('gradeGroupState (tri-state)', () => {
  const students = [G4_A, G4_B, G4_C]

  it('off when none selected', () => {
    expect(gradeGroupState(emptySelection(), students)).toBe('off')
  })

  it("mixed when some selected", () => {
    const s = addStudents(emptySelection(), [G4_A.studentId])
    expect(gradeGroupState(s, students)).toBe('mixed')
  })

  it('on when all selected', () => {
    const s = addStudents(emptySelection(), students.map(x => x.studentId))
    expect(gradeGroupState(s, students)).toBe('on')
  })

  it('empty student list → off', () => {
    expect(gradeGroupState(emptySelection(), [])).toBe('off')
  })
})

describe('toggleGradeGroup (the per-row deselection power tool)', () => {
  const students = [G4_A, G4_B, G4_C]

  it('off → on (ticks every student in the group)', () => {
    const s = toggleGradeGroup(emptySelection(), students)
    expect([...s.selectedIds].sort()).toEqual(['g4-a', 'g4-b', 'g4-c'])
  })

  it('on → off (unticks every student in the group)', () => {
    let s = toggleGradeGroup(emptySelection(), students)
    s = toggleGradeGroup(s, students)
    expect(s.selectedIds.size).toBe(0)
  })

  it("mixed → on (only adds the unselected rest, doesn't toggle the picked ones)", () => {
    const s0 = addStudents(emptySelection(), [G4_A.studentId])
    const s1 = toggleGradeGroup(s0, students)
    expect([...s1.selectedIds].sort()).toEqual(['g4-a', 'g4-b', 'g4-c'])
  })

  it('per-row deselect inside a fully-ticked group is preserved', () => {
    // Tick the whole grade, then untick one student — the prototype's key
    // workflow. Resulting state has 2 of 3 selected.
    let s = toggleGradeGroup(emptySelection(), students)
    s = toggleStudent(s, G4_B.studentId)
    expect(s.selectedIds.has(G4_A.studentId)).toBe(true)
    expect(s.selectedIds.has(G4_B.studentId)).toBe(false)
    expect(s.selectedIds.has(G4_C.studentId)).toBe(true)
  })
})

describe('bucketByGrade', () => {
  it('groups students by grade, sorts buckets by canonical order, sorts names alphabetically inside', () => {
    const buckets = bucketByGrade([G5_E, G4_C, G4_A, G5_D, G4_B])
    expect(buckets.map(b => b.grade)).toEqual(['4', '5'])
    expect(buckets[0].students.map(s => s.fullName)).toEqual(['Alice', 'Bob', 'Charlie'])
    expect(buckets[1].students.map(s => s.fullName)).toEqual(['Dipa', 'Eli'])
  })

  it('puts unknown grades at the end', () => {
    const u = S('u-1', 'Unknown', 'Unk')
    const buckets = bucketByGrade([u, G4_A])
    expect(buckets.map(b => b.grade)).toEqual(['4', 'Unknown'])
  })

  it('returns empty array on empty input', () => {
    expect(bucketByGrade([])).toEqual([])
  })
})

describe('compareGrades (the one finance grade order, S3-13)', () => {
  it('puts pre-primary grades first, in school order, then numbered grades by number', () => {
    expect(['10', '2', 'UKG', 'PG', '1', 'LKG', 'NUR', '12'].sort(compareGrades)).toEqual(['PG', 'NUR', 'LKG', 'UKG', '1', '2', '10', '12'])
  })

  it('orders the other pre-primary names after UKG, and matches codes without regard to case', () => {
    expect(['K', 'ppc', '1', 'ECD', 'PK', 'nur'].sort(compareGrades)).toEqual(['nur', 'ECD', 'ppc', 'PK', 'K', '1'])
  })

  it('keeps numbered grades past 12 in number order, and any other code last, by name', () => {
    expect(['Alumni', '13', 'A-Level', '9'].sort(compareGrades)).toEqual(['9', '13', 'A-Level', 'Alumni'])
  })

  it('is the order the phone lists use', () => {
    const codes = ['3', 'Other', 'LKG', '11', 'PG']
    expect([...codes].sort(byGrade)).toEqual([...codes].sort(compareGrades))
  })
})
