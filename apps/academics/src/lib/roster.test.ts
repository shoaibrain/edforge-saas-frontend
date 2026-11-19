import { describe, expect, it } from 'vitest'
import { rosterFileName, rosterRows } from './roster'

const students = [
  { studentId: 'a', studentName: 'Sujal Thapa', studentNumber: 'DPPSW-2026-00302', currentGradeLevel: '1' },
  { studentId: 'b', studentName: 'Anisha Magar', studentNumber: 'DPPSW-2026-00010', currentGradeLevel: 'ECD' },
  { studentId: 'c', studentName: 'Pratima Rai', studentNumber: 'DPPSW-2026-00301', currentGradeLevel: '1' },
]

describe('rosterRows', () => {
  it('orders by name, student ID, or grade then name', () => {
    expect(rosterRows(students, { order: 'name' }).map((r) => r.studentId)).toEqual(['b', 'c', 'a'])
    expect(rosterRows(students, { order: 'studentId' }).map((r) => r.studentId)).toEqual(['b', 'c', 'a'])
    expect(rosterRows(students, { order: 'grade' }).map((r) => r.studentId)).toEqual(['b', 'c', 'a'])
    expect(rosterRows([students[0], students[2]], { order: 'studentId' }).map((r) => r.number)).toEqual(['DPPSW-2026-00301', 'DPPSW-2026-00302'])
  })

  it('lists only the selected students when asked', () => {
    expect(rosterRows(students, { only: new Set(['a']), order: 'name' })).toEqual([
      { studentId: 'a', name: 'Sujal Thapa', number: 'DPPSW-2026-00302', grade: '1' },
    ])
  })
})

describe('rosterFileName', () => {
  it('names the file after the classroom and the school day', () => {
    expect(rosterFileName('World Around US', '2083/08/02')).toBe('World-Around-US_class-list_2083-08-02.pdf')
    expect(rosterFileName('Grade 6 · English A', '2026-11-17')).toBe('Grade-6-English-A_class-list_2026-11-17.pdf')
    expect(rosterFileName('  ', '2026-11-17')).toBe('classroom_class-list_2026-11-17.pdf')
  })
})
