import { describe, expect, it } from 'vitest'
import { censusCheck, classListCsv, daysBetween, directoryPhones, guardianContactsCsv, latestReturn, movementHow, movementsCsv, submissions, yearDigits, type SnapshotLike } from './reports'
import type { StudentMovement } from '../../types/wave1'
import type { StudentLike } from './students'

const snap = (id: string, templateId: string, year: string, status: SnapshotLike['status'], createdAt: string, extra: Partial<SnapshotLike> = {}): SnapshotLike => ({ snapshotId: id, templateId, academicYearBs: year, status, createdAt, ...extra })
const snaps = [
  snap('a', 'I', '2083', 'submitted', '2026-06-07'),
  snap('b', 'I', '2083', 'generated', '2026-07-31', { rowCount: 255 }),
  snap('c', 'II', '2082', 'generated', '2026-09-23'),
  snap('d', 'I', '2083', 'generated', '2026-08-01', { dryRun: true }),
  snap('e', 'II', '2083', 'failed', '2026-10-01'),
]

describe('official returns', () => {
  it('finds the newest real version of a return, failed ones included', () => {
    expect(latestReturn(snaps, 'I', '2083')?.snapshotId).toBe('b')
    expect(latestReturn(snaps, 'II', '2083')?.snapshotId).toBe('e')
    expect(latestReturn(snaps, 'II', '2081')).toBeNull()
  })
  it("lists the year's submissions newest first and marks older versions", () => {
    expect(submissions(snaps, '2083').map((s) => [s.snapshotId, s.superseded])).toEqual([['b', false], ['a', true]])
  })
  it('reads the year digits from a name', () => {
    expect(yearDigits('2083-2084')).toBe('2083')
    expect(yearDigits('Current')).toBeNull()
  })
})

const st = (id: string, first: string, last: string, grade: string, extra: Partial<StudentLike> = {}): StudentLike => ({ studentId: id, firstName: first, lastName: last, currentGradeLevel: grade, status: 'active', studentNumber: `S-${id}`, gender: 'female', ...extra })
const students = [
  st('1', 'Asha', 'Rai', '10', { guardians: [{ firstName: 'Dil', lastName: 'Rai', relationship: 'mother', isPrimary: true }] }),
  st('2', 'Bina', 'Gurung', '2', { guardians: [{ firstName: 'Hari', lastName: 'Gurung', relationship: 'father', phone: '9841000001' }] }),
  st('3', 'Zz', 'Costredesign', '2'),
  st('4', 'Kiran', 'Lama', '5', { status: 'pending' }),
  st('5', 'Old', 'Leaver', '5', { status: 'withdrawn' }),
]

describe('census check', () => {
  it('counts pending admissions and the test records that are enrolled', () => {
    const c = censusCheck(students)
    expect(c.pending).toBe(1)
    expect(c.tests.map((s) => s.studentId)).toEqual(['3'])
  })
})

