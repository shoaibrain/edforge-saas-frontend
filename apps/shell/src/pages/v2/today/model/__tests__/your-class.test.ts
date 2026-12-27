import { expect, it } from 'vitest'
import { yourClass } from '../your-class'

const roster = ['Simon Myers', 'Zoe Morris', 'Owen Wright', 'Ava Hill'].map((n, i) => ({ studentId: `s${i}`, studentName: n }))
const base = {
  sectionName: 'Grade 8 B', studentCount: 17, roster, today: '2027-02-10', timeOf: (iso: string) => iso.slice(11, 16),
  marks: [
    { studentId: 's0', studentName: 'Simon Myers', status: 'absent' },
    { studentId: 's2', studentName: 'Owen Wright', status: 'late', checkInTime: '09:36' },
    { studentId: 's3', studentName: 'Ava Hill', status: 'present' },
  ],
  leave: [{ studentId: 's1', fromDate: '2027-02-10', toDate: '2027-02-12', category: 'sick', status: 'pending', requestedAt: '2027-02-10T06:55:00' }],
}

it('says who is absent and late in neutral words, the unexplained first', () => {
  const v = yourClass(base)!
  expect(v.title).toBe('Your class, 8 B')
  expect(v.summary).toBe('2 are absent today and 1 came in late.')
  expect(v.rows.map((r) => [r.name, r.sub, !!r.warning])).toEqual([
    ['Simon Myers', 'Absent, no note yet', true],
    ['Zoe Morris', 'Absent · sick leave asked at 6:55 AM', false],
    ['Owen Wright', 'Late, in at 9:36 AM', false],
  ])
  expect(v.foot).toBe('17 students')
})

it('stays off before the class is marked, and when everyone is in', () => {
  expect(yourClass({ ...base, marks: [] })).toBeNull()
  expect(yourClass({ ...base, marks: [base.marks[2]], leave: [] })).toBeNull()
})
