import { describe, expect, it } from 'vitest'
import { defaultKeep, duplicatePairs, mergeKinds } from './merge'
import type { DuplicateCandidateGroup, DuplicateCandidateStudent } from '../../types/wave1'

function st(id: string, status: DuplicateCandidateStudent['status'] = 'active'): DuplicateCandidateStudent {
  return { studentId: id, firstName: 'Priya', lastName: 'Adhikari', dateOfBirth: '2015-08-28', currentGradeLevel: '6', status }
}

describe('duplicate pairs', () => {
  it('lists every pair of every group with both records and the reasons, strongest first', () => {
    const groups: DuplicateCandidateGroup[] = [
      { confidence: 'medium', students: [st('a'), st('b')], pairs: [{ studentIds: ['a', 'b'], confidence: 'medium', reasonCodes: ['guardian_phone'] }] },
      { confidence: 'high', students: [st('c'), st('d', 'withdrawn')], pairs: [{ studentIds: ['c', 'd'], confidence: 'high', reasonCodes: ['name_dob_exact'] }] },
    ]
    const pairs = duplicatePairs(groups)
    expect(pairs.map((p) => [p.key, p.confidence, p.reasons])).toEqual([
      ['c|d', 'high', ['name_dob_exact']],
      ['a|b', 'medium', ['guardian_phone']],
    ])
    expect(pairs[0].students.map((s) => s.studentId)).toEqual(['c', 'd'])
  })

  it('keeps the record still at school by default, else the first', () => {
    expect(defaultKeep([st('old', 'withdrawn'), st('new')])).toBe('new')
    expect(defaultKeep([st('a'), st('b', 'graduated')])).toBe('a')
    expect(defaultKeep([st('a'), st('b')])).toBe('a')
  })
})

describe('merge kinds', () => {
  it('sums the rows by what a school calls them, in a fixed order, and leaves out zeros', () => {
    expect(mergeKinds({ GRADE: 4, ENROLLMENT: 2, SECTION_ATTENDANCE: 30, ATTENDANCE: 10, FAMILY_MEMBER: 1, SOMETHING_NEW: 3, EXAM_SCORE: 0 })).toEqual([
      { kind: 'enrollments', count: 2 },
      { kind: 'marks', count: 4 },
      { kind: 'attendance', count: 40 },
      { kind: 'family', count: 1 },
      { kind: 'other', count: 3 },
    ])
    expect(mergeKinds({})).toEqual([])
  })
})