describe('everyday lists', () => {
  const grade = (g: string) => `Grade ${g}`
  it('writes class lists by grade and by classroom', () => {
    const labels = { headers: ['Group', 'Student', 'ID', 'Gender', 'Grade'] as const, grade, gender: (g?: string) => g ?? '', none: 'No classroom' }
    expect(classListCsv(students, 'grade', new Map(), labels).split('\n')).toEqual(['Group,Student,ID,Gender,Grade', 'Grade 2,Zz Costredesign,S-3,female,Grade 2', 'Grade 2,Bina Gurung,S-2,female,Grade 2', 'Grade 10,Asha Rai,S-1,female,Grade 10'])
    const byRoom = classListCsv(students, 'classroom', new Map([['2', [{ title: 'Class 2 A' }]]]), labels).split('\n')
    expect(byRoom[1]).toBe('Class 2 A,Bina Gurung,S-2,female,Grade 2')
    expect(byRoom.slice(2).every((r) => r.startsWith('No classroom'))).toBe(true)
  })
  it('writes guardian contacts with each guardian\'s own phone only', () => {
    const { csv, withoutPhone } = guardianContactsCsv(students, {
      headers: ['Grade', 'Student', 'Guardian', 'Relationship', 'Phone', 'Primary', 'Restricted'],
      grade,
      relationship: (r) => r,
      primary: 'Primary',
      restricted: 'Yes',
    })
    expect(csv.split('\n')).toEqual(['Grade,Student,Guardian,Relationship,Phone,Primary,Restricted', 'Grade 2,Zz Costredesign,,,,,', 'Grade 2,Bina Gurung,Hari Gurung,father,9841000001,,', 'Grade 10,Asha Rai,Dil Rai,mother,,Primary,'])
    expect(withoutPhone).toBe(1)
  })
  it('flags a restricted guardian and never fills a hidden phone from another contact', () => {
    const restricted = [
      st('7', 'Kiran', 'Thapa', '4', {
        guardians: [
          { firstName: 'Sita', lastName: 'Thapa', relationship: 'mother', isPrimary: true, contactRestricted: true },
          { firstName: 'Ram', lastName: 'Thapa', relationship: 'father', phone: '9841000007', contactRestricted: true },
        ],
      }),
    ]
    const { csv, withoutPhone } = guardianContactsCsv(restricted, {
      headers: ['Grade', 'Student', 'Guardian', 'Relationship', 'Phone', 'Primary', 'Restricted'],
      grade,
      relationship: (r) => r,
      primary: 'Primary',
      restricted: 'Yes',
    })
    expect(csv.split('\n').slice(1)).toEqual(['Grade 4,Kiran Thapa,Sita Thapa,mother,,Primary,Yes', 'Grade 4,Kiran Thapa,Ram Thapa,father,,,Yes'])
    expect(withoutPhone).toBe(0)
  })
  it('lists no number for a guardian the directory holds as restricted', () => {
    const rows = [st('7', 'Kiran', 'Thapa', '4', { guardians: [{ guardianId: 'g1', firstName: 'Ram', lastName: 'Thapa', relationship: 'father' }] })]
    const phones = directoryPhones([
      { key: 'k', firstName: 'Ram', lastName: 'Thapa', phone: '9841000007', contactMasked: false, contactRestricted: true, linkStatus: 'missing', students: [{ studentId: '7', guardianId: 'g1', firstName: 'Kiran', lastName: 'Thapa', currentGradeLevel: '4', relationship: 'father', linkStatus: 'missing' }] },
    ])
    const { csv, withoutPhone } = guardianContactsCsv(rows, { headers: ['Grade', 'Student', 'Guardian', 'Relationship', 'Phone', 'Primary', 'Restricted'], grade, relationship: (r) => r, primary: 'Primary', restricted: 'Yes' }, phones)
    expect(csv.split('\n').slice(1)).toEqual(['Grade 4,Kiran Thapa,Ram Thapa,father,,,Yes'])
    expect(withoutPhone).toBe(0)
  })
  it('says how each server movement joined or left, and writes the joined-and-left list', () => {
    const base = { academicYearId: 'y83', enrollmentId: 'e', studentId: '1' }
    const moves: StudentMovement[] = [
      { ...base, kind: 'entry', date: '2026-05-07', studentName: 'Asha Rai', gradeLevel: '10', enrollmentType: 'transfer' },
      { ...base, kind: 'exit', date: '2026-08-01', studentName: 'Old Leaver', gradeLevel: '5', exitStatus: 'withdrawn', exitWithdrawTypeDescriptor: 'uri://ed-fi.org/ExitWithdrawTypeDescriptor#Migrated' },
      { ...base, kind: 'exit', date: '2026-08-02', studentName: 'Ram', gradeLevel: '5', exitStatus: 'withdrawn', exitWithdrawTypeDescriptor: 'No show' },
      { ...base, kind: 'exit', date: '2026-08-03', studentName: 'Sita', gradeLevel: '5', exitStatus: 'transferred' },
      { ...base, kind: 'entry', date: '2026-08-04', studentName: 'Hari', gradeLevel: '2' },
    ]
    expect(moves.map(movementHow)).toEqual([
      { kind: 'joined', how: 'transfer_in' },
      { kind: 'left', how: 'moved' },
      { kind: 'left', how: 'noshow' },
      { kind: 'left', how: 'transferred' },
      { kind: 'joined', how: 'new' },
    ])
    const rows = movementsCsv(moves, { headers: ['Date', 'Student', 'Grade', 'Movement', 'How'], kind: (k) => k, grade, how: (m) => m.how, date: (d) => d }).split('\n')
    expect(rows[1]).toBe('2026-05-07,Asha Rai,Grade 10,joined,transfer_in')
    expect(rows[2]).toBe('2026-08-01,Old Leaver,Grade 5,left,moved')
  })
  it('counts the days between two dates', () => {
    expect(daysBetween('2026-04-14', '2027-04-13')).toBe(364)
    expect(daysBetween('2026-05-02', '2026-05-01')).toBe(-1)
  })
})
